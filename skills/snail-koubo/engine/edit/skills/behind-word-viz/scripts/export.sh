#!/bin/zsh
# snail-koubo · 2026-12-17。离线渲染 C1-Koubo，复用精剪原声。
# 模板改编自喂鱼（sakuraoxo）· https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills · CC BY-NC-SA 4.0
set -euo pipefail
fail() { print -u2 -- "$*"; exit 1; }
[[ $# == 2 && -n "$1" && -n "$2" ]] || fail "用法：export.sh <工程目录> <全新输出.mp4>"
HERE="${0:A:h}"
P="${1:a}"
OUT="${2:a}"
[[ "${OUT:e:l}" == mp4 && ! -e "$OUT" && ! -L "$OUT" ]] || fail "请指定尚不存在的 MP4 文件：$OUT"
V="$P/public/aroll_c1.mp4"
CLI="$P/node_modules/.bin/remotion"
CHROME="${CHROME_BIN:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
[[ -x "$CLI" ]] || fail "缺少工程内的 Remotion 依赖，未尝试安装"
[[ -x "$CHROME" && -f "$CHROME" && "$CHROME" == /* ]] || fail "请用 CHROME_BIN 指定本机 Chrome 可执行文件的绝对路径"
[[ -s "$V" && -s "$P/src/index.ts" && -s "$P/src/data.ts" && -s "$P/src/behind.ts" ]] || fail "缺少精剪口播或工程数据"
grep -Eq 'C1_DUR = [0-9.]*[1-9]' "$P/src/data.ts" || fail "请先生成字幕与时长"
frames() { ffprobe -v error -select_streams v:0 -count_packets -show_entries stream=nb_read_packets -of default=nw=1:nk=1 "$1"; }
audio_hash() { ffmpeg -v error -nostdin -i "$1" -map 0:a:0 -c:a copy -f hash -hash sha256 -; }
N="$(frames "$V")"
[[ "$N" == <1-> ]] || fail "无法取得有效帧数"
A="$(audio_hash "$V")"
mkdir -p "${OUT:h}"
TMP="$(mktemp -d "${OUT:h}/.koubo.XXXXXXXX")"
print "渲染中间文件保存在 $TMP"
cd "$P"
export npm_config_offline=true
"$CLI" render src/index.ts C1-Koubo "$TMP/picture.mp4" --codec=h264 --muted --browser-executable="$CHROME"
ffmpeg -v error -nostdin -n -i "$TMP/picture.mp4" -i "$V" -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart "$TMP/final.mp4"
[[ "$(frames "$TMP/final.mp4")" == "$N" ]] || fail "渲染帧数与口播不一致"
[[ "$(audio_hash "$TMP/final.mp4")" == "$A" ]] || fail "音频与精剪口播不一致"
python3 -B "$HERE/check_av_sync.py" "$TMP/final.mp4" "$V"
python3 -B -c 'import os, sys; os.link(sys.argv[1], sys.argv[2])' "$TMP/final.mp4" "$OUT"
print "已保留精剪原声，共 $N 帧。输出至 $OUT"
