'use strict';
const {box,label,ease}=require('./sequence.cjs');
function prepare(s,{need}){
  need(['实录','演示'].includes(s.role),'请标明素材是实录还是演示');
  need(typeof s.source==='string'&&s.source.trim(),'需要小窗素材路径');
  s.crop??=[0,0,1,1];
  const [x,y,w,h]=s.crop;
  need(s.crop.length===4&&s.crop.every(Number.isFinite)&&x>=0&&y>=0&&w>0&&h>0&&x+w<=1&&y+h<=1,'裁切需在原画内');
  need(s.side===undefined||['left','right'].includes(s.side),'小窗位置无效');
  return {video:true};
}
function render({g,frame,shot:s,image,theme}){
  const t=ease(Math.min(frame-s.start+1,s.end-frame)/Math.min(9,(s.end-s.start)/2));
  const [x,y,w,h]=s.crop,W=image.width*w,H=image.height*h,r=Math.min(480/W,392/H);
  g.translate(s.side==='left'?281:779,324+44*(1-t));g.globalAlpha=t;
  g.shadowColor='#0007';g.shadowBlur=24;box(g,-249,-204,498,464,28,'#faf8f1');g.shadowColor='transparent';
  g.drawImage(image,image.width*x,image.height*y,W,H,-W*r/2,-H*r/2,W*r,H*r);
  label(g,theme.font,34,s.role==='演示'?'示例画面':'操作实录',436,0,224,'#192736','center');
}
module.exports={name:'录屏小窗',kind:'layer',prepare,render};
