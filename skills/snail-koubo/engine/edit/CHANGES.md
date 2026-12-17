# 蜗牛口播独立版的喂鱼模块

2026-12-17 · 基于 [喂鱼（sakuraoxo）· weiyu-vibevideo-skills](https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills/tree/f0d5a662013b1718683a57294740e4f80236863e) 的 `f0d5a662013b1718683a57294740e4f80236863e` 版本改编。

Copyright © 2026 喂鱼（sakuraoxo）。本目录保留上游的 [署名与第三方说明](NOTICE.md) 和 [CC BY-NC-SA 4.0 许可](LICENSE)。下列适配由蜗牛口播项目完成。

- 从 `remotion-cut` 和 `behind-word-viz` 选取精剪、试听、人像分割、字幕和竖屏包装所需的脚本与模板。未打包上游案例、字体或音效。
- 精剪通过 `scripts/koubo.py` 接收内置审核模块确认的原片词序、删留和纠错，沿用喂鱼的气口分析与响度处理。可选复听只加载本地模型。
- 试听版和定稿共用剪点与原声音轨。试听使用 720 × 1280 代理，定稿从母版生成 1080 × 1920、30 fps 的干净口播。交接时核对视频、字幕和时间轴。
- 将默认包装整理成 `C1-Koubo` 单条工程。新建工程不自动安装依赖。其他风格通过 `styles/<风格名>/STYLE.md` 接入，复用同一版口播和字幕。
