'use strict';

const {ease, fit} = require('../drawing.cjs');

function prepare(s, {need}) {
  need(typeof s.text === 'string' && s.text.trim() && Array.from(s.text).length <= 16 &&
    !/[\r\n]/.test(s.text), '提示卡需 1–16 个单行文字');
  s.x ??= .5;
  s.y ??= .1;
  need(Number.isFinite(s.x) && s.x >= .4 && s.x <= .6 &&
    Number.isFinite(s.y) && s.y >= .05 && s.y <= .95, '提示卡中心坐标越界');
}

function render({g, shot, frame, theme, width, height}) {
  const progress = ease(Math.min(frame - shot.start + 1, shot.end - frame) /
    Math.min(7, Math.ceil((shot.end - shot.start) / 2)));
  g.globalAlpha *= progress;
  g.translate(Math.round(shot.x * width), Math.round(shot.y * height + (1 - progress) * 16));
  const [, metrics] = fit(g, theme.headingFont ?? theme.font, 52, shot.text, width * .70);
  const half = Math.ceil(metrics.width / 2) + 48;
  g.beginPath();
  g.roundRect(-half, -56, 2 * half, 112, 24);
  g.fillStyle = theme.background;
  g.fill();
  g.strokeStyle = theme.accent;
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = theme.text;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(shot.text, 0, 0);
}

module.exports = {name: '短句提示卡', kind: 'layer', styleKeys: ['x','y'], prepare, render};
