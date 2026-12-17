#!/usr/bin/env python3
# 喂鱼（sakuraoxo）· https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills · CC BY-NC-SA 4.0
# 2026-12-17 · 蜗牛口播独立版适配。变更说明见 engine/edit/CHANGES.md。
"""按审定的 EDL 生成统一口播，供不同包装风格复用。"""
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rc_cut import TARGET_TP, ebur  # noqa: E402

FPS = 30


def render(project, preview=False):
    """试听版走 720p 代理，定稿使用原分辨率母版。两者使用同一剪点和声音。"""
    cut = project / "_cut"
    edl = json.loads((cut / "edl.json").read_text(encoding="utf-8"))
    subs = json.loads((cut / "subs.json").read_text(encoding="utf-8"))
    output = project / ("preview.mp4" if preview else "public/aroll_c1.mp4")
    source = project / "public/cut_source.mp4" if preview else cut / "master.mp4"
    size = "720:1280" if preview else "1080:1920"
    tmp = output.with_suffix(".tmp.mp4")
    picks = "+".join(f"between(n\\,{s['from']}\\,{s['to'] - 1})" for s in edl["segs"])
    script = cut / ("preview.filter" if preview else "select.filter")
    for item in (output, tmp, script):
        if item.exists() or item.is_symlink():
            raise ValueError(f"已有输出，拒绝覆盖：{item}")
    script.write_text(f"fps={FPS},select='{picks}',setpts=N/{FPS}/TB,scale={size}:force_original_aspect_ratio=increase,crop={size},format=yuv420p", encoding="utf-8")
    help_text = subprocess.check_output(["ffmpeg", "-hide_banner", "-h", "full"], stderr=subprocess.STDOUT)
    filter_opt = "-filter_script:v" if b"-filter_script" in help_text else "-/filter:v"
    subprocess.run(["ffmpeg", "-v", "error", "-n", "-i", str(source), "-i", str(project / "public/cut_audio.wav"),
                    filter_opt, str(script), "-map", "0:v:0", "-map", "1:a:0", "-frames:v", str(edl["frames"]),
                    "-c:v", "libx264", "-preset", "veryfast" if preview else "medium", "-crf", "21" if preview else "14", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
                    "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", str(tmp)], check=True)
    counted = int(subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", str(tmp)],
                                 capture_output=True, text=True, check=True).stdout.strip().split(",")[0])
    if counted != edl["frames"]:
        raise SystemExit(f"❌ 帧数不符：EDL {edl['frames']}，输出 {counted}")
    level, peak = ebur(tmp)
    if peak > TARGET_TP:
        raise SystemExit(f"❌ 口播音频真峰值 {peak:.2f} dBTP，超过 {TARGET_TP} dBTP；重跑 rc_cut.py 后再 finalize")
    print(f"音频实测：{level:.1f} LUFS，真峰值 {peak:.2f} dBTP")
    tmp.replace(output)
    if preview:
        print(f"原声预览 {output}，{counted} 帧，待确认")
        return
    work = project / "_work"
    work.mkdir(exist_ok=True)
    duration = edl["frames"] / FPS
    (work / "c1_subs.json").write_text(json.dumps(subs, ensure_ascii=False), encoding="utf-8")
    segs = [[s["at"] / FPS, (s["to"] - s["from"]) / FPS, s["from"] / FPS] for s in edl["segs"]]
    (work / "c1_segs.json").write_text(json.dumps({"duration": duration, "segs": segs, "source": "_cut/master.mp4"}, ensure_ascii=False), encoding="utf-8")
    print(f"✅ {output.name}：{counted} 帧，{duration:.3f}s；下一步抠像和写分镜")
