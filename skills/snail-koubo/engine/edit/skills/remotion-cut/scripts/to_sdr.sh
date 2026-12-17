#!/bin/zsh
# 喂鱼（sakuraoxo）· https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills · CC BY-NC-SA 4.0
# 2026-12-17 · 蜗牛口播独立版适配。变更说明见 engine/edit/CHANGES.md。
# HDR → SDR BT.709，并修掉 AVFoundation 导出时没有色调映射的第 1 帧。
# 用法: to_sdr.sh <原视频> <输出.mp4> [起始秒 时长秒]
set -e
IN="${1:?原视频}"; OUT="${2:?输出.mp4}"
HERE="${0:A:h}"
TMP="${OUT:r}.tonemap.mp4"
[[ ! -e "$TMP" && ! -e "$OUT" ]] || { echo "目标文件已存在"; exit 1; }
if [ -n "${3:-}" ]; then swift "$HERE/to_sdr.swift" "$IN" "$TMP" h264 "$3" "${4:?时长}"; else swift "$HERE/to_sdr.swift" "$IN" "$TMP"; fi
ffmpeg -v error -y -i "$TMP" \
  -vf "trim=start_frame=1,setpts=PTS-STARTPTS,tpad=start=1:start_mode=clone,format=yuv420p" \
  -c:v libx264 -preset medium -crf 12 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a copy -movflags +faststart "$OUT"
echo "✅ SDR: $OUT"
