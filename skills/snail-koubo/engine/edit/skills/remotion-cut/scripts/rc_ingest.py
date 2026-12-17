#!/usr/bin/env python3
# 喂鱼（sakuraoxo）· https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills · CC BY-NC-SA 4.0
# 2026-12-17 · 蜗牛口播独立版适配。变更说明见 engine/edit/CHANGES.md。
"""为已审核逐字稿生成视频母版和试听预览。入口在 scripts/koubo.py prepare。"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from rc_common import line_text


def run(*cmd):
    subprocess.run([str(c) for c in cmd], check=True)


def loudness(path):
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-map", "0:a:0", "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    found = re.findall(r"I:\s+(-?[\d.]+) LUFS", err)
    if not found:
        raise SystemExit("无法测量响度")
    return float(found[-1])


def make_master(video, cut, start, end, facts):
    master = cut / "master.mp4"
    begin = start or 0
    length = (end if end is not None else facts["duration"]) - begin
    if facts["hdr"]:
        trim = [begin, length] if start is not None or end is not None else []
        run("zsh", HERE / "to_sdr.sh", video, master, *trim)
    else:     # -ss 放 -i 前并重编码：帧精确，音画同起点（流复制会从关键帧起，音画错开）
        run("ffmpeg", "-v", "error", "-y", "-ss", begin, "-i", video, "-t", length, "-map", "0:v:0", "-map", "0:a:0", "-c:v", "libx264", "-preset", "medium", "-crf", "12",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", master)
    return master


def make_proxy(master, project):
    gain = -13 - loudness(master)
    run("ffmpeg", "-v", "error", "-y", "-i", master, "-map", "0:v:0", "-an",
        "-vf", "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=30",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-g", "15", "-pix_fmt", "yuv420p", "-movflags", "+faststart", project / "public/cut_source.mp4")
    return gain


def skeleton(lines):
    """未经删改的逐词断句，保留审核前的词序。"""
    return "".join("|".join(t["t"] for t in line) + "，\n" for line in lines)


def lines_tsv(lines, shows):
    """给人读的逐字稿。按分词套术语表的写法，错词被断到两行时也能改对。"""
    rows, index = [], 0
    for line in lines:
        shown = []
        for tok in line:
            text = shows.get(index, tok["t"])
            if text:
                shown.append({**tok, "t": text})
            index += 1
        rows.append(f"{line[0]['s']:.3f}\t{line[-1]['e']:.3f}\t{line_text(shown)}\n")
    return "".join(rows)


def install_preview(project):
    src = project / "src"
    shutil.copy2(HERE.parent / "assets/EdlPreview.tsx", src / "EdlPreview.tsx")
    data = src / "edl_preview.ts"
    if not data.exists():
        data.write_text('export const EDL = { fps: 30, frames: 30, audio: "cut_audio.wav", segs: [{ at: 0, from: 0, to: 30 }] };\nexport const EDL_SUBS: [number, number, string][] = [];\n', encoding="utf-8")
    root = src / "Root.tsx"
    text = root.read_text(encoding="utf-8")
    if "EdlPreview" in text:
        return
    if "<>" not in text or not re.search(r"^import .*$", text, re.M):
        raise SystemExit("Root.tsx 结构不识别，请手动加 A-气口预览 Composition")
    last = list(re.finditer(r"^import .*$", text, re.M))[-1]
    text = text[:last.end()] + '\nimport { EdlPreview } from "./EdlPreview";\nimport { EDL } from "./edl_preview";' + text[last.end():]
    text = text.replace("<>", '<>\n    <Composition id="A-气口预览" component={EdlPreview} durationInFrames={EDL.frames} fps={EDL.fps} width={1080} height={1920} defaultProps={{ showMarkers: true }} />', 1)
    root.write_text(text, encoding="utf-8")
