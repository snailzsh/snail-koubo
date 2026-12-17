#!/usr/bin/env python3
# 改编自喂鱼（sakuraoxo）· weiyu-vibevideo-skills · CC BY-NC-SA 4.0
# https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills · snail-koubo 2026-12-17
"""仅读取成片与原声信号并计算偏移，不自动覆盖任何视频。"""
import subprocess
import sys


import numpy as np

RATE = 8000
THRESHOLD = 0.010
MAX_LAG = 0.25


def pcm(path, start, length):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ss", f"{start:.3f}", "-t", f"{length:.3f}",
         "-map", "0:a:0", "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                         check=True, capture_output=True, text=True).stdout
    return float(out.strip())


def offset_at(final, aroll, start, length):
    a, b = pcm(aroll, start, length), pcm(final, start, length)
    n = min(len(a), len(b))
    if n < RATE * 2 or np.std(a[:n]) < 1e-4 or np.std(b[:n]) < 1e-4:
        return None
    a, b = a[:n] - a[:n].mean(), b[:n] - b[:n].mean()
    size = 2 * n
    corr = np.fft.irfft(np.fft.rfft(b, size) * np.conj(np.fft.rfft(a, size)), size)
    lag_max = int(MAX_LAG * RATE)
    lags = np.r_[np.arange(0, lag_max + 1), np.arange(-lag_max, 0)]
    values = np.r_[corr[:lag_max + 1], corr[-lag_max:]]
    return float(lags[int(np.argmax(values))] / RATE)


def measure(final, aroll):
    total = min(duration(final), duration(aroll))
    length = min(12.0, total)
    starts = [max(0.0, (total - length) * x) for x in (0.1, 0.5, 0.9)]
    found = [v for v in (offset_at(final, aroll, s, length) for s in starts) if v is not None]
    if not found:
        raise SystemExit("❌ 无法测量音画偏移：音频太短或无声")
    if max(found) - min(found) > 0.02:
        raise SystemExit(f"❌ 三处偏移不一致 {found}，请人工检查，未修改文件")
    return float(np.median(found))


def main():
    if len(sys.argv) != 3:
        raise SystemExit("用法：check_av_sync.py <成片> <干净口播>")
    offset = measure(*sys.argv[1:])
    print(f"音频偏移 {offset * 1000:+.1f} ms")
    if abs(offset) > THRESHOLD:
        raise SystemExit("音频偏移超过 10 ms，请检查合成与源文件，不自动改写")


if __name__ == "__main__":
    main()
