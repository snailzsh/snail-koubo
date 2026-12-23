'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {read,local,need,isObject}=require('../common.cjs');
const {loadMaster,resolver}=require('../plan.cjs');
const {effects,styles}=require('../library.cjs');
const {probe}=require('../frames.cjs');
const kinds=['纯口播','科普讲解','实操教程','工具测评','故事叙事'];
const id=i=>'S'+String(i+1).padStart(3,'0');
function advise(text,kind){
  const {want,why,visual}=require('./intent.cjs').decision({type:'host',line:text},kind);
  if(want==='录屏')return ['screen',why,'可看清目标和操作前后的录屏'];
  if(want==='真实结果')return ['insert',why,'实录或实测成品'];
  if(want==='实拍')return ['host',why,'情景实拍'];
  if(visual==='diagram'&&text.split(/[，、。！？；,!?]/).filter(x=>x.trim()).length>1)
    return ['diagram','跟随口播逐项解释关系',''];
  return ['host',({纯口播:'保留说话人的表情与判断',科普讲解:'先把概念说清',实操教程:'交代下一步要做什么',工具测评:'说明判断标准',故事叙事:'保留叙述和情绪转折'})[kind],''];
}
function suggest(text,kind,start,end,manual=''){
  const [type,purpose,request]=advise(text,kind);
  const parts=text.split(/[，、。！？；,!?]/).filter(x=>x.trim()).slice(0,Math.min(5,end-start));
  const row={start,end,line:text,...(manual?{manual:true}:{}),purpose:manual||purpose,type,request};
  if(type==='diagram'){
    row.title=(parts[0]||text).slice(0,12);
    row.items=(parts.length>1?parts.slice(1):[text]).map((x,i,a)=>({at:start+Math.floor((end-start)*i/a.length),text:x.slice(0,16)}));
  }
  return row;
}
function absolute(plan,dir){
  for(const v of [plan,...plan.shots,...plan.layers]){
    for(const key of ['handoff','matte','source','capture'])if(v[key])v[key]=local(dir,v[key]);
    for(const key of ['font','subtitleFont','headingFont'])if(/\.(otf|ttf|ttc|woff2?)$/i.test(v.theme?.[key]))
      v.theme[key]=local(dir,v.theme[key]);
  }
}
// 气口只是复听候选，保留上下文，不动精剪和声音。
function silences(file,frames){
  const result=execFileSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file','-i',file,'-vn','-af',
    'silencedetect=n=-36dB:d=0.22,ametadata=print:file=-','-f','null','-'],{encoding:'utf8',maxBuffer:8e6});
  const list=[];let start;
  for(const [,key,seconds] of result.matchAll(/lavfi\.silence_(start|end)=([\d.]+)/g)){
    const f=Math.round(Number(seconds)*30);
    if(key==='start')start=f;
    else if(start!==undefined){list.push({start,end:Math.min(frames,f)});start=undefined}
  }
  if(start!==undefined&&start<frames)list.push({start,end:frames});
  return list.filter(x=>x.start<x.end);
}
function waveform(file){
  const pcm=execFileSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file','-i',file,
    '-map','0:a:0','-ac','1','-ar','4000','-f','s16le','-'],{maxBuffer:128e6});
  const samples=new Int16Array(pcm.buffer,pcm.byteOffset,pcm.length/2);
  return Array.from({length:800},(_,i)=>{
    let peak=0;
    for(let j=Math.floor(i*samples.length/800);j<(i+1)*samples.length/800;j++)peak=Math.max(peak,Math.abs(samples[j]));
    return +Math.sqrt(peak/32768).toFixed(3);
  });
}
function create({file,preview,script,name,article,kind=kinds[0]}){
  need(kinds.includes(kind),'片型无效');
  let plan={preset:'gold',shots:[],layers:[]},video='',frames=0,cues=[],test=false,origin='',pauses=[];
  if(file){
    const full=local(process.cwd(),file);
    need(full.endsWith('.json'),'请选择交接或分镜 JSON');
    const raw=read(full);
    if(raw.handoff)plan={preset:'gold',layers:[],...raw};
    else plan.handoff=full;
    absolute(plan,path.dirname(full));
    const master=loadMaster(plan.handoff);
    ({video,frames,cues}=master);
    test=!!read(plan.handoff)._test_only;
    const at=resolver(master.words),shots=[];
    let cur=0;
    function add(start,end,item){
      if(start>=end)return;
      const line=cues.filter(c=>c.start<end&&c.end>start).map(c=>c.text).join(' ');
      const type=item?.type||'host';
      shots.push({type,line,...(item?{manual:true}:{}),purpose:type==='host'?'保留真人表达':effects[type]?.name,...item,
        ...(item&&typeof item.start==='object'?{startAnchor:item.start}:{}),
        ...(item&&typeof item.end==='object'?{endAnchor:item.end}:{}),start,end});
    }
    if(plan.shots.length){
      for(const item of plan.shots){
        const a=at(item.start),b=at(item.end);
        need(a>=cur&&b>a&&b<=frames,'镜头时间冲突');
        add(cur,a);add(a,b,item);cur=b;
      }
      add(cur,frames);
    }else{
      for(const [i,c] of cues.entries()){
        const end=i+1<cues.length?c.end:frames;
        if(end<=cur)continue;
        shots.push(suggest(c.text,kind,cur,end));cur=end;
      }
      add(cur,frames);
    }
    plan.shots=shots;
    for(const l of plan.layers){
      l.inFrame=at(l.start);l.outFrame=at(l.end);
    }
    if(preview){
      origin=local(process.cwd(),preview);
      const p=probe(origin);
      need(p.fps===30&&p.frames===frames&&p.hasAudio,'参考片需与时间轴等长、30fps 且带音轨');
    }
    pauses=silences(video,frames);
  }else{
    need(typeof script==='string'&&script.trim(),'请粘贴分行口播稿');
    for(const row of script.split(/\r?\n/).filter(x=>x.trim())){
      const [line,manual]=row.trim().split('\t');
      const end=frames+Math.max(36,Math.round(line.length*6.6));
      plan.shots.push(suggest(line,kind,frames,end,manual));frames=end;
    }
  }
  if(article){
    need(!file&&typeof article.quote==='string'&&article.quote.trim()&&Number.isSafeInteger(article.line)&&article.line>0,'文章摘录需保留原文和行号');
    plan.article=article;
  }
  const ids=new Set();
  plan.shots.forEach((s,i)=>{s.id??=id(i);need(!ids.has(s.id),'镜号重复');ids.add(s.id)});
  for(const l of plan.layers)l.owner??=plan.shots.find(s=>l.inFrame>=s.start&&l.outFrame<=s.end)?.id;
  const result={name:name?.trim()||path.basename(file||'新口播稿','.json'),kind,plan,frames,video,origin,cues,test,pauses,notes:[],takes:[]};
  validate(result);
  return result;
}
function validate(p){
  need(isObject(p)&&typeof p.name==='string'&&p.name.trim()&&kinds.includes(p.kind)&&Object.hasOwn(styles,p.plan.preset),'请检查片名、类型或风格');
  let end=0;
  const rows=p.plan.shots;
  need(rows.length&&new Set(rows.map(s=>s.id)).size===rows.length,'镜号重复或分镜为空');
  for(const s of rows){
    need(typeof s.id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s.id)&&s.start===end&&Number.isSafeInteger(s.end)&&
      s.end>end&&effects[s.type]?.kind==='shot'&&typeof s.line==='string','分镜需逐帧接续，镜号唯一，且包含口播');
    require('../common.cjs').evidence(s);
    if(s.want)need(require('./broll.cjs').wants.includes(s.want),'素材需求无效');
    end=s.end;
  }
  need(end===p.frames&&Array.isArray(p.plan.layers)&&p.plan.layers.every(l=>effects[l.type]?.kind==='layer'),'请核对总时长或动效类型');
  const stories=p.plan.layers.filter(l=>l.type==='story');
  if(stories.length){
    const at=resolver(p.plan.handoff?read(p.plan.handoff).words:[]);
    const spans=stories.map(l=>({...l,start:at(l.start),end:at(l.end)})).sort((a,b)=>a.start-b.start);
    for(const [i,l] of spans.entries()){
      need(l.start>=0&&l.end<=p.frames&&(!i||l.start>=spans[i-1].end),'连续动效越界或冲突');
      need(!rows.some(s=>s.start<l.end&&s.end>l.start&&s.type!=='host'),'请勿用其他主画面覆盖连续动效');
      effects.story.prepare(l,{need,at});
    }
  }
  for(const n of p.notes){
    const row=rows.find(s=>s.id===n.sid);
    need(row&&Number.isInteger(n.frame)&&n.frame>=row.start&&n.frame<row.end&&typeof n.text==='string'&&n.text.trim(),'批注镜号、内容或时间无效');
  }
}
function missing(p){
  const list=[],exists=f=>typeof f==='string'&&path.isAbsolute(f)&&fs.existsSync(f.replace('%06d.png','000000.png'));
  for(const s of p.plan.shots){
    if(['screen','insert'].includes(s.type)&&!exists(s.capture||s.source))list.push({sid:s.id,why:s.request||'缺本地视频素材'});
    if(s.asset&&exists(s.source)){
      if(require('./broll.cjs').stamp(s.source)!==s.asset.fingerprint)list.push({sid:s.id,why:'素材已变化'});
      else if(s.asset.end!==null&&(s.sourceIn<(s.asset.start??0)||s.sourceIn+s.end-s.start>s.asset.end))list.push({sid:s.id,why:'片段过短'});
    }
    if((s.type==='behind'||(s.type==='folder'&&s.person!==false))&&!exists(p.plan.matte))list.push({sid:s.id,why:'缺定稿对应的人像遮罩'});
    if(s.type==='folder'&&!(s.items?.length&&s.read!==undefined&&s.collect!==undefined))list.push({sid:s.id,why:'缺资料项或归档、读取时间'});
  }
  for(const l of p.plan.layers)if(l.type==='clip-window'&&!exists(l.source))list.push({sid:l.owner||'全片',why:'缺小窗素材'});
  if(p.plan.layers.some(l=>l.type==='person'||l.presenter==='cutout')&&!exists(p.plan.matte))list.push({sid:'全片',why:'人像层缺遮罩'});
  return list;
}
function compile(p,start=0,end=p.frames){
  validate(p);need(p.video&&p.plan.handoff,'拍前稿尚未绑定定稿');
  const plan=structuredClone(p.plan);
  const at=resolver(read(plan.handoff).words);
  plan.shots=plan.shots.filter(s=>s.end>start&&s.start<end);
  for(const s of plan.shots){
    if(s.startAnchor&&at(s.startAnchor)===s.start)s.start=s.startAnchor;
    if(s.endAnchor&&at(s.endAnchor)===s.end)s.end=s.endAnchor;
  }
  plan.layers=plan.layers.filter(l=>at(l.end)>start&&at(l.start)<end);
  return plan;
}
// 以原句累计字数映射定稿，禁止用拍前估时直接替换实际剪点。
function bind(old,file){
  need(!old.video,'仅拍前稿可接入新交接');
  const p=create({file,kind:old.kind,name:old.name});
  need(!read(file).handoff,'请使用 1.0 的交接文件');
  const clean=s=>s.replace(/[\p{P}\p{Z}\s]/gu,'').toLowerCase();
  const rows=old.plan.shots,cues=p.cues;
  const joined=a=>a.map(clean).join('');
  need(joined(rows.map(s=>s.line))===joined(cues.map(c=>c.text)),'实录与文稿文字有出入，请逐句核对后再绑定，或用定稿另建工程');
  let pos=0,chars=0,prev=0;
  const list=rows.map((s,i)=>{
    chars+=clean(s.line).length;
    let end=0;
    while(pos<cues.length){
      const c=cues[pos++];
      prev+=clean(c.text).length;
      if(prev>=chars){end=c.end;break}
    }
    need(prev===chars&&end>0,'分行与实录字幕边界不一致，请按字幕分行');
    return {...s,end:i===rows.length-1?p.frames:end};
  });
  function map(f){
    if(f===old.frames)return p.frames;
    const i=rows.findIndex(s=>f>=s.start&&f<s.end);
    need(i>=0,'拍前锚点越界');
    const a=i?list[i-1].end:0,b=list[i].end;
    return Math.min(b-1,a+Math.round((f-rows[i].start)*(b-a)/(rows[i].end-rows[i].start)));
  }
  const rescale=v=>{
    for(const key of ['start','end','collect','read','at','inFrame','outFrame'])if(Number.isInteger(v[key]))v[key]=map(v[key]);
    for(const item of [...v.items||[],...v.focus||[]])rescale(item);
  };
  p.plan={...structuredClone(old.plan),handoff:p.plan.handoff};
  [...p.plan.shots,...p.plan.layers].forEach(rescale);
  p.takes=old.takes;p.notes=old.notes.map(n=>({...n,frame:map(n.frame)}));
  validate(p);return p;
}
module.exports={waveform,create,bind,kinds,validate,missing,compile};
