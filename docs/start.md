[← 蜗牛口播](../README.md)　/　首次使用

# 从安装到第一版原声

已经装过 1.0 的项目可以继续用原来的剪辑流程。要用 2.6 的可调包装，请先检查两个目录和绘图库。想先看电脑能否跑通剪辑，用 [离线试剪](try.md) 即可，不用申请密钥。

## 安装到当前项目

用 Codex 打开存放视频的项目文件夹，发送下面这段话。私有仓库需要当前账号有读取权限。

```text
从 https://github.com/snailzsh/snail-koubo 安装 skills/snail-koubo 和
skills/snail-koubo-2 到当前项目的 .agents/skills/，保留两个完整目录。
如果已有同名版本，先检查差异，保留我加过的风格。
运行 1.0 的 doctor 和 styles。在 2.6 目录按锁文件安装绘图库并检查能否加载。
告诉我还缺什么。先不上传音频，不运行转录。
```

也可在 GitHub 点 **Code → Download ZIP**，解压后把 `skills/snail-koubo` 和 `skills/snail-koubo-2` 两个目录复制到视频项目的 `.agents/skills/` 下。在访达按 `⌘⇧.` 可显示隐藏文件夹。只想看模板时，保留解压后的原仓库即可。

正确的目录层级如下。不要把最外层仓库文件夹当成 Skill 安装。

```text
视频项目/
└── .agents/
    └── skills/
        ├── snail-koubo/
        │   ├── SKILL.md
        │   ├── agents/
        │   ├── engine/
        │   ├── scripts/
        │   └── styles/
        └── snail-koubo-2/
            ├── SKILL.md
            ├── package.json
            ├── package-lock.json
            ├── references/
            ├── scripts/
            ├── studio/
            ├── styles/
            ├── tests/
            └── 导演工作台.command
```

在该项目新开 Codex 对话，输入 `$snail-koubo-2`。如果没有出现，检查是否多套了一层文件夹。也可以在**视频项目根目录**运行下面的命令检查本地文件。

```bash
python3 -B .agents/skills/snail-koubo/scripts/koubo.py doctor
python3 -B .agents/skills/snail-koubo/scripts/koubo.py styles
```

看到「本地入口齐全」和 `behind-word` 就能继续。`doctor` 只检查基础入口与部分依赖，不验证账号额度或真人抠像。

## 安装 2.6 的绘图库

需要 Node.js 18+、npm 和能访问 npm 软件源的网络。在项目根目录执行下方命令。在新安装的 2.6 目录中使用 `npm ci`，已有自定义依赖时先保留原目录，避免重装覆盖。

```bash
cd .agents/skills/snail-koubo-2
npm ci --ignore-scripts --no-audit --no-fund
node -e "require('@napi-rs/canvas'); console.log('绘图库已就绪')"
```

如果用 ZIP 安装后启动脚本没有执行权限，在此目录运行 `chmod +x scripts/koubo2 导演工作台.command`。默认主题使用系统字体 Hiragino Sans GB 或 Songti SC，缺少时可在分镜中指定可用的中文字体文件。原版 1.0 审核与精剪不依赖这个绘图库。

## 打开 2.6 导演工作台

在安装绘图库的同一目录双击 `导演工作台.command`，或在终端执行下方命令。浏览器打开终端给出的地址，默认是 `http://127.0.0.1:17626`。工作目录只存本机项目，结束时在该终端按 Control + C。

```bash
scripts/koubo2 library
scripts/koubo2 studio "$HOME/Movies/蜗牛导演工作台/项目"
```

点「新建工程」，粘贴按句分行的稿子看建议。需要画面预览时，载入 1.0 的 `handoff.json` 和对应定稿。在镜头面板打开「段落导演」。[更多操作](../skills/snail-koubo-2/references/studio.md)。

剪映草稿是可选功能。使用前准备 Python 3.12 和 pyJianYingDraft 0.3.1。可以在 2.6 目录中用 `python3.12 -m pip install --target .deps/jy pyJianYingDraft==0.3.1` 单独安装。飞书文档读取另需本人配置的 lark-cli，也可直接粘贴意见表。窗口录制需浏览器支持屏幕共享和 MP4 录制。

## 运行环境

| 准备做什么 | 需要什么 |
| --- | --- |
| 本地审核与精剪 | macOS、Python 3.10+、NumPy、Node.js 18+、FFmpeg、FFprobe、Bash、zsh |
| 首次转录 | curl、火山引擎录音文件识别权限和 API Key |
| 2.6 可调包装 | Node.js、@napi-rs/canvas、FFmpeg、FFprobe。生成真人遮罩另需 Swift、macOS Vision 和 VP9 支持 |
| 1.0 原版人后大字与导出 | Swift、macOS Vision、本地 Chrome、npm、工程中的 Remotion 依赖 |
| 可选的语音复查 | faster-whisper 及已缓存的本地模型 |

FFmpeg 要支持 libx264、libmp3lame 和 libvpx-vp9。需要 HDR 转换时也会用到 Swift。原声精剪可以先做，包装依赖在创建工程后再准备。

<details>
<summary>如何配置转录密钥</summary>

使用火山引擎的录音文件识别服务，核对账号开通的是极速版还是标准版。两种模式都要求明确授权，上传的是本次原片提取的音频。脚本限制本地音频最大 100 MiB。上传前先核对时长、接口和费用，状态不明时先查旧任务。

在运行转录的环境中二选一。

- `VOLCENGINE_API_KEY` 直接存放密钥值。
- `VOLCENGINE_ENV_FILE` 指向仓库外的本机私有文件，文件里只需一行 `VOLCENGINE_API_KEY=你的密钥`。路径使用绝对路径，避免符号链接。

不要把密钥发进对话或提交到仓库。已设置第一个变量时，脚本会优先读取它。具体步骤见 [转录与审核指南](../skills/snail-koubo/engine/review/GUIDE.md)。

</details>

<details>
<summary>什么时候装 Remotion</summary>

只在准备包装时进入有 `package.json` 的新剪辑工程，先尝试从已有缓存安装。

```bash
npm install --offline --ignore-scripts --no-audit --no-fund
npm run check
```

若缓存缺包，核对联网范围后再去掉 `--offline`。不要在仓库根目录运行上述命令。

</details>

## 剪第一条

**1. 提供素材。** 一条原片用一个文件夹。优先用单人、竖屏、已同步的单音轨视频。已有文稿、产品名或容易识别错的词也可以一起给 Codex。

```text
用 $snail-koubo 处理这条口播。先检查画幅、时长和音轨。
需要转录时，告诉我会上传什么、用哪个接口，等我确认。
已有本片审核记录就先核对复用。
```

**2. 审核文字。** 打开本机审核页，先回听重复开头、否定词、数字和专名。选错一段，划过它就能恢复。改一个同音字时，双击并选择「仅此处」。

| 操作 | 用途 |
| --- | --- |
| 单击一个字 | 从这里回听原片 |
| 划过文字 | 选中待删内容或恢复 |
| 双击错字 | 订正字幕，保留说话声音 |
| 空格 / ⌘Z | 播放或暂停 / 撤销 |

**停顿先留着。** 页面上的静音标记只用于定位。蜗牛口播会拦截带静音选区的审核导出，防止精剪时再剪一次。点「确认删留并导出 FCPXML」保存。即使全部保留，也要清空选区后按提示确认。

**3. 听剪点。** 回到原对话，发送下面的指令。建议听一遍句尾、转折和接缝，再对照嘴型。原声预览和无包装定稿都不把字幕烧进画面。

```text
已经导出审核记录。按自然语速剪气口，先给我原声预览。
列出需要特别回听的时间点，等我确认再定稿。
```

**4. 选择出口。** 要无包装口播时，确认预览后导出高清定稿。要加画面时，按[段落导演](../skills/snail-koubo-2/references/staging.md)选择关键帧，也可以单用[原版人后大字](../skills/snail-koubo/styles/behind-word/STYLE.md)。剪点定了以后，保留整个工程就能 [继续换风格](styles.md)。

## 常见卡点

| 现象 | 先检查 |
| --- | --- |
| 审核页打不开 | 在 `剪口播/3_审核/` 找到 `启动审核服务.command`，双击后保持终端窗口开启，访问其中显示的本机地址 |
| 有 SRT 却不能精剪 | 从审核页导出 FCPXML。`3_审核` 内应同时有 `*_cut.fcpxml`、`review_log.json`、`rough-cut-export.receipt.json` |
| 提示原片与记录不符 | 核对审核时的文件路径、大小和修改时间。保留原片及同目录的 `剪口播/`，不要用导出的初剪视频替换原片 |
| 想比较更紧的节奏 | 用同一套审核结果另建工程，要求紧凑版。不要改写已确认的工程 |
| 只有 `handoff.json`，没看到成片 | 这是风格制作的起点。还需要做关键帧、确认画面、渲染并检查导出 |

[回到首页](../README.md)　·　[离线试剪](try.md)　·　[新增风格](styles.md)
