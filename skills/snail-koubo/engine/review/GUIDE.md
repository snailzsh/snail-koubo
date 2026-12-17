# 从原片到审核记录

一条原片用一个文件夹。V 是本期指定视频的绝对路径，S 是蜗牛口播安装目录。已有审核结果先检查回执，原片与记录匹配就从接入精剪开始。新建审核时确认没有同名旧文件。不要覆盖旧审核、用别的片子的记录或把逐字稿发到其他服务。

```bash
K="$S/engine/review"
B="$S/scripts/koubo.py"
D="$(dirname "$V")/剪口播"
T="$D/1_转录/subtitles_words.json"
A="$D/2_分析"
```

## 转录

先查清来源、主音轨、时长与费用。首次转录将提取本片音频并发至火山引擎 openspeech.bytedance.com，可能扣费。仅在用户明确授权本次音频、所选接口和费用范围后执行。已有相符授权可复用。没有授权时仅做本地工作。通过环境变量 `VOLCENGINE_API_KEY` 或 `VOLCENGINE_ENV_FILE` 指向本机私有配置，避免凭据进入仓库、对话或日志。只在确认使用极速版时运行下行，使用已授权的标准版时将 `--flash` 换为 `--v3-standard`。网络异常先查原任务状态，不自动重提。

```bash
bash "$K/scripts/run_transcribe.sh" "$V" "$D" --flash --allow-upload
```

## 预选口误

已有本片转录可以从这里继续。核对逐字稿和音频，运行分句。

```bash
node "$K/scripts/gen_analysis.js" "$T" "$A"
```

通读 `analysis.txt`，对照 `sentence_map.json` 和原声。句序与词序都从 0 开始，词序包含静音占位。把明确的重说、废句和误读写入 `$A/speech_errors.json`。例如 `{"delete_sentences":[],"delete_idx":[1]}` 表示只提议删掉索引 1。不能确定就留给用户复听。每一处重说保留一次完整表达，保护否定、数字、条件、专名和有意义的顺序词。勿改原始逐字稿。

```bash
node "$K/scripts/auto_filler.js" "$A/sentence_map.json" "$T" "$A/speech_errors.json"
node "$K/scripts/merge_selections.js" "$A/sentence_map.json" "$A/speech_errors.json" "$A/auto_selected.json"
python3 -B "$B" filter "$D"
```

检查 `words_only.json`。结合原文撤回语义上不该删的候选，保持索引不变。静音已排除。给审核者列出有疑问的时间点和理由。

## 本机审核

```bash
node "$K/scripts/generate_review.js" "$T" "$A/words_only.json" "$D/1_转录/audio.mp3" "$D/3_审核"
bash "$K/scripts/serve_review.sh" "$D/3_审核" "$V" "$K/scripts/review_server.js"
```

服务在本机回环地址上运行。请用户听看红色预选、恢复误删，双击改错字。默认只修正本次出现或本片，跨片词典另需明确同意。点击“确认删留并导出 FCPXML”。如果全部保留，清空选区后按提示确认。不要选静音。网页里的字幕时间仅供核对删词，最终气口和字幕由精剪生成。

确认 `3_审核` 内同时有 `*_cut.fcpxml`、`review_log.json` 和 `rough-cut-export.receipt.json`。返回主流程执行 `prepare`。发现原片或审核内容变动时先重新核对，禁止伪造回执。

## 来源

Copyright © 2026 栗氪聊AI（[原版](https://github.com/lcbuaaliu/ai-jian-koubo)）。修改部分 Copyright © 2026 逸光（[增强版](https://github.com/aliladyman/ai-jian-koubo)）。本目录选自增强版 1.0.3，按 [AGPL-3.0](LICENSE) 提供源代码，无担保。蜗牛口播于 2026-12-17 调整了接口选择、口癖预选、词典位置及本地审核导出，移除了外部字体和其他成片导出路径。源文件在本目录 scripts 下。
