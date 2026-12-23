# 署名与发布前核对

本包保留各模块的原许可。尚未为整包指定统一的再许可条款。上传、再分发或商用前，逐项对照原许可和实际取得的补充授权，核实公开托管、允许他人下载修改与再分发、商用和署名要求。不要将私下通信或凭据放入公开仓库。

## 内置来源

- `skills/snail-koubo/engine/review` 选自 [AI剪口播增强版](https://github.com/aliladyman/ai-jian-koubo) 1.0.3。Copyright © 2026 栗氪聊AI（[原版](https://github.com/lcbuaaliu/ai-jian-koubo)）。修改部分 Copyright © 2026 逸光。详见 [AGPL-3.0 全文](skills/snail-koubo/engine/review/LICENSE) 和 [改动说明](skills/snail-koubo/engine/review/GUIDE.md)。保留版权、许可、修改日期和对应源码。若修改后对外提供网络交互服务，核对第 13 条的源码提供要求。
- `skills/snail-koubo/engine/edit` 和 `styles/behind-word` 改编自 [喂鱼（sakuraoxo）· weiyu-vibevideo-skills](https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills)。保留 [CC BY-NC-SA 4.0 全文](skills/snail-koubo/engine/edit/LICENSE)、[作者声明](skills/snail-koubo/engine/edit/NOTICE.md) 和 [改动说明](skills/snail-koubo/engine/edit/CHANGES.md)。原许可要求署名、非商业使用和相同方式共享，另有书面授权时按其实际范围核对。随成片、教程或衍生项目提供上述署名与仓库链接。
- 不因分目录就假定两套条款可同时适用于合并后的整包。公开前确认新增脚本及整个组合的分发条件。不要直接给整包套用 MIT 等宽松许可。
- 渲染工程依赖 [Remotion](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md) 等第三方软件，按各自条件使用。上游示例人物、视频、音乐、音效和字体文件均未打包。实际制作时单独核对素材权利。

`skills/snail-koubo-2` 包含段落判断、竖屏包装、导演工作台、离线测试与依赖锁文件。剪映草稿可选用单独安装的 [pyJianYingDraft](https://github.com/GuanYixuan/pyJianYingDraft)。绘图使用 [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas)，由使用者安装。仓库不分发其二进制文件、第三方动效库、字体、用户录屏或人物素材。经 1.0 审核和剪辑的内容继续按上面的模块说明核对署名和适用范围。

## 文件范围

仓库包含 Skill 源码、合成测试、使用指南、许可说明和忽略规则。

`docs/assets/` 包含项目横幅、本机审核页截图和内置 Remotion 组件渲染的三张样帧。截图使用模拟逐字稿和合成音。样帧中的超级赛亚人孙悟空为 AI 绘制的《龙珠》同人形象，仅用于演示排版与前景遮挡。项目的代码许可不包含对该角色的授权。审核页与包装模板的上游署名见上文。

安装目录以后如有新风格，发布前同步回仓库并重跑测试。不要提交本地配置、授权文件、缓存、测试目录、音视频、审核导出、个人词典或成片工程。
