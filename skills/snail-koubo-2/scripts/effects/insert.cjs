'use strict';
const fs=require('node:fs');
const {loadImage}=require('@napi-rs/canvas');
function prepare(s,{need,local}){
  need(typeof s.source==='string'&&s.source.trim(),'缺少素材');
  s.fit??='contain';s.cropX??=.5;
  need(['contain','cover','split'].includes(s.fit)&&Number.isFinite(s.cropX)&&s.cropX>=0&&s.cropX<=1,'素材取景无效');
  const image=/\.(png|jpe?g)$/i.test(s.source);
  if(image){
    s.source=local(s.source);
    need(!s.sourceIn&&fs.statSync(s.source).isFile(),'单张图片无源入点');
    const buf=fs.readFileSync(s.source);
    need(buf.subarray(0,8).toString('hex')==='89504e470d0a1a0a'||buf[0]===255&&buf[1]===216,'图片文件无效');
    s.stillData=buf;
  }else delete s.stillData;
  return {video:!image,baseFrame:s.fit==='split'};
}
const cache=new WeakMap();
async function assetImage(s){
  if(!cache.has(s))cache.set(s,await loadImage(s.stillData));
  return cache.get(s);
}
function render({g,image,width:w,height:h,theme,shot:s,baseCanvas}){
  const split=s.fit==='split',height=split?992:h;
  const k=(s.fit==='contain'?Math.min:Math.max)(w/image.width,height/image.height);
  const W=image.width*k,H=image.height*k;
  g.fillStyle=theme.background;g.fillRect(0,0,w,h);
  g.drawImage(image,W>w?(w-W)*s.cropX:(w-W)/2,(height-H)/2,W,H);
  if(split){
    g.drawImage(baseCanvas,0,688,w,h-height,0,height,w,h-height);
    g.fillStyle=theme.accent;g.fillRect(0,height-3,w,6);
  }
  if(s.fit!=='contain'){
    const fade=g.createLinearGradient(0,1340,0,h);fade.addColorStop(0,'#0000');fade.addColorStop(1,'#000a');
    g.fillStyle=fade;g.fillRect(0,1340,w,h-1340);
  }
  const role=s.asset?.role??s.role;
  if(role==='生成'||role==='演示'){
    g.fillStyle='#101215dc';g.beginPath();g.roundRect(54,76,214,66,15);g.fill();
    g.fillStyle='white';g.font='36px "'+theme.font+'"';g.textAlign='center';g.textBaseline='middle';
    g.fillText(role==='生成'?'AI 生成':'示例画面',161,108);
  }
  return {captionY:split?1800:1555};
}
module.exports={name:'视频与图片',kind:'shot',prepare,assetImage,render};
