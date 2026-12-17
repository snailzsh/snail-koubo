#!/bin/zsh
# 改编自喂鱼（sakuraoxo）· weiyu-vibevideo-skills · CC BY-NC-SA 4.0
# https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills · snail-koubo 2026-12-17
set -euo pipefail
P="${1:?用法：person.sh <工程> c1}"
[[ "${2:-c1}" == c1 ]] || { print -u2 "当前工程仅支持 c1"; exit 2; }
V="$P/public/aroll_c1.mp4"
OUT="$P/public/person_c1.webm"
[[ -s "$V" && ! -e "$OUT" && ! -L "$OUT" ]] || { print -u2 "缺少干净口播或已有同名遮罩，终止"; exit 1; }
[[ "$(ffprobe -v error -select_streams v:0 -show_entries stream=avg_frame_rate -of default=nw=1:nk=1 "$V")" == 30/1 ]] || { print -u2 "需要 30fps 口播"; exit 1; }
mkdir -p "$P/_work/matte"
TEMP="$(mktemp -d "$P/_work/matte/job.XXXXXXXX")"
swift "${0:A:h}/seg.swift" "$V" 720 1280 2>"$TEMP/seg.log" | \
  ffmpeg -v error -n -i "$V" -f rawvideo -pix_fmt gray -s 720x1280 -r 30 -i - \
  -filter_complex "[0:v]scale=720:1280,fps=30[b];[1:v]gblur=sigma=1.2,format=gray[m];[b][m]alphamerge=shortest=1,format=yuva420p[v]" -map "[v]" -an \
  -c:v libvpx-vp9 -b:v 2M -deadline good -cpu-used 4 -row-mt 1 -auto-alt-ref 0 "$TEMP/person.webm"
count() { ffprobe -v error -select_streams v:0 -count_packets -show_entries stream=nb_read_packets -of default=nw=1:nk=1 "$1"; }
[[ "$(count "$V")" == "$(count "$TEMP/person.webm")" ]] || { print -u2 "遮罩与口播帧数不符"; exit 1; }
ln "$TEMP/person.webm" "$OUT"
print "已生成 $OUT。请继续测量文字位置，核查遮罩。"
