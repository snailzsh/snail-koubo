# 跨句连续动效

先问自己，去掉动效后观众少看懂了什么？观点、表情、闲聊、反问可全段留人。教程核对实录，示意图不能证明软件确实完成了操作。

把相邻几句里的同一个对象串起来，写清初始状态、动词和最后留下的结果。用同一个 story 叠层跨过多句 host，保留原剪点。一次只强调一个变化。通常在动词前 0–4 帧开始，落点对准重读词，结果先试留半秒。根据原话和阅读时间复核，过短时先减动作。文字处理、人后大字、聚光、录屏引导、实拍沿用既有库。

在工作台「叠加动效 → 添加 → 连续动效」编辑顺序、内容、时点、位置。起止为绝对帧，左闭右开。分镜里可用词锚点，重复词需 occurrence。字体色彩走 theme，desk 是深蓝手记，可切换已有风格。layout 选 host 放在真人上方，board 用全屏。连续动效只叠原画层，自动选配跳过这段。画面切到实录就结束该层。剪点和字幕照旧。

```json
{"type":"story","layout":"host","start":0,"end":216,"items":[
  {"at":0,"op":"talk","text":"提问","to":"回答"},
  {"at":48,"op":"rounds","text":"轮","n":3},
  {"at":86,"op":"merge","text":"需求清单"},
  {"at":120,"op":"file","text":"项目档案"},
  {"at":166,"op":"use","to":"明天","text":"确认清单"}
]}
```

用 `scripts/koubo2 library` 查看动作。每步给 at、op、text，字数为 1–16 个字符，实际排版用短词。相邻动作至少隔 6 帧，这是动画下限，不代表能读完。

- `layout: "board"` 可另选 `presenter: "window"` 收为真人小窗，或 `"cutout"` 用与定稿匹配的 matte 抠像。至少 60 帧。末动作停稳后有空间才做回场动画，时间紧就段尾切回。已指定全屏无人或本人只出现在开头时省略 presenter。
- letter 是信纸示意，n 是 1–8 行的视觉密度，text 写口播的真实数量，title 可写本步的时机。连续两个同长的 letter 后接较短的 letter，可以先划掉冗余，等说到结果再收短。file 后可逐项放 entry，最多同时展示最近四条，save 时一并收回。
- 对话 talk 的 to 为回答者，rounds 的 n 为 1–5 轮，merge 可把刚才的记录合成纸张。
- file 给文件夹命名，此后 read、warn、prompt、save、use 沿用它。先 type 打字，再用 strike 划掉同一段文字。type 可带 title。用 save 改规则，use 填明目标 to，结果显示「示意」。
- split 的 parts 是 2–4 个短语。cause 的 to 是结果，compare 的 to 是另一项。highlight 强调短语，count 的 n 为正整数，text 是单位。check 确认结果。
- 需要讲解中的小窗时，在 story 后加入独立层 `{"type":"clip-window","start":30,"end":90,"source":"示例.mp4","sourceIn":0,"role":"演示"}`。role 为实录或演示，先核实来源。默认靠右，side 可改 left。crop 为原画的归一化左、上、宽、高。给小窗单独留位，素材音轨不进成片。主操作优先用 screen。
- 通过 direct 加跨镜动作时，addLayers 的 story 填 through 指定末镜号，省略 start/end 即覆盖所选连续镜头，其他叠层仍限单镜。与已有层冲突先调整原层。

`scripts/koubo2 check 分镜.json` 显示动作的实际帧、预计落点和停留提醒。`scripts/koubo2 proof 分镜.json 0 216 三帧.png` 用真实渲染器取 12%、47%、88% 帧。再看片段，检查指针先接触后变化、文字完整、遮挡和结果。工作台的「安全区」是竖屏通用参考，不随视频导出，也不代表各平台精确边界。对照时点「看原片」和「看效果」保持同帧。使用数字键切换配对版本。三帧核对不替代全片逐帧验收。
