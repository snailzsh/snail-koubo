#!/bin/bash
# 2026-12-17 snail-koubo · adapted from aliladyman/ai-jian-koubo · AGPL-3.0
#
# 步骤 0-4 自动化流水线
# 用法: ./run_transcribe.sh <video.mp4> [base_output_dir] [--engine]
#
#   --flash       只用极速版 auc_turbo（一次直出、最快；只开了一个资源时用这个）
#   --v3-standard 只用标准版 auc（异步 submit/query 轮询）
#
# 输出: base_output_dir/1_转录/
#   ├── audio.mp3
#   ├── volcengine_v3_result.json
#   └── subtitles_words.json
#

set +x
set -e
umask 077

VIDEO_PATH="${1:-}"
BASE_DIR="${2:-.}"
ENGINE=""
ALLOW_UPLOAD=false

# 检测引擎参数（任意位置）
for arg in "$@"; do
  case "$arg" in
    --v3-standard) ENGINE="v3-standard" ;;
    --flash)       ENGINE="flash" ;;
    --allow-upload) ALLOW_UPLOAD=true ;;
  esac
done

if [ "$ALLOW_UPLOAD" != true ]; then
  echo "未确认音频上传：用户同意将本次音频发送到火山引擎后，才可传 --allow-upload" >&2
  exit 1
fi

if [ -z "$VIDEO_PATH" ]; then
  echo "用法: $0 <video.mp4> [base_output_dir] [--flash|--v3-standard]"
  exit 1
fi

if [ ! -f "$VIDEO_PATH" ]; then
  echo "❌ 视频文件不存在: $VIDEO_PATH"
  exit 1
fi

# 依赖预检
for cmd in ffmpeg node python3 curl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "❌ 缺少依赖: $cmd"
    case "$cmd" in
      ffmpeg) echo "   macOS: brew install ffmpeg" ;;
      node)   echo "   macOS: brew install node" ;;
    esac
    exit 1
  fi
done

SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
export PYTHONUTF8=1  # 让子进程 python 用 UTF-8，避免中文路径/日志在某些 locale 下乱码

[ -n "$ENGINE" ] || { echo '请明确选择已授权的 --flash 或 --v3-standard' >&2; exit 1; }
TRANSCRIBE_DIR="$BASE_DIR/1_转录"

python3 "$SKILL_DIR/scripts/lib/transcription_scope.py" pipeline "$VIDEO_PATH" "$BASE_DIR"

# ── 步骤 1: 提取音频 ────────────────────────────────────
echo "📦 步骤1: 提取音频..."
ffmpeg -i "file:$VIDEO_PATH" -vn -acodec libmp3lame -n "file:$TRANSCRIBE_DIR/audio.mp3" 2>/dev/null
echo "✅ 音频已保存: $TRANSCRIBE_DIR/audio.mp3"

# ── 步骤 2+3: 转录 ─────────────────────────────────────
echo "🚀 步骤2+3: 转录（引擎: ${ENGINE}）..."

case "$ENGINE" in
  flash)
    bash "$SKILL_DIR/scripts/volcengine_flash_transcribe.sh" "$TRANSCRIBE_DIR/audio.mp3" "$TRANSCRIBE_DIR" --allow-upload
    RESULT_FILE="$TRANSCRIBE_DIR/volcengine_v3_result.json"
    ;;
  v3-standard)
    bash "$SKILL_DIR/scripts/volcengine_v3_transcribe.sh" "$TRANSCRIBE_DIR/audio.mp3" "$TRANSCRIBE_DIR" --allow-upload
    RESULT_FILE="$TRANSCRIBE_DIR/volcengine_v3_result.json"
    ;;
  *)
    echo "❌ 未知引擎: $ENGINE"
    exit 1
    ;;
esac

echo "✅ 步骤2+3 完成"


# ── 步骤 4: 生成字幕 ───────────────────────────────────
echo "📝 步骤4: 生成字幕..."
node "$SKILL_DIR/scripts/generate_subtitles.js" \
  "$RESULT_FILE" \
  "" \
  "$TRANSCRIBE_DIR"

echo ""
echo "🎉 流水线完成！"
echo "   输出目录: $TRANSCRIBE_DIR"
ls -lh "$TRANSCRIBE_DIR"/*.mp3 "$TRANSCRIBE_DIR"/*.json 2>/dev/null | awk '{print "     "$9"  "$5}'
