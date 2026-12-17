# 真人全屏 · 人后大字

适合竖屏单人讲解。以真人和原声为主，中文字幕跟随语气，重点词从人物身后出现。只强调转折、结论或观众需要记住的短语。没有可用素材的地方保留真人，演示工具时用真实录屏或成品。默认不加音效、音乐、配音或封面。

## 从确认过的剪辑开始

用同目录的 `handoff.json` 核对风格为 `behind-word`，相对该文件解析 `video`。路径应指向原工程的 `public/aroll_c1.mp4`，文件摘要应与 `videoSha256` 相符。字幕 `subtitles`、词时刻 `words` 和下文的时间都以剪后视频的秒数为准。剪辑有改动就重新交接，保留旧工程。

设 `S` 为安装后的 snail-koubo 目录，`P` 为本次剪辑工程绝对路径，`OUT` 为指定的全新 MP4 路径。需要本机 macOS、Swift、FFmpeg、FFprobe、Python 3、NumPy、Node.js、已安装的工程依赖和本地 Chrome。缺少依赖时说明缺项，停止相应步骤，不自动联网安装。

```zsh
H="$S/engine/edit/skills/behind-word-viz/scripts"
export CHROME_BIN="${CHROME_BIN:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
python3 -B "$H/make_data.py" "$P"
zsh "$H/person.sh" "$P" c1
```

仅在口播确定后生成一次人像。若已对同一版口播生成并核验过 `public/person_c1.webm`，复用它。可选英文字幕放 `_work/en/c1.txt`，每行按原顺序写 `当前中文字幕 | English`，再运行字幕生成步骤。

## 先看关键帧

按真实台词编辑工程内的 `_work/behind_spec.json`。下例仅说明格式，标题和时间要按本片改写。没有片头时把三个字符串留空，结束时间设为 0。

```json
{
  "_title": ["换个对话", "就忘了？", ""],
  "_title_end": 3,
  "c1": [
    {"id": "kw1", "zh": "上下文", "frm": 4.2, "to": 5.7}
  ]
}
```

每次选 2–5 个字，最好停留 1.2 秒以上。按出现顺序排列，首词距标题结束至少 0.1 秒，区间不重叠，每个至少 0.6 秒。定位脚本按实测头顶高度计算位置，若遮挡超过字高 18%，调整时机、字号 `size` 或纵坐标下限 `min_y` 后重测。检查头发、眼镜和手势边缘。

```zsh
python3 -B "$H/behind_place.py" "$P"
python3 -B "$H/matte_qa.py" "$P" c1
```

用 2–3 组不同的标题排版或重点词设计出实际关键帧。每次更新设计后重新生成位置，改用新文件名。下例将 `FRAME` 设为重点词显示稳定时的帧号（秒数乘 30 向下取整），`PNG` 设为全新绝对路径。给用户看图并等选定，再按选定方案重建数据并导出。

```zsh
( cd "$P" && npm_config_offline=true ./node_modules/.bin/remotion still src/index.ts C1-Koubo "$PNG" --frame="$FRAME" --browser-executable="$CHROME_BIN" )
```

## 导出与复核

```zsh
zsh "$H/export.sh" "$P" "$OUT"
```

导出脚本静音渲染 1080×1920、30 fps 的画面，直接封入精剪原音轨。帧数、音频数据摘要和信号偏移通过检查后才写入指定路径。中间文件保留在输出目录内独立的隐藏目录里。交付前全片逐帧检查字幕、遮罩、切点与黑帧，回听剪口和尾音。记录检查结果，只交本地文件。

改编自喂鱼（sakuraoxo）的 [weiyu-vibevideo-skills](https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills)，沿用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。snail-koubo 于 2026-12-17 调整了剪辑交接、单条工程、离线导出及原声核验。
