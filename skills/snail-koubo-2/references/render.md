# 可调版竖屏包装

2.6 支持 [B-roll 选配与插入](broll.md)，用 [导演台](studio.md) 编排与验证。局部预览命令 `scripts/koubo2 clip 分镜.json 30 90 样片.mp4` 取 [30,90)，跳过片段外画面，截取定稿原声并编码 AAC。整片用 render，校验音轨包摘要。

由 Agent 根据台词和素材填写分镜。用户只需要描述想看的样子。先确认有 Node.js、@napi-rs/canvas、FFmpeg 和 FFprobe，透明 VP9 需 libvpx 解码。在新安装的 Skill 目录运行 `npm ci --ignore-scripts --no-audit --no-fund` 安装锁定的绘图库。按工程使用绝对路径，素材只取已授权来源。

## 1. 复用声音和时间轴

`S` 是本 Skill 实际目录，`E` 是 1.0 目录，`P` 是已确认的 1.0 工程，`JOB` 是本片内的新包装目录。已交接就跳过第一行。固定的 behind-word 参数只用来取得 1.0 的校验后数据，本节处理画面，不执行交接中的原版渲染步骤。没有有效定稿时回到审核流程，不伪造回执。

```sh
python3 -B "$E/scripts/koubo.py" handoff "$P" --style behind-word --out "$JOB"
"$S/scripts/koubo2" init "$JOB/handoff.json" "$JOB/plan.json"
```

读 handoff.json 的 video、videoSha256、frames、fps、subtitles、words、segments。剪后字幕是 [起秒,止秒,文字]，词是 [文字,起秒]。init 只建一个空分镜。按段填入 plan.json，保留交接不变。需人后字、真人让位时，复用同一剪辑的透明人像，核对来源、时间线和轮廓。缺少时按 1.0 的人后大字说明执行：

```sh
zsh "$E/engine/edit/skills/behind-word-viz/scripts/person.sh" "$P" c1
```

把 `$P/public/person_c1.webm` 的实际绝对路径写到 matte。也支持同剪点、从 000000 开始的灰度 PNG 蒙版序列 `目录/%06d.png`。人像错分时先修遮罩，不把旧片的坐标或音频偏移当默认值。只有录屏或纯字幕时不用遮罩。

## 2. 一个组合示例

以下仅解释字段，替换为本片的路径、真实时间和光标位置。所有相对路径按分镜文件目录解析，交接里的视频按交接文件目录解析。只有本机文件，不传远程地址。剪后帧从 0 起，含 start、不含 end。空档留真人，不叠两套字幕。若只做局部改动，以现有分镜另存新版本，只改指定字段。

```json
{
  "handoff": "handoff.json",
  "matte": "../public/person_c1.webm",
  "preset": "gold",
  "theme": {"size":220, "subSize":72},
  "captions": true,
  "highlights": ["资料","文件夹"],
  "shots": [
    {"type":"behind","start":12,"end":78,"title":"先看资料",
     "theme":{"headingFont":"Songti SC","heading":"#99D8FF"}},
    {"type":"folder","start":90,"end":330,"title":"我的资料","reader":"AI",
     "items":[{"text":"个人介绍","at":{"word":"个人介绍","occurrence":1,"offset":-4}},
              {"text":"手头的事","at":190},{"text":"已做的决定","at":225}],
     "collect":250,"read":278},
    {"type":"screen","start":343,"end":470,"source":"演示.mp4","sourceIn":30,
     "title":"打开文件夹","cursor":"recorded",
     "focus":[{"at":395,"x":0.65,"y":0.51,"center":[0.5,0.49],"zoom":1.4,"click":true},
              {"at":443,"x":0.5,"y":0.5,"zoom":1}]}
  ]
}
```

- start、end、at、collect、read 可用整数帧，或用 word 指定剪后连续字词的起点。出现多次必须填 occurrence（第 1 次起），offset 是加减帧数。词表只提供词起点，听审后再定落点。
- `preset` 从 `scripts/koubo2 library` 选。内置 gold 暗金、blue 蓝白、classic 宋体白字。theme 可全局或单镜头指定。font 同时控制图解、标题和字幕。只换人后字用 headingFont，只换字幕用 subtitleFont，单独设置的字形优先。字体可用本机可用字体名或本地 OTF/TTF/TTC/WOFF 文件路径。size 为大字字号，subSize 为字幕字号。heading 大字、subtitle 字幕、accent 强调和文件夹、folderTitle 文件夹标题、text 图解正文和录屏标题、background 底色、secondary 关联色、success 成功色、outline 字幕描边色，均为 #RRGGBB。captionY 可覆盖字幕中心高度（整像素 100–1820，未填时随主镜头调整）。highlights 是字幕高亮短语列表。换主题无需重新抠像。字体缺字、超宽或对比度不足先调整再交付。
- `host` 可局部换字幕样式。纯真人无需写镜头。`behind` 单行 1–12 字，至少 12 帧，按真实字体测宽和遮罩留位。可指定 enterFrames、exitFrames（各 1–60 帧，默认 10、7，入场最多占本镜头三分之一），也可指定固定中心 y，实测遮挡过大时停止。原版喂鱼的双语和片头选项仍走原模板。
- `folder` 默认左下真人。指定 person 为 false 可全屏图解。1–5 个条目，首项离开头至少 8 帧，每项间隔和末项停留至少 12 帧。收回到开始读取的间隔至少 12 帧，每多一项再加 2 帧。读取到镜头结束至少 24 帧。条目建议 2–7 字。留足阅读时间，避免为了套时序加速原声。
- `screen` 使用本地视频，sourceIn 是原素材转为 30 fps 后的帧号。focus 可省略。x、y 是旋转校正后素材内从左上起的 0–1 坐标，zoom 为 1–6 倍。center 可另定取景中心以保留完整按钮或菜单。先确认实际动作再标 click。cursor 为 recorded 时保留源光标，只在标记处加圈；guide 补引导光标；off 不叠标记。素材自带圈则省略 click。源视频无论有无声音均不混入。细则见 [分镜规则](directing.md)。

### 人像与提示卡叠层

在 `shots` 同一级补可选的 `layers`。每层也用定稿绝对帧号或词锚点。主镜头互斥，前景可以重叠、跨主镜头或越过空档，后列的层绘在上方，统一字幕最后绘制。各层主题继承全片，可用本层 `theme` 调整。

```json
{
  "layers": [
    {"type":"person","start":343,"end":470,"scale":0.36,"x":0,"y":0.59},
    {"type":"callout","start":388,"end":436,"text":"点击保存","x":0.5,"y":0.68}
  ]
}
```

- `person` 使用同一剪辑的 matte。x/y 为完整透明人像画布左上角，scale 为等比缩放，三者相对输出画幅归一化。默认左下角、缩放至 40%。已由 folder 绘制真人时先设该镜 person 为 false，避免重复。
- `callout` 接收 1–16 字单行短句。x/y 为卡片中心，横向 0.4–0.6，纵向 0.05–0.95，默认 (0.5, 0.1)。按实际操作位置避让录屏标题、控件、字幕。
- `screen` 可改用[录屏清单](extensions.md#录屏清单)提供视频和焦点。用 `frame` 查看点击帧、提示停稳帧和操作结果。

## 3. 预检、选帧和交付

```sh
"$S/scripts/koubo2" check "$JOB/plan.json"
"$S/scripts/koubo2" frame "$JOB/plan.json" "$FRAME" "$JOB/样帧-$FRAME.png"
"$S/scripts/koubo2" render "$JOB/plan.json" "$JOB/竖屏-v1.mp4"
```

FRAME 换成本镜有效帧号。check 检查主视频摘要、帧数、素材时长、字体、越界与镜头冲突，不保证视觉可用。至少看每个镜头的停稳帧和操作结果。按项目规则等关键帧选定后再执行 render。命令拒绝覆盖，请使用新输出名。渲染逐帧读定稿和可选遮罩，输出 H.264 竖屏和定稿首条音轨，核对帧数和音频包摘要。仍要完整解码、听审、逐帧验收，结果只按实际报告。失败后不要交付不完整文件。

## 4. 扩展

新增风格、动效或对接录屏工具见[扩展说明](extensions.md)。在项目分镜中只写已安装的短名和参数。
