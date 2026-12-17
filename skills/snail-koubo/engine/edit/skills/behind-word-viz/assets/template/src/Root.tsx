// snail-koubo · 2026-12-17 改编自 喂鱼（sakuraoxo）· weiyu-vibevideo-skills · CC BY-NC-SA 4.0
// https://github.com/sakuraoxo-clio/weiyu-vibevideo-skills
import React from "react";
import { Composition } from "remotion";
import { FPS } from "./kit";
import { C1 } from "./C1";
import { C1_DUR } from "./data";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="C1-Koubo" component={C1} durationInFrames={Math.max(1, Math.round(C1_DUR * FPS))} fps={FPS} width={1080} height={1920} defaultProps={{ overlayOnly: false }} />
  </>
);
