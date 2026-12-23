'use strict';

// All cue points refer to the edited 30 fps timeline. End is exclusive.
function validate(shot) {
  const label = (s,n) => typeof s === 'string' && s.trim() && !/[\n\r\t]/.test(s) && [...s].length <= n;
  const frame = f => Number.isSafeInteger(f) && f >= 0;
  if (shot?.type !== 'folder') throw Error('需要 folder 镜头');
  const {start,end,title,items,collect,read,reader='AI'} = shot;
  if (![start,end,collect,read].every(frame)) throw Error('文件夹时间应为非负整数帧');
  if (!label(title,12) || !label(reader,6)) throw Error('文件夹标题与读取者应为单行短语，分别限 1–12 字和 1–6 字');
  if (!Array.isArray(items) || items.length < 1 || items.length > 5) throw Error('文件夹应有 1–5 项');
  let next = start+8;
  for (const item of items) {
    if (!label(item?.text,12)) throw Error('每张资料卡需 1–12 字，不能换行');
    if (!frame(item.at) || item.at < next) throw Error('资料出场时间无效，首项至少留 8 帧，相邻项至少间隔 12 帧');
    next = item.at+12;
  }
  if (collect < next || read-collect < 12+2*(items.length-1) || end-read < 24)
    throw Error('文件夹时序越界或过短。末项停留至少 12 帧，收回至少 12 帧且每多一项加 2 帧，读取至少 24 帧');
}

const clamp = p => Math.max(0,Math.min(1,p));
const mix = (a,b,p) => a+(b-a)*p;
const smooth = p => p*p*(3-2*p);
const rise = p => 1-(1-p)**3;
const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const blend = (a,b,t) => {
  const c=rgb(b);
  return '#'+rgb(a).map((v,i)=>Math.round(mix(v,c[i],t)).toString(16).padStart(2,'0')).join('');
};
function ink(color) {
  const [r,g,b]=rgb(color).map(x=>(x/255)**2.2);
  return .2126*r+.7152*g+.0722*b > .2 ? '#161619' : '#ffffff';
}

// Interpolate the layout as each row is added. The stack stops above the host.
// [first row Y, row pitch, row height, folder Y, folder scale, folder X]
const poses=[
  [520,202,164,785,1.11,540], [520,202,164,884,1.02,588],
  [455,202,164,983,.96,609], [400,202,164,1110,.88,630],
  [354,157,136,1110,.84,620], [329,127,108,1112,.82,600],
];

function draw(g,f,shot,theme) {
  const {start,end,title,items,collect,read,reader='AI'}=shot;
  if (f<start || f>=end) return;
  const {font,text,background,accent,secondary,success}=theme;
  const n=items.length, colors=[secondary,accent,success,secondary,accent];
  const card=blend(background,text,.14), faint=blend(background,text,.63), darkInk=ink(accent);
  const ease=(a,b,fn=smooth)=>fn(clamp((f-a)/(b-a)));
  function layer(x,y,z,angle,alpha,fn) {
    if (z<=0 || alpha<=0) return;
    g.save(); g.translate(x,y); g.rotate(angle); g.scale(z,z);
    g.globalAlpha*=clamp(alpha); fn(); g.restore();
  }
  function paint(fill,stroke,lw=3) {
    if (fill) {g.fillStyle=fill;g.fill()}
    if (stroke) {g.strokeStyle=stroke;g.lineWidth=lw;g.stroke()}
  }
  function box(x,y,w,h,r,...p) {g.beginPath();g.roundRect(x,y,w,h,r);paint(...p)}
  function dot(x,y,r,...p) {g.beginPath();g.arc(x,y,r,0,Math.PI*2);paint(...p)}
  function line(x,y,X,Y,c,lw=4) {g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);paint(null,c,lw)}
  function label(s,x,y,size,c,max,align='center') {
    g.font=size+'px "'+font+'"';
    const w=g.measureText(s).width;
    if (w>max) g.font=Math.floor(size*max/w)+'px "'+font+'"';
    g.fillStyle=c;g.textAlign=align;g.fillText(s,x,y,max);
  }
  function shadow(fn) {
    g.save();g.shadowColor='#00000055';g.shadowBlur=29;g.shadowOffsetY=15;fn();g.restore();
  }
  function tick(c) {
    dot(0,0,31,null,c,7);g.beginPath();g.moveTo(-15,0);g.lineTo(-4,12);g.lineTo(17,-10);paint(null,c,7);
  }
  function glyph(i,c) {
    const name=items[i].text;
    if (/个人|简介|自己|我是谁|人物|身份|团队/.test(name)) {
      dot(0,-17,15,null,c,7);g.beginPath();g.moveTo(-30,27);g.quadraticCurveTo(0,-17,30,27);g.closePath();paint(null,c,7);
    } else if (/任务|清单|待办|事项|手头|计划/.test(name)) {
      for(let j=-1;j<=1;j++) {dot(-25,j*22,5,c);line(-9,j*22,j===1?20:30,j*22,c,7)}
    } else if (/已定|已做|决定|确认|完成|决策/.test(name)) tick(c);
    else label('0'+(i+1),0,-1,47,c,76);
  }
  function sheet(c) {
    g.beginPath();g.moveTo(-22,-28);g.lineTo(6,-28);g.lineTo(22,-12);g.lineTo(22,28);
    g.lineTo(-22,28);g.closePath();g.moveTo(6,-28);g.lineTo(6,-12);g.lineTo(22,-12);
    paint(null,c,4);line(-12,0,12,0,c);line(-12,12,8,12,c);
  }

  g.save();
  g.lineCap=g.lineJoin='round';g.textBaseline='middle';
  // Tone-on-tone document pattern, independent of the topic and the shot length.
  g.fillStyle=background;g.fillRect(0,0,1080,1920);
  const light=g.createRadialGradient(565,695,180,565,695,1120);
  light.addColorStop(0,blend(background,text,.033));light.addColorStop(1,blend(background,'#000000',.37));
  g.fillStyle=light;g.fillRect(0,0,1080,1920);
  const drift=((f-start)*.23)%320;
  for(let j=-1;j<10;j++) for(let i=-1;i<4;i++)
    layer(320*i+drift+155*(j%2),220*j+35,1.4,-.43,.04,()=>sheet(accent));

  // Stage indicator. Draw the labels twice with clipping to preserve contrast.
  const tab=280, slide=ease(collect-4,collect+6)+ease(read-4,read+6);
  const tabX=540+(slide-1)*tab;
  box(114,115,852,86,43,card);
  function steps(fg,bg) {
    ['展开资料','收入文件夹','读取资料'].forEach((s,i)=>{
      const x=540+(i-1)*tab;
      dot(x-96,158,20,fg);label(String(i+1),x-96,157,27,bg,30);
      label(s,x+26,157,34,fg,194);
    });
  }
  steps(faint,background);
  g.save();box(tabX-138,122,276,72,36,accent);g.clip();steps(darkInk,accent);g.restore();

  const first=items[0].at, intro=first-start;
  const pull=items.map(({at},i)=>ease(at,at+Math.min(18,(items[i+1]?.at??collect)-at),rise));
  const count=pull.reduce((s,p)=>s+p,0), k=Math.min(n-1,Math.floor(count));
  const pose=poses[k].map((x,i)=>mix(x,poses[k+1][i],count-k));
  const [top,pitch,height]=pose;
  const pack=ease(collect,read), elapsed=f-read, span=end-read;
  const open=ease(start+intro*.45,first)-ease(collect,read)+ease(read,read+.26*span)-ease(read+.74*span,end-1);
  const enter=ease(start,start+Math.min(20,intro*.5),rise);
  const angle=-.048*(1-pack)+.12*(1-enter);
  const x=mix(pose[5],540,pack)+140*(1-enter),y=mix(pose[3],1100,pack)+75*(1-enter);
  const zoom=mix(pose[4],.86,pack)*(.56+.44*enter);
  const folder=fn=>layer(x,y,zoom,angle,enter,fn);

  // Transfer one symbol per source card; ticks remain in place after delivery.
  if(f>=read) {
    const t=elapsed/(span-1), appear=rise(clamp(t/.18)), done=smooth(clamp((t-.74)/.1));
    for(let i=0;i<n;i++) {
      const offset=i-(n-1)/2, stagger=.20*i/Math.max(1,n-1);
      const px=540+offset*Math.min(225,740/n,560/Math.max(1,n-1)), tx=540+offset*45;
      const py=730,ty=538,c=colors[i];
      const up=rise(clamp((t-.10-stagger/2)/.17)), send=smooth(clamp((t-.30-stagger)/.25));
      layer(0,0,1,0,.72*appear,()=>{
        g.setLineDash([11,13]);g.lineDashOffset=(f*3)%24;
        g.beginPath();g.moveTo(px,1060);g.lineTo(px,py-30);g.quadraticCurveTo(px,py-84,tx,ty);paint(null,c,5);
      });
      layer(mix(px,tx,send*send),mix(mix(1030,py,up),ty,send),up*(1-.61*send),0,up*(1-send**5),()=>{
        shadow(()=>box(-62,-71,124,142,22,card,c,4));
        layer(0,-9,1,0,1,()=>glyph(i,c));box(-32,43,64,6,3,c);
      });
      const arrived=rise(clamp((send-.5)*2));
      layer(px,py,arrived,0,arrived,()=>{dot(0,0,44,blend(background,success,.16));tick(success)});
    }
    layer(540,445-70*(1-appear),appear,0,appear,()=>{
      const w=mix(Math.max(119,Math.min(260,[...reader].length*45)),212,done);
      const bg=blend(secondary,success,done);
      shadow(()=>box(-w,-96,w*2,192,56,bg));
      layer(0,0,1-.15*done,0,clamp(1-2*done),()=>label(reader,0,-4,98,ink(bg),2*w-55));
      layer(0,0,.88+.12*done,0,clamp(2*done-1),()=>{
        layer(-125,0,1,0,1,()=>tick(ink(bg)));label('已读完',48,-3,72,ink(bg),232);
      });
    });
  }

  // Back, contents and folding lip are separate planes, so cards disappear inside.
  folder(()=>{
    shadow(()=>{
      g.beginPath();g.roundRect(-337,-163,674,368,43);
      g.roundRect(-337,-213,278,150,44);paint(blend(accent,'#422000',.29));
    });
    for(let i=0;i<Math.min(3,n);i++) layer(0,-12-i*7-open*(24+i*8),1,(i-1)*(.04+.04*open),1,()=>{
      box(-298,-119,596,264,22,['#ccd9e3','#e2ebf1','#fffffd'][i]);
      box(-251,-88,216,16,8,'#9eb6c6');box(-251,-57,439,10,5,'#b5cad6');
    });
  });
  items.forEach((item,i)=>{
    const delay=(n-1-i)*Math.min(5,(read-collect-11)/Math.max(1,n-1));
    const drop=ease(collect+delay,read-1-(i*2));
    const p=pull[i]*(1-drop);
    const px=600+Math.min(0,i+1-count)*Math.min(32,110/n);
    const h=height/2,c=colors[i],highlight=f<(items[i+1]?.at??collect);
    layer(mix(x,px,p),mix(y+64,top+i*pitch,p),.59+.41*p,angle+.09*(1-p),p*5,()=>{
      shadow(()=>box(-334,-h,668,height,28,card,highlight?c:blend(card,text,.12),highlight?4:2));
      const size=Math.min(104,height-26);
      box(-250-size/2,-size/2,size,size,23,blend(card,c,.15));
      layer(-250,0,size/104,0,1,()=>glyph(i,c));
      g.font='47px "'+font+'"';
      if (g.measureText(item.text).width>377) {
        const chars=[...item.text],cut=Math.ceil(chars.length/2),size=Math.min(47,h-12);
        label(chars.slice(0,cut).join(''),-160,-.57*size,size,text,377,'left');
        label(chars.slice(cut).join(''),-160,.55*size,size,text,377,'left');
      } else label(item.text,-160,-2,60,text,377,'left');
      layer(262,0,.98,0,1,()=>sheet(highlight?c:faint));
    });
  });
  folder(()=>{
    g.translate(0,205);g.scale(1+open*.035,1-open*.20);g.translate(0,-205);
    const grad=g.createLinearGradient(0,-89,0,208);
    grad.addColorStop(0,blend(accent,'#ffffff',.32));grad.addColorStop(1,blend(accent,'#522400',.09));
    g.beginPath();g.moveTo(-337,167);g.lineTo(-365,-34);g.quadraticCurveTo(-371,-89,-320,-89);
    g.lineTo(320,-89);g.quadraticCurveTo(371,-89,365,-34);g.lineTo(337,167);
    g.quadraticCurveTo(332,208,287,208);g.lineTo(-287,208);g.quadraticCurveTo(-332,208,-337,167);
    g.closePath();paint(grad,blend(accent,'#ffffff',.54),3);
    label(title,0,63,84,theme.folderTitle??darkInk,578);box(-49,144,98,8,4,blend(darkInk,accent,.42));
  });
  if (intro>=30 && f<first) {
    const pointer=ease(start+intro*.17,start+intro*.46,rise)-ease(start+intro*.58,start+intro*.78);
    const click=ease(start+intro*.46,start+intro*.66,rise);
    layer(x+209+(1-pointer)*107,y+87+(1-pointer)*118,1,0,pointer,()=>{
      layer(0,0,1,0,1-click,()=>dot(0,0,90*click,null,'#ffffff',8));
      g.beginPath();g.moveTo(0,0);
      for(const [a,b] of [[11,96],[38,71],[58,109],[77,98],[56,62],[91,55]])g.lineTo(a,b);
      g.closePath();paint('#18191f','#ffffff',5);
    });
  }
  g.restore();
}

function prepare(s, {at, need}) {
  need(s.person === undefined || typeof s.person === 'boolean', 'person 应为 true 或 false');
  if (Array.isArray(s.items)) {
    for (const item of s.items) {
      need(item && typeof item === 'object', '无效资料项');
      item.at = at(item.at);
    }
  }
  s.collect = at(s.collect);
  s.read = at(s.read);
  validate(s);
  return {matte: s.person !== false};
}

function render({g, frame, shot, theme, drawPerson, width, height}) {
  const show = shot.person !== false;
  const enter = Math.min(16, shot.items[0].at - shot.start);
  const leave = Math.min(16, (shot.end - shot.read) / 2);
  const p = show ? smooth(clamp((frame - shot.start + 1) / enter)) *
    smooth(clamp((shot.end - frame) / leave)) : 1;
  g.save();
  g.globalAlpha = p;
  draw(g, frame, shot, theme);
  g.restore();
  if (show) {
    const scale = 1 - .515 * p;
    drawPerson({x: width / 2 - 344 * p - width * scale / 2, y: height * (1 - scale), scale, fade: p});
    return {captionY: 1555 + 144 * p};
  }
}

module.exports = {name: '文件夹展开', kind: 'shot', styleKeys: ['person'], prepare, render, validate, draw};
