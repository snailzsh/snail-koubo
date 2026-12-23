'use strict';
const {ease}=require('../drawing.cjs');

// 姿态只由绝对帧决定。左下角留出字幕带，动作结果出现前退出。
function returnSpan(s){
  const last=s.items.at(-1),hold=s.end-last.at-last.duration;
  // 留出落点，剩余时间过短时在段尾直接切回。
  return hold>=25?Math.min(32,hold-15):0;
}
function pose(s,f){
  const tail=returnSpan(s),span=Math.min(36,Math.floor((s.end-s.start)*.36));
  const k=Math.min((f-s.start)/span,tail?(s.end-1-f)/tail:1);
  const shrink=ease(k/.56),exit=ease((k-.64)/.36);
  return {shrink,exit,opacity:ease(k/.25),scale:1-.67*shrink};
}
function present({g,frame,shot,baseCanvas,drawPerson,width:w,height:h,theme}){
  const {shrink:q,exit,scale,opacity}=pose(shot,frame);
  if(exit===1)return;
  g.save();
  const x=22*q-410*exit,y=846*q;
  g.globalAlpha=1-exit;
  if(shot.presenter==='cutout'){
    if(opacity<1){g.globalAlpha=1-opacity;g.drawImage(baseCanvas,0,0);g.globalAlpha=1}
    drawPerson({x,y,scale,fade:q});
  }else{
    // 画幅从全屏收成小窗，只裁边，不拉伸脸部。
    const top=y+q*105,ww=w*scale,hh=h*scale-q*214;
    g.beginPath();g.roundRect(x,top,ww,hh,44*q);g.clip();
    g.drawImage(baseCanvas,x,y,ww,h*scale);
    if(q>0){g.strokeStyle=theme.accent;g.lineWidth=q*10;g.stroke()}
  }
  g.restore();
}
module.exports={pose,present,returnSpan};
