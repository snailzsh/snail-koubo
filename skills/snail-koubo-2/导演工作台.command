#!/bin/zsh
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export SNAIL_OPEN=1
echo '工作台只在本机运行。使用时请保留这个窗口，结束时按 Control + C。'
exec "${0:A:h}/scripts/koubo2" studio "${SNAIL_WORKSPACE:-$HOME/Movies/蜗牛导演工作台/项目}"
