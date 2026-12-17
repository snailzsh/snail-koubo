#!/bin/zsh
# 2026-12-17 snail-koubo 独立版。只建工程，不联网，不初始化 Git。
set -euo pipefail
[[ $# == 1 && -n "$1" ]] || { print -u2 "用法：new_project.sh <全新工程目录>"; exit 2; }
P="${1:a}"
[[ ! -e "$P" && ! -L "$P" ]] || { print -u2 "已有同名文件或工程，拒绝覆盖：$P"; exit 1; }
SRC="${0:A:h:h}/assets/template"
mkdir -p "${P:h}"
mkdir "$P"
mkdir -p "$P/src" "$P/public/img" "$P/public/sfx" "$P/_work/en"
cp "$SRC"/{package.json,tsconfig.json,remotion.config.ts} "$P/"
cp "$SRC"/src/*.{ts,tsx} "$P/src/"
printf '%s\n' '{"_title":["","",""],"_title_end":0,"c1":[]}' > "$P/_work/behind_spec.json"
print "工程已创建：$P"
print "预览前请准备工程的 npm 依赖。未安装依赖、未复制任何素材。"
