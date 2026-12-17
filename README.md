# 蜗牛口播 · snail-koubo

一个用于中文真人口播的 Codex Skill。先在本机网页上核对口误、重说、错字，再剪气口，看原声预览。确认后输出干净口播和字幕。首个包装风格是「真人全屏 · 人后大字」。

增强版审核和喂鱼精剪所需的源代码已经内置，无需分别安装两套 Skill。保留有意义的转折词，气口只剪一次。换风格复用同一份剪辑。

## 开始使用

将 [skills/snail-koubo](skills/snail-koubo) 整个目录放到目标项目的 `.agents/skills/` 下，保留内部结构。已有同名安装时先核对版本，不覆盖自定义风格。在该项目中打开 Codex，选择 `$snail-koubo`，附上素材即可。

> 用 $snail-koubo 剪这条口播。先让我确认口误，再给我看原声预览。暂时不加音乐和音效。

> 这版剪点确认了，用人后大字做两组关键帧让我选。

> 给蜗牛口播增加“白板讲解”风格，用这版已确认的口播试一遍，保留原版。

目前按单个竖屏视频、一条同步主音轨设计。原声精剪会调整停顿、接缝和响度。预览为 720×1280，定稿与首版包装为 1080×1920、30 fps。原素材与已有导出留在原处。

## 运行环境

- 在 macOS 上使用。基础剪辑需要 Python 3.10+ 与 NumPy、Node.js 18+、FFmpeg、FFprobe、Bash、zsh。FFmpeg 需支持 libx264、libmp3lame、libvpx-vp9。
- 新转录需要 curl、火山引擎录音文件识别权限和本地私有配置。仅在授权后上传指定音频，可能产生费用。已有同片审核结果可直接复用。详见 [转录与审核](skills/snail-koubo/engine/review/GUIDE.md)。
- 人物分割与 HDR 转换使用 macOS 的 Swift 和系统框架。包装需要 Chrome、npm 和工程内的 Remotion 依赖。在新工程目录执行 `npm install --offline --ignore-scripts --no-audit --no-fund` 可使用现有缓存。若缺包，确认联网后再去掉 `--offline`。可选的语音复查需要本地 faster-whisper 及已缓存模型。
- 压缩包不含 API 密钥、个人素材、音效库、第三方字体、模型或 node_modules。

## 新增风格

每种风格在 `skills/snail-koubo/styles/` 下各用一个目录。可参考 [人后大字](skills/snail-koubo/styles/behind-word/STYLE.md)。新建 `styles/whiteboard/STYLE.md`，首行写 `# 白板讲解`，正文写适用内容、画面规则、关键帧、渲染步骤和检查方法。小写英文、数字和连字符组成的目录名就是调用名。若需新的动画或渲染脚本，随该风格放入目录。

`styles` 自动发现说明。`handoff` 将风格指引与 `handoff.json` 放在新目录。视频路径相对于该文件，`subtitles` 和 `words` 使用剪后秒数，`segments` 使用帧号。放入说明即可被识别，新效果仍需实现和验收。完整命令见 [Skill 主流程](skills/snail-koubo/SKILL.md)。

## 本地验证

从仓库根目录执行。测试合成 6 秒音画，用模拟转录和本机回环审核服务验证删留、纠错、气口、原声预览、定稿及换风格。各次测试在 local-tests 下保留独立结果。不会调用真实转录、抠像或发布服务。

```bash
python3 -B skills/snail-koubo/scripts/koubo.py doctor
python3 -B skills/snail-koubo/scripts/koubo.py styles
python3 -B tests/test_tail.py
python3 -B tests/smoke.py --work local-tests
```

## 署名与许可

审核模块改编自栗氪聊AI 的 [AI剪口播](https://github.com/lcbuaaliu/ai-jian-koubo) 和逸光的 [增强版](https://github.com/aliladyman/ai-jian-koubo)。精剪和首个风格改编自 [喂鱼（sakuraoxo）· weiyu-vibevideo-skills](https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills)。原许可、改动和对外分发前的核对项见 [PUBLISHING.md](PUBLISHING.md)。
