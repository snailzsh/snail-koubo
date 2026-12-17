// snail-koubo · 2026-12-17 改编自 喂鱼（sakuraoxo）· weiyu-vibevideo-skills · CC BY-NC-SA 4.0
// https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills
import React from "react";
import { AbsoluteFill } from "remotion";
import { C1_DUR, C1_SUBS } from "./data";
import { BEHIND_C1, OPENING, TITLE_END } from "./behind";
import { Clip } from "./kit2";

export const C1: React.FC<{ overlayOnly?: boolean }> = ({ overlayOnly }) => {
  if (!C1_DUR) {
    return <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", background: "#161719", color: "#fff", fontSize: 38 }}>
      确认气口并生成字幕后，在此预览包装
    </AbsoluteFill>;
  }
  return (
    <Clip n="c1" subs={C1_SUBS} behind={BEHIND_C1} title={OPENING} titleEnd={TITLE_END} wins={[]} overlayOnly={overlayOnly}>
      {/* 真图和动效放在此处，按剪后字幕时码控制入场。 */}
      {null}
    </Clip>
  );
};
