'use strict';
const {createCanvas,ImageData}=require('@napi-rs/canvas');
const {effects,need}=require('./plan.cjs');
const {rawFrames}=require('./frames.cjs');
const W=1080,H=1920;
const ease=n=>{const t=Math.max(0,Math.min(n,1));return t*t*(3-2*t)};
const write=(canvas,b)=>canvas.getContext('2d').putImageData(new ImageData(
  new Uint8ClampedArray(b.buffer,b.byteOffset,b.length),canvas.width,canvas.height),0,0);
function fit(g,font,size,text,maxWidth){
  const set=s=>{g.font=s+'px "'+font+'"';return g.measureText(text)};
  const initial=set(size);
  const actual=Math.floor(Math.min(size,size*maxWidth/Math.max(1,initial.width)));
  return [actual,set(actual)];
}
function captions(g,cue,t,sy,hot){
  if(!cue)return;
  g.save();g.textBaseline='middle';g.textAlign='left';g.lineJoin='round';
  const chars=Array.from(cue.text.trim()), lines=[];
  // 先按真实字体换行，保持原句时间。避免单个标点另起一行。
  for(const c of chars){
    let row=lines.at(-1)||'';
    g.font=t.subSize+'px "'+(t.subtitleFont??t.font)+'"';
    if(!row||(g.measureText(row+c).width>950&&!/[，。！？」、？,.!]/.test(c)))lines.push(c);
    else lines[lines.length-1]+=c;
  }
  need(lines.length<=3,'字幕过长，请拆句或减小字号：'+cue.text);
  for(const [k,str] of lines.entries()){
    const [size,metrics]=fit(g,t.subtitleFont??t.font,t.subSize,str,964);
    const y=Math.round(sy+(k-(lines.length-1)/2)*(t.subSize+12));
    const x=(W-metrics.width)/2;
    g.lineWidth=Math.max(6,size*.17);g.strokeStyle='#0a0a0e';
    g.save();g.shadowColor='#000b';g.shadowBlur=9;g.shadowOffsetY=4;
    g.strokeText(str,x,y);g.restore();
    g.fillStyle=t.subtitle;g.fillText(str,x,y);
    g.fillStyle=t.accent;
    for(const h of hot)for(let i=str.indexOf(h);i>=0;i=str.indexOf(h,i+h.length))
      g.fillText(h,x+g.measureText(str.slice(0,i)).width,y);
  }
  g.restore();
}
function behind(g,f,s,alpha){
  const t=s.theme;
  g.save();g.textBaseline='middle';g.textAlign='center';
  const [size]=fit(g,t.headingFont??t.font,t.size,s.title,948);
  need(size>=56,'人后标题过长或字号太小');
  const top=head(alpha);
  const y=s.y??Math.min(950,top-size*.39);
  need(y>=size*.55+32&&y+size*.5<=top+size*.18,'人后字过度遮挡或超出画布，请换短词、缩小字号或调整 y');
  const p=ease((f-s.start+1)/Math.min(10,(s.end-s.start)/3))*ease((s.end-f)/7);
  g.globalAlpha=p;
  g.fillStyle='#0A0C13B8';g.fillRect(0,0,W,H);
  g.translate(540,Math.round(y));g.scale(.9+.1*p,.9+.1*p);
  g.shadowColor='#0007';g.shadowBlur=12;g.shadowOffsetY=5;
  g.fillStyle=t.heading;g.fillText(s.title,0,0);
  g.restore();
}
function head(mask){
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
function drawPerson(g,person,rgba,alpha,p){
  const img=new Uint8ClampedArray(rgba.buffer,rgba.byteOffset,rgba.length);
  for(let i=0;i<alpha.length;i++)img[4*i+3]=alpha[i];
  write(person,rgba);
  if(p>0){
    const a=person.getContext('2d');
    a.save();a.globalCompositeOperation='destination-in';
    const fade=a.createLinearGradient(W*.86,0,W,0);
    fade.addColorStop(0,'#ffffff');fade.addColorStop(1,'rgba(255,255,255,'+(1-p)+')');
    a.fillStyle=fade;a.fillRect(0,0,W,H);a.restore();
  }
  const z=1-.515*p;
  g.drawImage(person,540-344*p-W*z/2,H*(1-z),W*z,H*z);
}
async function* pictures(job,first=0,last=job.frames){
  const count=last-first;
  need(Number.isInteger(first)&&first>=0&&last<=job.frames&&count>0,'预览帧超出时间线');
  const canvas=createCanvas(W,H),g=canvas.getContext('2d'),person=createCanvas(W,H);
  const base=rawFrames(job.video,{start:first,count});
  const mask=job.matte?rawFrames(job.matte,{start:first,count,alpha:true}):null;
  let cut,screen=null,screenCanvas,idx=0,sub=0;
  async function next(stream){
    const r=await stream.next();need(!r.done,'解码提前结束');return r.value;
  }
  async function close(stream){if(stream)need((await stream.next()).done,'输入帧数异常')}
  try{
    for(let f=first;f<last;f++){
      while(job.shots[idx]?.end<=f)idx++;
      while(job.cues[sub]?.end<=f)sub++;
      const s=job.shots[idx]?.start<=f?job.shots[idx]:null;
      const t=s?.theme||job.style;
      const [rgba,alpha]=await Promise.all([next(base),mask&&next(mask)]);
      let sy=1555;
      write(canvas,rgba);
      if(s?.type==='behind'){
        behind(g,f,s,alpha);drawPerson(g,person,rgba,alpha,0);
      }else if(s?.type==='folder'){
        const show=s.person!==false;
        const enter=Math.min(16,s.items[0].at-s.start);
        const p=show?ease((f-s.start+1)/enter)*ease((s.end-f)/Math.min(16,(s.end-s.read)/2)):1;
        g.save();g.globalAlpha=p;effects.folder.draw(g,f,s,t);g.restore();
        if(show){drawPerson(g,person,rgba,alpha,p);sy+=144*p}
      }else if(s?.type==='screen'){
        if(cut!==s){
          cut=s;screenCanvas=createCanvas(s.width,s.height);
          screen=rawFrames(s.source,{start:s.sourceIn+f-s.start,count:Math.min(last,s.end)-f});
        }
        write(screenCanvas,await next(screen));
        effects.screen.draw(g,f,s,t,screenCanvas);sy=1630;
        if(f+1===Math.min(last,s.end)){await close(screen);screen=null}
      }
      if(job.captions&&job.cues[sub]?.start<=f)captions(g,job.cues[sub],t,sy,job.highlights);
      yield canvas;
    }
    await Promise.all([close(base),close(mask)]);
  }finally{
    await Promise.all([base,mask,screen].filter(Boolean).map(stream=>stream.return()));
  }
}
module.exports={pictures};
