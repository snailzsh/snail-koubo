![蜗牛口播 · Snail Koubo。剪掉重说，留下说话的节奏。](docs/assets/snail-koubo.png)

<p align="center">
  <a href="docs/start.md"><strong>安装</strong></a> ·
  <a href="skills/snail-koubo-2/SKILL.md"><strong>2.6 入口</strong></a> ·
  <a href="#逐字审核">审核页</a> ·
  <a href="#人后大字">样帧</a> ·
  <a href="docs/try.md">离线试剪</a> ·
  <a href="docs/styles.md">加风格</a>
</p>

**用 Codex 剪中文真人口播。** 在逐字稿上划掉重说的那一遍，听听剪口顺不顺。满意就导出原声版，想换画面也可以沿用这版剪点和字幕。

`macOS` `单人单音轨` `9:16` `1080p · 30fps`

## 2.6 · 让画面跟着一段话走

[安装两个 Skill](docs/start.md) 后，从 `$snail-koubo-2` 开始。1.0 负责逐字审核、剪气口和确认原声。2.6 复用同一份定稿、字幕和词时间，安排每段画面。支持纯口播、科普、教程、测评和故事五种内容判断，一条片里可以穿插不同镜头。

```text
用 $snail-koubo-2 剪这条口播，只留原声。
先看完整稿，自己判断哪里留真人，哪里值得做图解或用录屏。
先给我看两组关键帧。
```

**试一个跨句例子。** 讲到「助手写了四百字，我让它精简，最后只剩两句」时，信纸先铺满，划掉多余内容，等说到结果再收短。真人可以退到角落，也可以一直留在画面里。打开[导演工作台](skills/snail-koubo-2/references/studio.md)，点「段落导演」查看候选，采用后另存新版本，再点「静音看整段」检查衔接。

| 想怎么改 | 可以直接说 |
| --- | --- |
| 人后大字 | 这一句换蓝色宋体，保持字幕、声音和剪点不动。 |
| 文件夹图解 | 说到行程、交通、住宿时逐项展开，最后收回文件夹。支持 1–5 项。 |
| 已有录屏 | 这里有鼠标，放大操作区域，别再加第二个指针。 |
| 只听剪口 | 给我原声预览，先不包装。 |

可选暗金、蓝白和经典宋体，也能按镜头调整。成片为竖屏 1080 × 1920、30 fps，可嵌入横屏素材。可使用已有录屏，也可在授权后录指定窗口，按标记对齐点击、拖动和局部放大。暂不自动识别按钮或导出横屏。段落建议基于中文规则，需结合原话和实拍复核。

[段落导演](skills/snail-koubo-2/references/staging.md) · [素材选配](skills/snail-koubo-2/references/broll.md) · [看分镜方法](skills/snail-koubo-2/references/directing.md) · [调样式和渲染](skills/snail-koubo-2/references/render.md) · [合成素材测试](docs/try.md)

## 先用 1.0 剪好原声

[安装好以后](docs/start.md)，在 Codex 里附上原片，复制这段话。

```text
用 $snail-koubo 剪这条口播。
先标出口误、卡壳和重说，给我审核。
确认后再剪气口，保留强调前的停顿。
只给我原声预览，不加音乐和音效。
```

新转录会在你授权后把这条视频的音频发给火山引擎，可能产生费用。想先看流程，可以 [用合成素材试跑](docs/try.md)，不需要密钥。

## 逐字审核

同一句话录了两遍，第二遍就一定更好吗？点一下文字，回听原片再决定。划过文字可以标记删除或恢复，双击可以改单处错字。

![本机审核页截图。逐字稿标出了重复的“我也”“去”和语气词“呃”，底部波形对应这段合成音。](docs/assets/review.png)

*上图是实际审核界面，使用模拟逐字稿和合成音。红色代表待删内容，灰色停顿留给下一步处理。*

| 录到或识别到的内容 | 怎么处理 | 剪完后 |
| --- | --- | --- |
| 先~~去~~去看一下 | 重复的「去」连同对应音画一起剪掉 | 先去看一下 |
| **然后**再来告诉我 | 「然后」交代先后顺序，保留 | 然后再来告诉我 |
| 再来告**素**我 | 双击把「素」改成「诉」，声音保持原样 | 再来告诉我 |

核对完，点 **确认删留并导出 FCPXML**。这一步会保存审核记录，无需安装 Final Cut Pro。随后回到 Codex 看原声预览。

## 人后大字

目前内置一种风格，叫「真人全屏 · 人后大字」。平时让人说话，讲到重点时才把关键词放到人物身后。

| 开场标题 | 双语字幕 | 前景遮挡 |
| :---: | :---: | :---: |
| ![悟空上方出现两行标题「剪口播，该留什么」](docs/assets/opening.png) | ![划掉重复的「去」，下方显示中英文字幕](docs/assets/subtitles.png) | ![悟空的金色发梢遮住「停顿」两字的下沿](docs/assets/behind-word.png) |

*三张样帧用内置 Remotion 组件渲染。右图把「停顿」放在悟空的金色发梢后面。这里用透明贴纸演示遮挡，真人发丝和手势的抠像效果需要用实拍素材检查。*

原声预览听完后，按需要选一句发给 Codex。

**只要剪好的原声**

```text
确认这版原声预览。导出高清竖屏视频。
字幕数据单独给我，画面上不加字。
```

**继续做画面**

```text
确认这版原声预览。用人后大字。
挑两个关键词，做两组关键帧让我选。
选定后再导出整片。
```

**保留这次剪辑，试自己的风格**

```text
给蜗牛口播新增“白板讲解”风格。
沿用这版剪点和字幕，保留原版。
在新目录试做，先给我一张关键帧。
```

「白板讲解」是新增风格的例子。换画面可以复用定稿，改语速或重新删句需要另做剪辑。[查看风格模板和接入方法 →](docs/styles.md)

## 文件去哪找

| 你要看什么 | 位置 |
| --- | --- |
| 原声预览，720 × 1280 | 工程中的 `preview.mp4` |
| 无包装定稿，1080 × 1920 | 工程中的 `public/aroll_c1.mp4` |
| 剪后字幕和逐词时间 | 工程中的 `_cut/subs.json`、`_cut/words_out.json` |
| 新风格使用的剪辑数据 | 新风格目录中的 `handoff.json` 和 `STYLE.md` |
| 带包装的成片 | 导出时指定的新 MP4 文件 |

<details>
<summary><strong>常见问题</strong>　多机位、转录、原声和换风格</summary>

**要单独安装上游项目吗？** 不用。审核和精剪已在 1.0 中。要用可调包装，请把仓库里的 1.0、2.6 两个目录一起安装。电脑仍需要对应的 [运行环境](docs/start.md#运行环境)。

**横屏和多机位能直接用吗？** 首版按单人竖屏处理。横屏先确认裁切，多机位或外录音先选主画面、对齐声音，准备单音轨母版。

**保留原声会处理音量吗？** 精剪会修整剪口、停顿和响度。包装阶段直接复用精剪音轨。只需原声时，可以在无包装定稿这一步结束。

**能只换字幕样式吗？** 可以。保留已定稿的完整工程，让 Codex 在新目录里按剪后时间排版。无需重新上传或识别。

</details>

## 来源与许可

- 逐字审核改编自栗氪聊AI 的 [AI剪口播](https://github.com/lcbuaaliu/ai-jian-koubo) 和逸光的 [增强版](https://github.com/aliladyman/ai-jian-koubo)，保留 [AGPL-3.0](skills/snail-koubo/engine/review/LICENSE)。
- 气口精剪与人后大字改编自 [喂鱼（sakuraoxo）· weiyu-vibevideo-skills](https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills)，保留 [CC BY-NC-SA 4.0](skills/snail-koubo/engine/edit/LICENSE) 和 [作者声明](skills/snail-koubo/engine/edit/NOTICE.md)。

[分发与商用前核对](PUBLISHING.md)　·　[Skill 主流程](skills/snail-koubo/SKILL.md)　·　[审核脚本用法](skills/snail-koubo/engine/review/GUIDE.md)　·　[人后大字制作说明](skills/snail-koubo/styles/behind-word/STYLE.md)
