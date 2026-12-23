'use strict';

const {fit, ease} = require('../drawing.cjs');

function prepare(s, {need}) {
  need(typeof s.title === 'string' && s.title.trim() && Array.from(s.title).length <= 12 &&
    !/[\r\n]/.test(s.title), '请将人后标题缩短到 1–12 个字');
  need(s.y === undefined || Number.isInteger(s.y) && s.y >= 100 && s.y <= 1130, '人后标题中心位置越界');
  need(s.end - s.start >= 12, '人后字至少 12 帧');
  s.enterFrames ??= 10;
  s.exitFrames ??= 7;
  need([s.enterFrames, s.exitFrames].every(n => Number.isInteger(n) && n >= 1 && n <= 60),
    '人后字进出时长需为 1–60 帧');
  return {matte: true};
}

function behind(g, f, s, alpha, W, H, need) {
  const t=s.theme;
  g.save();g.textBaseline='middle';g.textAlign='center';
  const [size]=fit(g,t.headingFont??t.font,t.size,s.title,948);
  need(size>=56,'人后标题过长或字号太小');
  const top=head(alpha, W, H);
  const y=s.y??Math.min(950,top-size*.39);
  need(y>=size*.55+32&&y+size*.5<=top+size*.18,'人后字过度遮挡或超出画布，请换短词、缩小字号或调整 y');
  const p=ease((f-s.start+1)/Math.min(s.enterFrames,(s.end-s.start)/3))*ease((s.end-f)/s.exitFrames);
  g.globalAlpha=p;
  g.fillStyle='#0A0C13B8';g.fillRect(0,0,W,H);
  g.translate(540,Math.round(y));g.scale(.9+.1*p,.9+.1*p);
  g.shadowColor='#0007';g.shadowBlur=12;g.shadowOffsetY=5;
  g.fillStyle=t.heading;g.fillText(s.title,0,0);
  g.restore();
}
function head(mask, W, H){
  // 中央扫描带避开肩部和散点。缺少头顶空间时明确提示，不忽略失效的遮罩。
  let consecutive=0;
  for(let y=0;y<H-60;y+=2){
    let n=0;
    for(let x=190;x<890;x+=3)if(mask[y*W+x]>128)n++;
    consecutive=n>12?consecutive+1:0;
    if(consecutive>=4)return y-6;
  }
  throw Error('遮罩中没有找到人像');
}

function render({g, frame, shot, alpha, width, height, need, drawPerson}) {
  behind(g, frame, shot, alpha, width, height, need);
  drawPerson();
}

module.exports = {name: '人后大字', kind: 'shot', styleKeys: ['enterFrames','exitFrames','y'], prepare, render};
