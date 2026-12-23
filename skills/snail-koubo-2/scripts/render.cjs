'use strict';
const {createCanvas,ImageData}=require('@napi-rs/canvas');
const {effects} = require('./library.cjs');
const {need} = require('./common.cjs');
const {rawFrames}=require('./frames.cjs');
const W=1080,H=1920;
const {fit} = require('./drawing.cjs');
const write=(canvas,b)=>canvas.getContext('2d').putImageData(new ImageData(
  new Uint8ClampedArray(b.buffer,b.byteOffset,b.length),canvas.width,canvas.height),0,0);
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
    g.lineWidth=Math.max(6,size*.17);g.strokeStyle=t.outline??'#0a0a0e';
    g.save();g.shadowColor='#000b';g.shadowBlur=9;g.shadowOffsetY=4;
    g.strokeText(str,x,y);g.restore();
    g.fillStyle=t.subtitle;g.fillText(str,x,y);
    g.fillStyle=t.accent;
    for(const h of hot)for(let i=str.indexOf(h);i>=0;i=str.indexOf(h,i+h.length))
      g.fillText(h,x+g.measureText(str.slice(0,i)).width,y);
  }
  g.restore();
}
function drawPerson(g, person, rgba, alpha, {x=0, y=0, scale=1, fade:p=0} = {}) {
  need(alpha, '动效使用人像时需要声明 matte');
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
  g.drawImage(person, x, y, W * scale, H * scale);
}

async function next(stream) {
  const result = await stream.next();
  need(!result.done, '解码提前结束');
  return result.value;
}

async function close(stream) {
  if (stream) need((await stream.next()).done, '输入帧数异常');
}

// 每个使用视频的镜头拥有独立解码器。单帧预览从同一个源入点计算偏移。
async function videoFrame(inputs, shot, frame, last) {
  const end = Math.min(last, shot.end);
  if (!inputs.has(shot)) {
    const canvas = createCanvas(shot.width, shot.height);
    const stream = rawFrames(shot.source, {
      start: shot.sourceIn + frame - shot.start, count: end - frame
    });
    inputs.set(shot, {canvas, stream});
  }
  const {canvas, stream} = inputs.get(shot);
  write(canvas, await next(stream));
  if (frame + 1 === end) {
    await close(stream);
    inputs.delete(shot);
  }
  return canvas;
}

async function paint(context, shot, inputs, last) {
  const image = shot.video ? await videoFrame(inputs, shot, context.frame, last) :
    shot.type==='insert'&&shot.stillData ? await effects.insert.assetImage(shot) : undefined;
  const {g} = context;
  g.save();
  g.beginPath();
  try {
    return effects[shot.type].render({...context, shot, theme: shot.theme, image});
  } finally {
    g.restore();
  }
}

async function* pictures(job, first = 0, last = job.frames) {
  const count = last - first;
  need(Number.isInteger(first) && first >= 0 && last <= job.frames && count > 0, '预览帧超出时间线');
  const canvas = createCanvas(W, H);
  const g = canvas.getContext('2d');
  const person = job.matte ? createCanvas(W, H) : null;
  const baseCanvas = [...job.shots,...job.layers].some(s=>s.baseFrame) ? createCanvas(W,H) : null;
  const base = rawFrames(job.video, {start: first, count});
  const mask = job.matte ? rawFrames(job.matte, {start: first, count, alpha: true}) : null;
  const inputs = new Map();
  let idx = 0, sub = 0;
  try {
    for (let frame = first; frame < last; frame++) {
      while (job.shots[idx]?.end <= frame) idx++;
      while (job.cues[sub]?.end <= frame) sub++;
      const main = job.shots[idx]?.start <= frame ? job.shots[idx] : null;
      const theme = main?.theme ?? job.style;
      const [rgba, alpha] = await Promise.all([next(base), mask && next(mask)]);
      const grade = main?.grade ?? job.grade;
      if (grade && Object.values(grade).some(Boolean)) tone(rgba, grade);
      if (baseCanvas) write(baseCanvas,rgba);
      write(canvas, rgba);
      const context = {
        g, frame, baseCanvas, width: W, height: H, alpha, need,
        drawPerson: options => drawPerson(g, person, rgba, alpha, options)
      };
      const layout = main ? await paint(context, main, inputs, last) : null;
      for (const layer of job.layers ?? []) {
        if (layer.start <= frame && frame < layer.end) await paint({...context, layout}, layer, inputs, last);
      }
      if (job.captions && job.cues[sub]?.start <= frame) {
        const y = theme.captionY ?? layout?.captionY ?? 1555;
        captions(g, job.cues[sub], theme, y, job.highlights);
      }
      yield canvas;
    }
    await Promise.all([close(base), close(mask)]);
  } finally {
    const streams = [base, mask, ...Array.from(inputs.values(), input => input.stream)];
    await Promise.all(streams.filter(Boolean).map(stream => stream.return()));
  }
}

// 仅在原片上做轻调色。抠像和真人小窗共享结果，图解、录屏和字幕不受影响。
function tone(rgba,{light=0,warmth=0,contrast=0,saturation=0}) {
  const pixels = new Uint8ClampedArray(rgba.buffer,rgba.byteOffset,rgba.length);
  const c=1+contrast/100, s=1+saturation/100, offset=128*(1-c)+light;
  for(let i=0;i<pixels.length;i+=4) {
    const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
    const y=(.21*r+.72*g+.07*b)*(1-s);
    pixels[i]=(y+s*r)*c+offset+warmth;
    pixels[i+1]=(y+s*g)*c+offset;
    pixels[i+2]=(y+s*b)*c+offset-warmth;
  }
}
module.exports = {pictures,tone};
