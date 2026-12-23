'use strict';

function prepare(s, {need}) {
  s.scale ??= .4;
  s.x ??= 0;
  s.y ??= 1 - s.scale;
  need(Number.isFinite(s.scale) && s.scale > 0 && s.scale <= 1 &&
    [s.x, s.y].every(n => Number.isFinite(n) && n >= 0 && n + s.scale <= 1),
    '人像叠层位置或比例越界');
  return {matte: true};
}

function render({shot, drawPerson, width, height}) {
  drawPerson({x: shot.x * width, y: shot.y * height, scale: shot.scale});
}

module.exports = {name: '前景人像', kind: 'layer', styleKeys: ['x','y','scale'], prepare, render};
