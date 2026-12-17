#!/usr/bin/env python3
"""Local handoff between a reviewed word list and a Remotion edit. Never uploads."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

HERE = Path(__file__).resolve().parent
STYLES = HERE.parent / "styles"
REVIEW = HERE.parent / "engine/review"
WEIYU = HERE.parent / "engine/edit"
RC = WEIYU / "skills/remotion-cut/scripts"
LOOK = WEIYU / "skills/behind-word-viz"
PY = Path(sys.executable)


def require(ok, problem):
    if not ok:
        raise ValueError(problem)


def load(p):
    return json.loads(p.read_text(encoding="utf-8"))


def save(p, obj):
    with p.open("x", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
        f.write("\n")


def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for block in iter(lambda: f.read(1048576), b""):
            h.update(block)
    return h.hexdigest()


def check_paths(*paths):
    for p in paths:
        require(not p.is_symlink(), f"拒绝使用链接作为素材或工程文件：{p}")


def style_list():
    choices = {}
    for entry in sorted(STYLES.glob("*/STYLE.md")):
        check_paths(entry, entry.parent)
        key = entry.parent.name
        require(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", key), f"风格目录名无效：{key}")
        first, _, body = entry.read_text(encoding="utf-8").partition("\n")
        require(first.startswith("# ") and first[2:].strip() and body.strip(), f"风格说明不完整：{entry}")
        choices[key] = first[2:].strip()
    return choices


def doctor():
    needed = [REVIEW / "GUIDE.md", REVIEW / "LICENSE", WEIYU / "LICENSE",
              LOOK / "scripts/new_project.sh", LOOK / "scripts/make_data.py",
              HERE / "review.cjs", RC.parent / "assets/EdlPreview.tsx"]
    needed += [REVIEW / "scripts" / name for name in (
        "run_transcribe.sh", "generate_review.js", "serve_review.sh", "review_server.js",
        "lib/assert_asr_source.js", "lib/occurrence_corrections.js", "captions/build_cut_timeline.js")]
    needed += [RC / name for name in ("rc_ingest.py", "rc_cut.py", "rc_qa.py", "rc_finalize.py")]
    missing = [str(p) for p in needed if not p.is_file()]
    missing += [cmd for cmd in ("node", "ffmpeg", "ffprobe", "zsh") if not shutil.which(cmd)]
    if subprocess.run([PY, "-B", "-c", "import numpy"], stderr=subprocess.DEVNULL).returncode:
        missing.append("numpy（当前 Python 环境）")
    print("内置审核", REVIEW, "\n内置精剪", WEIYU, "\nPython", PY, "\n风格", style_list())
    require(not missing, "缺少依赖或目录不符\n" + "\n".join(missing))
    print("本地入口齐全。未测试密钥、联网、识别模型、抠像和渲染。")


def review(action, base, *args):
    text = subprocess.check_output(["node", HERE / "review.cjs", action, REVIEW, base, *args], text=True)
    return json.loads(text)


def inputs(video):
    check_paths(video)
    require(video.is_file(), "请指定审核时的原视频")
    return review("read", video.parent / "剪口播", video)


def rows_for(items):
    # 词表唯一顺序来自原片。剔除静音后仍保留增强版索引作为 sourceIndex。
    tokens, cells = [], []
    for w in items:
        raw, shown = w["t"], w["show"]
        require(not re.search(r"[|#~\[\]{}\r\n]", raw + shown)
                and raw == raw.strip() and raw[-1] not in "。，、？！?!,；;：:",
                f"原词或纠错含断句保留字符，需核对原索引 {w['i']}")
        require(not tokens or w["s"] > tokens[-1]["s"], f"词起点重复或倒序，原索引 {w['i']}")
        if tokens:
            tokens[-1]["e"] = min(tokens[-1]["e"], w["s"])
        tokens.append(dict(t=raw, s=w["s"], e=w["e"], w=w["i"], punct="", sourceIndex=w["i"]))
        cells.append(f"[{raw}]" if not w["keep"] else raw if raw == shown else f"{raw}{{{shown}}}")
    return tokens, cells


def verify_script(rc, cut, data):
    tokens, _ = rows_for(data["items"])
    require(tokens == load(cut / "tokens.json"), "词表或时间已变动，请另建工程重新接入")
    plan = rc.parse_script(cut / "script.txt", tokens)
    actual = [(w["keep"], w["show"]) for line in plan for w in line]
    expected = [(w["keep"], w["show"]) for w in data["items"]]
    require(actual == expected, "删留或纠错与已审版本不一致。请回审核页确认，不要直接改掉审核决定")
    rc.kept_tokens(plan)


def prepare(video, project):
    import rc_ingest as ingest
    import rc_cut as rc
    import rc_common as common
    src, public, cut = project / "src", project / "public", project / "_cut"
    check_paths(project, src, public, src / "Root.tsx", cut, public / "cut_source.mp4")
    require((src / "Root.tsx").is_file() and public.is_dir(), "请先用 init 创建工程")
    require(not any(p.exists() or p.is_symlink() for p in (
        cut, src / "EdlPreview.tsx", src / "edl_preview.ts", public / "cut_source.mp4")),
        "检测到旧剪辑或预览，请使用全新工程")
    data = inputs(video)
    items = data["items"]
    facts = common.probe(video)
    require(len(facts["audio_tracks"]) == 1, "请先确认主音轨并用同一份单音轨母版审核")
    require(max(w["e"] for w in items) <= facts["duration"] + 0.1, "词表超出视频时长，检查源文件或时轴")
    tokens, cells = rows_for(items)
    lines = common.split_lines(tokens)
    cut.mkdir()
    save(cut / "probe.json", facts)
    save(cut / "tokens.json", tokens)
    (cut / "lines.tsv").write_text(ingest.lines_tsv(lines, {}), encoding="utf-8")
    (cut / "script.raw.txt").write_text(ingest.skeleton(lines), encoding="utf-8")
    offset, rows = 0, []
    for line in lines:
        rows.append("|".join(cells[offset:offset + len(line)]) + "，")
        offset += len(line)
    (cut / "script.txt").write_text("\n".join(rows) + "\n", encoding="utf-8")
    verify_script(rc, cut, data)
    master = ingest.make_master(video, cut, None, None, facts)
    ingest.make_proxy(master, project)
    ingest.install_preview(project)
    save(cut / "bridge.json", dict(video=str(video), fingerprint=data["fingerprint"],
         proxySha256=digest(public / "cut_source.mp4"),
         wordsSha256=data["wordsSha256"], masterSha256=digest(master),
         reviewSha256=digest(video.parent / "剪口播/3_审核/review_log.json")))
    print(f"已接入 {len(items)} 个原词，审核删除 {sum(not w['keep'] for w in items)} 个。")
    print("请读原稿、核对断句和句末标点。只改 script.txt 的分行和停顿，再执行 cut。")


def check_project(project):
    import rc_cut as rc
    cut = project / "_cut"
    check_paths(project, cut, project / "src", project / "public", cut / "bridge.json",
                cut / "master.mp4", cut / "tokens.json", cut / "script.txt")
    record = load(cut / "bridge.json")
    video = Path(record["video"])
    data = inputs(video)
    require(record["fingerprint"] == data["fingerprint"] and record["wordsSha256"] == data["wordsSha256"]
            and record["reviewSha256"] == digest(video.parent / "剪口播/3_审核/review_log.json")
            and record["masterSha256"] == digest(cut / "master.mp4"), "审核或母版已变化，请另建工程")
    verify_script(rc, cut, data)


def cut_once(project, tight):
    cut = project / "_cut"
    public = project / "public"
    files = [cut / name for name in ("edl.json", "words_out.json", "subs.json")]
    files += [public / "cut_audio.wav", *public.glob("cut_audio_*.wav"), cut / "cut-state.json"]
    require(not any(p.exists() or p.is_symlink() for p in files), "工程已有剪辑结果，请用新工程试另一种节奏")
    check_paths(project / "src/edl_preview.ts")
    check_project(project)
    flags = ["--sent", "0.30", "--comma", "0.18", "--word", "0.14", "--max-gap", "0.22"] if tight else []
    subprocess.run([PY, "-B", RC / "rc_cut.py", project, *flags], check=True)
    save(cut / "cut-state.json", {k: digest(project / k) for k in CUT_FILES})


CUT_FILES = ("_cut/script.txt", "_cut/edl.json", "_cut/subs.json", "_cut/words_out.json",
             "public/cut_audio.wav")


def verify_cut(project):
    state = load(project / "_cut/cut-state.json")
    for name in CUT_FILES:
        check_paths(project / name)
        require(state[name] == digest(project / name), f"{name} 已变化，请重验剪辑")


def finalize(project):
    import rc_finalize
    check_project(project)
    verify_cut(project)
    cut = project / "_cut"
    preview, receipt = project / "preview.mp4", cut / "preview.json"
    check_paths(preview, receipt)
    require(preview.is_file() and receipt.is_file() and
            load(receipt) == dict(preview=digest(preview), state=digest(cut / "cut-state.json")),
            "请先生成并核对同一剪辑的原声预览，预览缺失或已改变")
    work = project / "_work"
    clip = project / "public/aroll_c1.mp4"
    check_paths(work, clip)
    for f in (clip.with_suffix(".tmp.mp4"), work / "c1_subs.json", work / "c1_segs.json",
              cut / "select.filter", cut / "ready.json"):
        require(not f.exists() and not f.is_symlink(), f"拒绝覆盖已有文件：{f}")
    # 调用内置定稿引擎，复用该工程的原声轨和已确认剪点。
    rc_finalize.render(project)
    save(cut / "ready.json", dict(video=digest(clip), state=digest(cut / "cut-state.json")))


def handoff(project, style, out):
    # 所有风格共用校验后的干净口播。导出数据和风格指引，不运行风格目录里的代码。
    styles = style_list()
    require(style in styles, f"找不到风格 {style}，可用风格 {', '.join(styles)}")
    require(not (out.exists() or out.is_symlink()), "风格输出已存在，请指定新目录")
    cut = project / "_cut"
    clip = project / "public/aroll_c1.mp4"
    check_paths(project, cut, project / "public", clip, project / "_work")
    verify_cut(project)
    ready = load(cut / "ready.json")
    require(ready == dict(video=digest(clip), state=digest(cut / "cut-state.json")),
            "干净口播已变化，不能复用原时间轴")
    edl = load(cut / "edl.json")
    subs = load(cut / "subs.json")
    words = load(cut / "words_out.json")
    require(subs and load(project / "_work/c1_subs.json") == subs, "成片字幕与精剪版本不一致")
    require(clip.is_file() and clip.stat().st_mtime_ns >= (cut / "edl.json").stat().st_mtime_ns,
            "请先完成气口预览确认并从本次剪辑生成干净口播")
    info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-count_packets",
        "-show_entries", "stream=codec_type,nb_read_packets,width,height,avg_frame_rate,duration",
        "-of", "json", clip]))["streams"]
    video = next((v for v in info if v["codec_type"] == "video"), {})
    duration = edl["frames"] / edl["fps"]
    require(edl["fps"] == 30 and video.get("avg_frame_rate") == "30/1"
            and int(video.get("nb_read_packets", 0)) == edl["frames"]
            and (video["width"], video["height"]) == (1080, 1920)
            and any(a["codec_type"] == "audio" and abs(float(a["duration"]) - duration) < 0.1 for a in info),
            "口播的画幅、帧数或音频时长与剪辑不一致")
    last = 0
    for start, end, text in subs:
        require(text.strip() and last <= start < end <= duration + 0.034, "字幕为空、重叠或越界")
        last = end
    require(words and all(0 <= t <= duration for _, t in words)
            and all(a[1] <= b[1] for a, b in zip(words, words[1:])), "词时间缺失、倒序或越界")
    out.mkdir(parents=True)
    save(out / "handoff.json", dict(schema=1, style=style, title=styles[style],
         video=os.path.relpath(clip, out), videoSha256=ready["video"], fps=30, frames=edl["frames"],
         segments=edl["segs"], subtitles=subs, words=words))
    shutil.copyfile(STYLES / style / "STYLE.md", out / "STYLE.md")
    print(f"已为 {styles[style]} 准备 {len(subs)} 条字幕和同一版口播。请按 {out / 'STYLE.md'} 做关键帧。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    cmds = parser.add_subparsers(dest="action", required=True)
    cmds.add_parser("doctor")
    cmds.add_parser("styles")
    cmds.add_parser("init").add_argument("project", type=Path)
    cmds.add_parser("filter").add_argument("base", type=Path)
    p = cmds.add_parser("prepare")
    p.add_argument("video", type=Path)
    p.add_argument("project", type=Path)
    p = cmds.add_parser("cut")
    p.add_argument("project", type=Path)
    p.add_argument("--tight", action="store_true")
    cmds.add_parser("preview").add_argument("project", type=Path)
    p = cmds.add_parser("finalize")
    p.add_argument("project", type=Path)
    p.add_argument("--approved", action="store_true", required=True,
                   help="仅在使用者已确认气口预览后传入")
    p = cmds.add_parser("handoff")
    p.add_argument("project", type=Path)
    p.add_argument("--style", default="behind-word")
    p.add_argument("--out", type=Path, required=True)
    a = parser.parse_args()
    if a.action == "doctor":
        doctor()
    elif a.action == "styles":
        print(json.dumps(style_list(), ensure_ascii=False))
    elif a.action == "init":
        require(not a.project.exists() and not a.project.is_symlink(), "工程目录必须是新路径")
        subprocess.run(["zsh", LOOK / "scripts/new_project.sh", a.project.absolute()], check=True)
    elif a.action == "filter":
        print(json.dumps(review("filter", a.base), ensure_ascii=False))
    elif a.action == "handoff":
        handoff(a.project.absolute(), a.style, a.out.absolute())
    else:
        sys.path.insert(0, str(RC))
        if a.action == "prepare":
            prepare(a.video.absolute(), a.project.absolute())
        elif a.action == "preview":
            import rc_finalize
            project = a.project.absolute()
            check_project(project)
            verify_cut(project)
            proxy = project / "public/cut_source.mp4"
            check_paths(proxy)
            require(digest(proxy) == load(project / "_cut/bridge.json")["proxySha256"], "预览代理已被修改")
            receipt = project / "_cut/preview.json"
            require(not receipt.exists() and not receipt.is_symlink(), "已有预览记录，请使用原版或另建工程")
            rc_finalize.render(project, preview=True)
            save(receipt, dict(preview=digest(project / "preview.mp4"), state=digest(project / "_cut/cut-state.json")))
        elif a.action == "finalize":
            finalize(a.project.absolute())
        else:
            cut_once(a.project.absolute(), a.tight)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ImportError, ValueError, KeyError, TypeError, subprocess.CalledProcessError) as e:
        sys.exit(f"口播交接中止 · {e}")
