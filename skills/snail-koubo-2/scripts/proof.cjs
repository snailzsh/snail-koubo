'use strict';
const {createCanvas}=require('@napi-rs/canvas');
const {pictures}=require('./render.cjs');
const {need}=require('./common.cjs');

// 每格取实际渲染帧。时间基准和原画、叠层、字幕都与导出相同。
async function proof(job,a,b){
  need(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b<=job.frames&&b-a>=3,'三帧核对至少需要三帧');
  const sheet=createCanvas(1080,704),g=sheet.getContext('2d');
  g.fillStyle='#14161b';g.fillRect(0,0,1080,704);
  const marks=[.12,.47,.88].map(x=>a+Math.floor((b-a)*x));
  for(const [i,f] of marks.entries()){
    for await(const c of pictures(job,f,f+1))g.drawImage(c,i*360,0,360,640);
    g.font='26px "'+job.style.font+'"';g.textAlign='center';g.fillStyle='#a8f3bd';
    g.fillText(['起','中','落'][i]+'  ·  '+f+' 帧',180+i*360,682);
  }
  return sheet.toBuffer('image/png');
}
module.exports={proof};
