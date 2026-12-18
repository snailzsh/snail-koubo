'use strict';
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {GlobalFonts}=require('@napi-rs/canvas');
const {probe}=require('./frames.cjs');
const effects={
  folder:require('./effects/folder.cjs'),
  screen:require('./effects/screen.cjs'),
};
const presets={
  gold:{font:'Hiragino Sans GB',heading:'#FFCE59',accent:'#F4BD36',text:'#FFFFFF',background:'#19191C',secondary:'#65AFE3',success:'#66BEB1',subtitle:'#FFFFFF',size:224,subSize:72},
  blue:{font:'Hiragino Sans GB',heading:'#E8F6FF',accent:'#6FC7FF',text:'#FFFFFF',background:'#0B1B30',secondary:'#8CD5FF',success:'#68E1C7',subtitle:'#F5FAFF',size:218,subSize:72},
  classic:{font:'Songti SC',heading:'#FFFFFF',accent:'#FFEC8A',text:'#FFFFFF',background:'#181817',secondary:'#A8C8ED',success:'#99E2CD',subtitle:'#FFFFFF',size:225,subSize:72},
};
function need(ok,msg){if(!ok)throw Error(msg)}
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function hash(p){
  const h=crypto.createHash('sha256'),fd=fs.openSync(p,'r'),b=Buffer.alloc(1024*1024);
  try{let n;while((n=fs.readSync(fd,b,0,b.length,null)))h.update(b.subarray(0,n))}
  finally{fs.closeSync(fd)}
  return h.digest('hex');
}
const local=(dir,file)=>{
  need(typeof file==='string'&&file.trim()&&!/^[a-z]+:/i.test(file)&&!file.includes('\0'),'只允许本地文件');
  return path.resolve(dir,file);
};
const int=Number.isInteger;
function loadMaster(file){
  const m=read(file),video=local(path.dirname(file),m.video);
  need(m.schema===1&&m.fps===30&&int(m.frames)&&m.frames>0,'需要 1.0 的 30 fps 定稿交接');
  need(hash(video)===m.videoSha256,'定稿摘要不匹配，请重新交接');
  const p=probe(video);
  need(p.width===1080&&p.height===1920&&p.fps===30&&p.hasAudio&&
      (p.frames===null?Math.abs(p.duration*30-m.frames)<0.5:p.frames===m.frames),'定稿需 1080×1920、30fps、带原声且帧数一致');
  let prev=0;
  need(Array.isArray(m.subtitles)&&Array.isArray(m.words),'缺少剪后词表或字幕');
  const cues=m.subtitles.map(([s,e,text])=>{
    need(Number.isFinite(s)&&Number.isFinite(e)&&s>=prev&&s<e&&e<=m.frames/30+.034&&typeof text==='string'&&text.trim(),'字幕为空、越界或重叠');
    prev=e;
    return {start:Math.round(s*30),end:Math.min(m.frames,Math.round(e*30)),text};
  });
  prev=0;
  for(const [word,t] of m.words){
    need(typeof word==='string'&&Number.isFinite(t)&&t>=prev&&t<=m.frames/30,'词表时间无效');prev=t;
  }
  return {video,frames:m.frames,words:m.words,cues};
}
function resolver(words){
  let phrase='',starts=[];
  for(const [word,t] of words){
    const chunk=word.replace(/\s/g,'');
    phrase+=chunk;
    for(let i=0;i<chunk.length;i++)starts.push(Math.round(t*30));
  }
  return mark=>{
    if(int(mark))return mark;
    need(mark&&typeof mark.word==='string'&&mark.word.trim()&&int(mark.offset??0),'时间需为整数帧或词锚点');
    const key=mark.word.replace(/\s/g,''),hits=[];
    for(let n=phrase.indexOf(key);n!==-1;n=phrase.indexOf(key,n+1))hits.push(starts[n]);
    need(hits.length,'没有找到词语 '+key);
    need(hits.length===1||mark.occurrence!==undefined,'词语重复，请明确 occurrence：'+key);
    const k=mark.occurrence??1;
    need(int(k)&&k>0&&k<=hits.length,'词语序号不存在：'+key);
    return hits[k-1]+(mark.offset??0);
  };
}
function theme(base,opts,dir){
  need(opts===undefined||(opts&&typeof opts==='object'&&!Array.isArray(opts)),'theme 需要对象');
  const t={...base,...opts};
  for(const [key,v] of Object.entries(t)){
    need(Object.hasOwn(presets.gold,key)||['folderTitle','headingFont','subtitleFont'].includes(key),'未知主题字段 '+key);
    if(['font','headingFont','subtitleFont'].includes(key)){
      need(typeof v==='string'&&v.trim(),'请指定字体');
      if(/\.(?:otf|ttf|ttc|woff2?)$/i.test(v)){
        const font=local(dir,v),alias='font'+hash(font).slice(0,14);
        if(!GlobalFonts.has(alias))need(GlobalFonts.registerFromPath(font,alias),'无法注册字体 '+v);
        t[key]=alias;
      }else need(GlobalFonts.has(v),'字体不可用：'+v+'，请指定本地字体文件或已安装的字体名');
    }else if(key==='size'||key==='subSize'){
      need(int(v)&&v>=32&&v<=(key==='size'?420:112),'字号超出范围 '+key);
    }else need(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v),'颜色需要 #RRGGBB：'+key);
  }
  return t;
}
function plan(file){
  const data=read(file),dir=path.dirname(file);
  const master=loadMaster(local(dir,data.handoff)),at=resolver(master.words);
  const name=data.preset??'gold';
  need(Object.hasOwn(presets,name),'未找到主题 '+name);
  const style=theme(presets[name],data.theme,dir);
  const shots=data.shots;
  need(Array.isArray(shots),'缺少分镜 shots');
  need(data.captions===undefined||typeof data.captions==='boolean','captions 应为 true 或 false');
  need(data.highlights===undefined||Array.isArray(data.highlights)&&data.highlights.every(x=>typeof x==='string'&&x.trim()),'高亮词需要非空字符串列表');
  let prev=0,maskNeeded=false;
  for(const s of shots){
    need(s&&typeof s==='object','分镜需要对象');
    s.start=at(s.start);s.end=at(s.end);
    need(s.start>=prev&&s.end>s.start&&s.end<=master.frames,'分镜倒序、重叠或越界');
    prev=s.end;
    need(['host','behind','folder','screen'].includes(s.type),'不支持的镜头 '+s.type);
    s.theme=theme(style,s.theme,dir);
    if(s.type==='behind'){
      maskNeeded=true;
      need(typeof s.title==='string'&&s.title.trim()&&Array.from(s.title).length<=12&&!/[\r\n]/.test(s.title),'请将人后标题缩短到 1–12 个字');
      need(s.y===undefined||int(s.y)&&s.y>=100&&s.y<=1130,'人后标题中心位置越界');
      need(s.end-s.start>=12,'人后字至少 12 帧');
    }else if(s.type==='folder'){
      need(s.person===undefined||typeof s.person==='boolean','person 应为 true 或 false');
      if(s.person!==false)maskNeeded=true;
      if(Array.isArray(s.items))for(const i of s.items){need(i&&typeof i==='object','无效资料项');i.at=at(i.at)}
      s.collect=at(s.collect);s.read=at(s.read);
      effects.folder.validate(s);
    }else if(s.type==='screen'){
      s.source=local(dir,s.source);s.sourceIn??=0;
      if(Array.isArray(s.focus))for(const i of s.focus){need(i&&typeof i==='object','无效焦点');i.at=at(i.at)}
      effects.screen.validate(s);
      const v=probe(s.source);
      need(int(s.sourceIn)&&s.sourceIn>=0&&s.sourceIn+s.end-s.start<=Math.round(v.duration*30),'录屏时长不足或源入点无效');
      s.width=v.width;s.height=v.height;
    }
  }
  let matte;
  if(maskNeeded){
    need(data.matte,'人后字和人物让位需要同一条定稿生成的人像遮罩');
    matte=local(dir,data.matte);
    const v=probe(matte);
    need(v.fps===30&&v.width*16===v.height*9&&(v.frames===null?Math.abs(v.duration*30-master.frames)<1.1:v.frames===master.frames),'人像遮罩画幅、帧率或长度与交接不一致');
  }
  return {...master,shots,style,matte,highlights:data.highlights||[],captions:data.captions!==false};
}
module.exports={plan,loadMaster,presets,resolver,effects,need};
