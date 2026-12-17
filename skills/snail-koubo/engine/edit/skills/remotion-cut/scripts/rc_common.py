#!/usr/bin/env python3
# 喂鱼（sakuraoxo）· https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills · CC BY-NC-SA 4.0
# 2026-12-17 · 蜗牛口播独立版适配。变更说明见 engine/edit/CHANGES.md。
"""remotion-cut 的转写和断行工具，不依赖剪映草稿或 pycryptodome。"""
import json
import re
import subprocess
import sys
from fractions import Fraction
from pathlib import Path

MAX_WIDTH = 11
LONG_GAP = 0.45
NO_LINE_START = set("的了着地得吗呢吧啊呀")
SENTENCE_END = set("。！？!?；;")


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"命令失败：{' '.join(map(str, cmd[:4]))}…\n{r.stderr[-800:]}")
    return r.stdout


def parse_ratio(value):
    if not value or value in ("N/A", "0:1"):
        return None
    a, b = re.split("[:/]", value)
    return Fraction(int(a), int(b)) if int(b) else None


def probe(video):
    data = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(video)]))
    streams = data.get("streams", [])
    v = next((s for s in streams if s.get("codec_type") == "video" and s.get("disposition", {}).get("attached_pic") != 1), None)
    audio = [s for s in streams if s.get("codec_type") == "audio"]
    if not v:
        sys.exit("这个文件没有视频轨")
    if not audio:
        sys.exit("这个文件没有音轨，无法转写")

    width, height = int(v["width"]), int(v["height"])
    sar = parse_ratio(v.get("sample_aspect_ratio")) or Fraction(1)
    if sar != 1:
        width = round(height * Fraction(width, height) * sar / 2) * 2
    rotation = 0
    for side in v.get("side_data_list", []):
        if "rotation" in side:
            rotation = int(side["rotation"])
    if abs(rotation) % 180 == 90:
        width, height = height, width

    duration = float(v.get("duration") or data["format"]["duration"])
    transfer = v.get("color_transfer", "")
    return {
        "width": width, "height": height, "rotation": rotation,
        "stored": [int(v["width"]), int(v["height"])], "sample_aspect_ratio": str(sar),
        "fps": v.get("r_frame_rate"), "duration": duration, "codec": v.get("codec_name"),
        "bit_rate": v.get("bit_rate") or data["format"].get("bit_rate"),
        "color_transfer": transfer, "hdr": transfer in ("arib-std-b67", "smpte2084"),
        "audio_tracks": [{"index": s["index"], "codec": s.get("codec_name"), "channels": s.get("channels")} for s in audio],
    }


def load_audio(video):
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-map", "0:a:0", "-ac", "1", "-ar", "16000",
                          "-f", "s16le", "-"], capture_output=True)
    if raw.returncode or not raw.stdout:
        sys.exit("第一条音轨解不出来：" + raw.stderr.decode(errors="ignore")[-400:])
    return np.frombuffer(raw.stdout, dtype=np.int16).astype(np.float32) / 32768.0


def transcribe(video, model_name, language, threads):
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        sys.exit("缺少 faster-whisper，请按说明安装复听依赖")
    audio = load_audio(video)
    try:     # 已缓存就完全离线加载
        model = WhisperModel(model_name, device="cpu", compute_type="int8", cpu_threads=threads, local_files_only=True)
    except Exception as exc:
        raise SystemExit(f"未能离线加载复听模型 {model_name}，请先准备本地模型。") from exc
    segments, _ = model.transcribe(audio, language=language, word_timestamps=True, vad_filter=True,
                                   vad_parameters={"min_silence_duration_ms": 300},
                                   initial_prompt="以下是普通话的句子，使用简体中文。", condition_on_previous_text=False)
    words = []
    total = len(audio) / 16000
    for seg in segments:
        for w in seg.words or []:
            words.append({"text": w.word, "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
        print(f"\r  转写 {min(seg.end, total):.0f}/{total:.0f}s", end="", flush=True)
    print()
    if not words:
        sys.exit("没有识别出语音")
    return words


def simplifier():
    """whisper 偶尔吐繁体，统一转简体；只接受字数不变的转换，逐字时间才不会错位。"""
    try:
        from opencc import OpenCC
    except ImportError:
        print("⚠️ 没装 opencc-python-reimplemented，繁体字不会自动转简体")
        return lambda text: text
    cc = OpenCC("t2s")

    def convert(text):
        out = cc.convert(text)
        return out if len(out) == len(text) else text
    return convert


GLOSSARY = Path(__file__).resolve().parents[1] / "glossary.tsv"


def load_glossary(path=GLOSSARY):
    """术语表：[(错词, 正词, 英文译法)]。每行用 Tab 分隔，# 后是注释；没有文件就是空表。"""
    rows = []
    if not Path(path).is_file():
        return rows
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        cells = [c.strip() for c in line.split("#", 1)[0].split("\t")]
        if len(cells) >= 2 and cells[0] and cells[1] and cells[0] != cells[1]:
            rows.append((cells[0], cells[1], cells[2] if len(cells) > 2 else ""))
    return rows


def apply_glossary_text(text, glossary=None):
    for wrong, right, _ in (load_glossary() if glossary is None else glossary):
        text = text.replace(wrong, right)
    return text


def width(tokens):
    return sum(0.55 * len(t["t"]) if t["t"].isascii() else len(t["t"]) for t in tokens)


def split_lines(tokens):
    lines, current = [], []

    def flush():
        nonlocal current
        if current:
            lines.append(current)
            current = []

    for tok in tokens:
        if current and tok["s"] - current[-1]["e"] >= LONG_GAP:
            flush()
        if current and width(current + [tok]) > MAX_WIDTH:
            cut = len(current)
            if current[-1]["w"] == tok["w"]:      # 不把同一个词拆到两行
                while cut > 0 and current[cut - 1]["w"] == tok["w"]:
                    cut -= 1
                if cut < 3:
                    cut = len(current)
            if tok["t"] in NO_LINE_START and cut == len(current) and cut > 2:
                cut -= 1
            carry = current[cut:]
            current = current[:cut]
            flush()
            current = carry
        current.append(tok)
        if tok.get("punct") in SENTENCE_END and width(current) >= 3:
            flush()
    flush()

    merged = []
    for line in lines:
        short = width(line) <= 2
        close = merged and line[0]["s"] - merged[-1][-1]["e"] < LONG_GAP
        if short and close and width(merged[-1] + line) <= MAX_WIDTH:
            merged[-1] = merged[-1] + line
        else:
            merged.append(line)
    return merged


def line_text(tokens):
    out = ""
    for tok in tokens:
        if out and out[-1].isascii() and out[-1].isalnum() and tok["t"][0].isascii() and tok["t"][0].isalnum():
            out += " "
        out += tok["t"]
    return out
