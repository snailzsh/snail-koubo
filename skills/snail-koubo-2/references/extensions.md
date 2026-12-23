# 蜗牛口播 2.6 扩展说明

2.2 新增组件和工作台的测试入口见 [导演台](studio.md)。`prepare` 可选用 `overlays(s)` 读取本镜重合叠层，用于预留空间。声明 `{baseFrame:true}` 后可在绘制时使用已调色、尚未遮罩的 `baseCanvas`，保持只读。主画面 render 的布局返回值作为 `layout` 传给叠层。

入口保持 `snail-koubo-2`。在 Skill 根目录运行 `scripts/koubo2 library` 看本机已安装项目，再按[分镜与渲染](render.md)做 `check`、`frame` 和 `render`。新增库文件后重新执行命令即可。旧版 1.0 的 `STYLE.md` 是交接指引，2.6 包装读取本目录的风格与动效。

## 新增风格

在 `styles/` 下添加一个 JSON。文件名去掉后缀就是 `preset`，用小写字母、数字和单连字符。比如 `mint.json` 可以写成下面这样。

```json
{
  "name": "薄荷",
  "direction": "教程里先看完整窗口，操作时只提醒一个按钮。",
  "defaults": {
    "behind": {"enterFrames": 6, "exitFrames": 8},
    "person": {"scale": 0.36, "x": 0.6},
    "callout": {"y": 0.18}
  },
  "theme": {
    "heading": "#CEFFEE",
    "accent": "#72EDC6",
    "background": "#11251F",
    "outline": "#081F1B",
    "subSize": 68
  }
}
```

`direction` 是可选的导演建议，给 Agent 选镜和编排时参考。程序按 `gold` 基础值、所选风格、本片 theme、单个镜头或叠层 theme 顺次覆盖。字体文件相对声明它的 JSON 解析。可选项见[字段说明](render.md)。已确认的 1.0 定稿可以反复换风格。

可选的 `defaults` 用来给单个动效指定默认行为，实际分镜里的同名参数优先。`library` 中的 `styleKeys` 列出每个组件开放的字段。人后字支持中心 y 和进出帧数，文件夹可控制是否展示人像，前景人像和提示卡可调位置。素材、录屏事件和镜头起止都写在对应项目的分镜里。

## 新增动效

在 `scripts/effects/` 内写独立的 CommonJS 组件。检查本地代码和依赖后，将文件短名加入同目录 `registry.json` 数组，仅登记已审阅的普通文件。每次加载都会执行已登记模块的顶层代码。分镜只指定 `type`，外部工程不能指定模块路径。下例 `underline.cjs` 提供一条随时间展开的强调线。

```js
module.exports = {
  name: '重点划线',
  kind: 'layer',
  prepare(shot, {need}) {
    need(Number.isFinite(shot.y) && shot.y > 0 && shot.y < 1, '请给出划线位置');
  },
  render({g, width, height, frame, shot, theme}) {
    const progress = Math.min(1, (frame - shot.start + 1) / 8);
    g.fillStyle = theme.accent;
    g.fillRect(width * .25, height * shot.y, width * .5 * progress, 8);
  }
};
```

登记后在 `layers` 里放 `{"type":"underline","start":30,"end":90,"y":0.64}`。搭配真实录屏使用时先核实标记位置。

- `kind` 选 `shot`（主镜头）或 `layer`（前景）。核心统一解析 start/end、时间范围、主题和主镜头冲突。前景按列表顺序绘制。可在导出对象里用 `styleKeys` 声明允许风格设置的外观字段，组件的 prepare 负责校验合并后的实际值。
- `prepare(shot, {at, local, need, fps})` 同步校验私有参数，可用 at 将额外词锚点转换成定稿帧号，local 按分镜目录解析本地文件。需要资源时返回 `{matte:true}` 或 `{video:true}`，也可同时返回。视频需给出 shot.source，可选 sourceIn，核心验证源时长、处理解码和释放。
- `render({g, frame, shot, theme, width, height, image, alpha, drawPerson, need})` 同步绘制当前帧。g 是 Canvas 2D 上下文，frame 是绝对帧号。声明视频时提供 image，声明人像时提供灰度 alpha 和 drawPerson({x,y,scale})，这里 x/y 为像素。主镜头可返回 `{captionY:1630}` 建议字幕位置。让结果只依赖当前帧，保证单帧预览和连续导出一致。
- 只接同一时间轴、画幅和绘制接口。外部动效可以先渲染成素材再用 screen，或按接口改写成独立组件。具体输入参考 `scripts/effects/folder.cjs` 和 `screen.cjs`。

## 录屏清单

采集工具只需交付本地视频和约定的 JSON。导入入口消费录好的结果。另行采集需要核实工具、窗口、操作和录制授权。以下为 `media/events.json` 的格式。

```json
{
  "schema": 1,
  "video": "demo.mp4",
  "cursor": "recorded",
  "events": [
    {"ms": 500, "x": 0.4, "y": 0.6, "zoom": 1.4, "click": true},
    {"ms": 1350, "x": 0.5, "y": 0.5, "zoom": 1}
  ]
}
```

分镜例子为 `{"type":"screen","capture":"media/events.json","start":30,"end":75,"sourceIn":9}`。capture 相对分镜，video 相对清单。capture 与原有的 source、focus 二选一。分镜 cursor 优先，缺省使用清单或 recorded。

- ms 从录屏首帧计时。x、y 是转正后完整视频的归一化坐标。zoom 默认 1，center、click 和 cursor 语义见[分镜说明](render.md)。events 可为空，提供时只放稀疏操作点，采集端先合并同帧动作，转换后按帧严格递增。
- 源帧取 `round(ms × 30 / 1000)`，定稿帧取 `start + 源帧 - sourceIn`。示例中首次点击落在第 36 帧。仅保留本镜头 [start,end) 的点。sourceIn 采用统一的 30 fps 时间轴，例如原始 15 fps 录屏第 9 帧对应 sourceIn 18。`check` 的 details 显示换算后的入点 sourceIn、保留点击的定稿帧 clickFrames、镜头外点击数 trimmedClicks。若目标点击被截掉，先检查采集时间和源入点。清单记录以真实操作为准，需继续核对结果画面。音频沿用干净口播。
- 现有录屏随时可以手填 focus。可选[窗口录制、标点和教程自动对时](options.md#教程与录屏)。系统不自动找按钮、登录或操作用户电脑。

## 离线验收

在本机 Skill 根目录用以下命令，合成验收数据写入独立临时目录。先按[渲染说明](render.md)安装绘图库。

```sh
node tests/extensions.cjs
```

新增组件要测可见画面和异常输入，分别检查单帧预览、连续导出、叠放顺序、音轨以及旧分镜兼容性。

## 2.3 素材库验收

沿用以上依赖，运行 `node tests/judgment.cjs` 检查按内容判断和缺证据场景，`node tests/broll.cjs` 检查登记、自动匹配、拒绝条件、取景和静音插入。实片选配见[素材库规则](broll.md)。

连续动效回归用 `node tests/story.cjs`。扩展入口和异常边界分别用 `node tests/options.cjs`、`node tests/guards.cjs`。离线测试使用本目录安装的依赖。

2.6 段落建议入口是 `scripts/studio/staging.cjs`。案例边界在 `references/cases.json`，修改文字不会自动增加匹配规则。测试用 `node tests/staging.cjs`，新模式同时补变体、易混负例和保留人工镜头的用例。
