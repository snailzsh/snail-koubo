#!/usr/bin/env python3
# 改编自喂鱼（sakuraoxo）· weiyu-vibevideo-skills · CC BY-NC-SA 4.0
# https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills · snail-koubo 2026-12-17
"""人物背后大字：按抠像遮罩实测头顶高度定位置，写 src/behind.ts。
每个字在出现的整段时间里每 0.1s 取遮罩，在字的横向范围内找人物最高点（连续 10 行够宽才算，去零星噪点），
取整段 5% 分位（头最高的时候），让头最多盖住字高 COVER；中心 y 限制在 [MIN_Y, MAX_Y]。
跳读 VP9 头几帧可能没有透明通道（整帧全白）：往前多读 2 秒再丢掉，全白帧跳过。
用法: behind_place.py <工程>    （读 _work/behind_spec.json）"""
import json, os, subprocess, sys
from pathlib import Path
import numpy as np
COVER, MIN_Y, MAX_Y = 0.18, 430, 900
P = Path(sys.argv[1]); os.chdir(P)
RAW = json.load(open("_work/behind_spec.json"))
if not isinstance(RAW.get("c1"), list):
    raise SystemExit("需要按出现顺序填写 c1 数组")
SPEC = {"c1": RAW["c1"]}
TITLE = RAW.get("_title", ["", "", ""])
if not isinstance(TITLE, list) or len(TITLE) != 3 or not all(isinstance(x, str) for x in TITLE):
    raise SystemExit("_title 应为两个中文标题行和一行可选英文，共 3 个字符串")
TITLE_END = float(RAW.get("_title_end", 7.5)) if any(TITLE) else 0.0
if any(TITLE) and not (0 < TITLE_END <= json.load(open("_work/c1_segs.json"))["duration"]):
    raise SystemExit("有开场标题时请将 _title_end 设为片长内的正秒数")

def T(subs, dur, e):
    if isinstance(e, (int, float)): return float(e)
    if e == "end": return dur
    off = 0.0
    for sg in ("+", "-"):
        if sg in e[1:]:
            i = e.rindex(sg); off = float(e[i:]); e = e[:i]; break
    for s in subs:
        if s[2].startswith(e): return s[0] + off
    raise SystemExit("找不到字幕开头：" + e)

def width(zh, fs):
    return sum(0.55 if c.isascii() else 1.0 for c in zh) * fs * 1.02

def ready(n):
    f = f"public/person_{n}.webm"
    if not os.path.exists(f) or os.path.exists(f"_work/matte/.busy_{n}"): return False
    o = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout.strip()
    return o not in ("", "N/A") and abs(float(o) - json.load(open(f"_work/{n}_segs.json"))["duration"]) < 0.2

out = {}
for n, items in SPEC.items():
    if items and not ready(n):
        raise SystemExit("缺少与口播同长度的人物遮罩，请先完成 person.sh")
    subs = json.load(open(f"_work/{n}_subs.json")); dur = json.load(open(f"_work/{n}_segs.json"))["duration"]
    res = []
    for it in items:
        if not it.get("id") or not str(it.get("zh", "")).strip() or any(t["id"] == it["id"] for t in res):
            raise SystemExit("人后字需要非空文案和唯一 id")
        a, b = T(subs, dur, it["frm"]), min(dur - 0.05, T(subs, dur, it["to"]))
        if a < TITLE_END + 0.1:
            raise SystemExit(f"人后字开始时间请晚于 {TITLE_END + 0.1:.1f} 秒")
        if b - a < 0.6:
            raise SystemExit("人后字有效时长不足 0.6 秒，请调整起止时间")
        if res and a < res[-1]["to"]:
            raise SystemExit("人后字出现区间不能重叠")
        size = it.get("size", 230)
        if size <= 0: raise SystemExit("字号必须为正数")
        fs = min(size, 960 / max(1, len(it["zh"])))
        w = width(it["zh"], fs); x0, x1 = int(max(0, 540 - w / 2) / 1.5), int(min(1080, 540 + w / 2) / 1.5)
        pre = min(2.0, a)
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{a - pre:.3f}", "-c:v", "libvpx-vp9", "-i", f"public/person_{n}.webm", "-ss", f"{pre:.3f}",
                              "-t", f"{b - a:.3f}", "-vf", "fps=10,alphaextract", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout
        fr = np.frombuffer(raw, dtype=np.uint8).reshape(-1, 1280, 720)[:, :, x0:x1]
        tops = []
        for m in fr:
            if (m > 128).mean() > 0.97: continue
            solid = np.convolve(((m > 128).sum(1) > 25).astype(int), np.ones(10, dtype=int), "valid")
            rows = np.where(solid == 10)[0]
            if len(rows): tops.append(rows[0] * 1.5)
        if len(tops) < max(1, len(fr) * 0.8):
            raise SystemExit("有效遮罩帧不足，请检查人像是否分割成功")
        top = float(np.percentile(tops, 5))
        y = max(it.get("min_y", MIN_Y), min(MAX_Y, top + COVER * fs - fs / 2))   # min_y：人站得高的段落可放更高（镜头上摇时头顶到 y≈420）
        r = dict(id=it["id"], from_=round(a, 3), to=round(b, 3), zh=it["zh"], size=size, y=round(y), headTop=round(top), cover=round(max(0.0, (y + fs / 2 - top) / fs), 2))
        if r["cover"] > COVER:
            raise SystemExit("遮挡超过 18%，请调整时间、min_y 或字号")
        if "en" in it: r["en"] = it["en"]
        if "dimAt" in it: r["dimAt"] = round(T(subs, dur, it["dimAt"]), 3)
        res.append(r)
        print(f"{n} {it['zh']:8} {a:6.2f}-{b:6.2f} 字高 {fs:.0f} 头顶 {top:.0f} → y {y:.0f}，最多被挡 {r['cover']:.0%}" + ("  ⚠ 停留不到 1.2 秒" if b - a < 1.2 else ""))
    out[n] = res
ts = "// 由 scripts/behind_place.py 生成：人物背后大字（位置按抠像实测头顶高度）\n"
ts += "export type BehindSpec = { id: string; from_: number; to: number; zh: string; size: number; y: number; en?: string; dimAt?: number; headTop?: number; cover?: number };\n"
for n, res in out.items():
    ts += f"export const BEHIND_{n.upper()}: BehindSpec[] = {json.dumps(res, ensure_ascii=False)};\n"
ts += f"export const OPENING: [string, string, string] = {json.dumps(TITLE, ensure_ascii=False)};\n"
ts += f"export const TITLE_END = {TITLE_END};\n"
Path("src/behind.ts").write_text(ts, encoding="utf-8")
