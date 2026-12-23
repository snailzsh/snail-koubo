'use strict';
// 登记的是一个有出处、可独立使用的片段。同一视频允许登记多段。
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {read,need,isObject}=require('../common.cjs');
const {probe}=require('../frames.cjs');
const kinds=['真人','实拍','录屏','图片','动效','AI 视频'];
const roles=['情景','演示','实录','生成'];
const wants=['自动','保留','真实结果',...kinds];
const still=file=>/\.(jpe?g|png)$/i.test(file);
function stamp(file){
  const st=fs.statSync(file);
  need(st.isFile()&&st.size>0,'需要非空本地文件');
  return st.size+'@'+st.mtimeMs;
}
function inspect(a){
  need(isObject(a)&&kinds.includes(a.kind)&&roles.includes(a.role),'请填写素材类别和来源性质');
  need(typeof a.file==='string'&&path.isAbsolute(a.file)&&/\.(mp4|mov|m4v|png|jpe?g)$/i.test(a.file),'仅支持本机视频和 PNG、JPEG');
  const file=fs.realpathSync(a.file),photo=still(file);
  need(photo===(a.kind==='图片')&&(photo||/\.(mp4|mov|m4v)$/i.test(file)),'文件和类别不符');
  need(a.kind!=='AI 视频'||a.role==='生成','AI 视频须标为生成');
  need(a.role!=='实录'||['真人','录屏','实拍'].includes(a.kind),'演示、图片与生成素材不能登记成实录');
  need(['name','credit'].every(k=>typeof a[k]==='string'&&a[k].trim()),'请填写名称和出处');
  need(Array.isArray(a.tags)&&a.tags.length&&a.tags.every(t=>typeof t==='string'&&normalize(t).length>=2),'每个标签至少两个字');
  need(typeof a.checked==='boolean','请标记是否核过画面和使用范围');
  const fingerprint=stamp(file),start=a.start??0,fit=a.fit||'contain',x=a.x??.5;
  need(['contain','cover','split'].includes(fit)&&Number.isFinite(x)&&x>=0&&x<=1,'取景位置无效');
  let width,height,end=null;
  if(photo){
    const info=JSON.parse(execFileSync('ffprobe',['-v','error','-protocol_whitelist','file','-show_entries','stream=width,height,codec_name','-of','json',file]));
    const stream=info.streams[0];
    need(info.streams.length===1&&['png','mjpeg'].includes(stream?.codec_name)&&stream.width*stream.height<=4e7,'图片格式或尺寸有误');
    ({width,height}=stream);need(start===0&&a.end==null,'图片无需入出点');
  }else{
    const v=probe(file);({width,height}=v);
    const frames=Math.round(v.duration*30);
    end=a.end??frames;
    need(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<end&&end<=frames,'请核对素材入出点与时长');
  }
  const id=crypto.createHash('sha256').update(JSON.stringify([file,start,end])).digest('hex').slice(0,20);
  return {id,file,fingerprint,width,height,start,end,fit,x,kind:a.kind,role:a.role,checked:a.checked,
    name:a.name.trim(),credit:a.credit.trim(),tags:[...new Set(a.tags.map(t=>t.trim()))]};
}
const bank=root=>path.join(root,'.broll');
function library(root){
  const dir=bank(root);
  if(!fs.existsSync(dir))return [];
  const all=new Map();
  for(const f of fs.readdirSync(dir).filter(x=>/^\d{8}\.json$/.test(x)).sort())
    for(const a of read(path.join(dir,f)))all.set(a.id,a);
  return [...all.values()].map(a=>{
    try{if(stamp(a.file)!==a.fingerprint)return {...a,issue:'文件变化，需重新核对'}}
    catch{return {...a,issue:'文件离线'}}
    return a.checked?a:{...a,issue:'待核对'};
  });
}
function register(root,entries){
  need(Array.isArray(entries)&&entries.length>0&&entries.length<=200,'一次登记 1 至 200 段');
  const rows=entries.map(inspect),dir=bank(root);
  need(new Set(rows.map(a=>a.id)).size===rows.length,'一批中出现相同片段');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const n=fs.readdirSync(dir).filter(x=>/^\d{8}\.json$/.test(x)).length+1;
  fs.writeFileSync(path.join(dir,String(n).padStart(8,'0')+'.json'),JSON.stringify(rows,null,2),{flag:'wx',mode:0o600});
  return rows;
}
const normalize=s=>String(s||'').replace(/[\p{P}\s]/gu,'').toLowerCase();
const {decision}=require('./intent.cjs');
function reason(a,s,want){
  if(a.issue||!a.checked)return a.issue||'未核对';
  if(want==='真实结果'&&a.role!=='实录')return '需要实际结果';
  if(kinds.includes(want)&&a.kind!==want)return '类别不符';
  if(a.end!==null&&a.end-a.start<s.end-s.start)return '素材过短';
  return '';
}
function overlaps(a,b){return a.file===b.file&&(a.end===null||a.start<b.end&&b.start<a.end)}
function picks(p,assets){
  const used=p.plan.shots.filter(s=>s.source).map(s=>({file:s.source,start:s.sourceIn||0,end:(s.sourceIn||0)+s.end-s.start}));
  const rows=p.plan.shots.map(s=>{
    const story=p.plan.layers?.some(l=>l.type==='story'&&(l.inFrame??l.start)<s.end&&(l.outFrame??l.end)>s.start);
    if(story)return {sid:s.id,want:'保留',why:'本段已经有连续动效',story:true,keep:true,choices:[]};
    const {want,why}=decision(s,p.kind),row={sid:s.id,want,why,choices:[]};
    if(s.source||s.capture||want==='保留')return {...row,keep:true};
    const line=normalize(s.line),memo=normalize(s.request),aim=normalize(s.purpose);
    let short=false;
    for(const a of assets){
      const hits=a.tags.filter(t=>line.includes(normalize(t))||memo.includes(normalize(t))||aim.includes(normalize(t)));
      if(!hits.length)continue;
      const why=reason(a,s,want);
      if(why){if(why==='素材过短')short=true;continue}
      const score=hits.reduce((n,t)=>n+Math.min(8,t.length)*(memo.includes(normalize(t))?5:line.includes(normalize(t))?3:1),0);
      if(want==='自动'&&score<7)continue;
      row.choices.push({id:a.id,score,hits});
    }
    row.choices.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
    if(!row.choices.length&&(want!=='自动'||s.request))row.gap=short?'相关片段过短':'缺少匹配的'+(want==='自动'?'素材':want);
    return row;
  });
  const items=new Map(assets.map(a=>[a.id,a]));
  // 先照顾明确要求和高分命中。后面的镜头不能复用相同源区间。
  const weight=r=>(r.want==='自动'?0:10000)+(r.choices[0]?.score||0);
  for(const r of [...rows].sort((a,b)=>weight(b)-weight(a))){
    if(!r.choices.length)continue;
    const winner=r.choices.find(c=>!used.some(u=>overlaps(items.get(c.id),u)));
    if(winner){r.pick=winner.id;used.push(items.get(winner.id))}
    else r.gap='匹配片段已在别处使用';
  }
  return rows;
}
function apply(p,assets,items){
  need(Array.isArray(items)&&items.length&&new Set(items.map(i=>i.sid)).size===items.length,'请选取不重复的镜头');
  const next=structuredClone(p),options=picks(p,assets);
  for(const {sid,id,manual=false} of items){
    const s=next.plan.shots.find(s=>s.id===sid),a=assets.find(a=>a.id===id);
    need(a&&s&&s.want!=='保留','素材不存在或镜头已保留');
    need(!options.some(r=>r.sid===sid&&r.story),'请先调整本段连续动效');
    const {want}=decision(s,p.kind);
    const why=reason(a,s,manual&&want!=='真实结果'?'自动':want);
    need(!why,why);need(stamp(a.file)===a.fingerprint,'文件已变化');
    if(!manual){
      need(options.find(r=>r.sid===sid).choices.some(c=>c.id===id),'不在可选建议中');
      need(!next.plan.shots.some(o=>o.source&&overlaps(a,{file:o.source,start:o.sourceIn||0,end:(o.sourceIn||0)+o.end-o.start})),'片段重复');
    }
    for(const key of ['title','role','capture','focus','cursor','items','collect','read','mode','person','reader','y','enterFrames','exitFrames','fit','cropX'])delete s[key];
    s.type=a.kind==='录屏'?'screen':'insert';s.source=a.file;s.sourceIn=a.start;
    if(s.type==='insert'){s.fit=a.fit;s.cropX=a.x}
    if(s.type==='screen'){s.title=a.name;s.cursor='recorded'}
    s.asset={id,name:a.name,kind:a.kind,role:a.role,credit:a.credit,fingerprint:a.fingerprint,start:a.start,end:a.end};
  }
  return next;
}
module.exports={kinds,roles,wants,register,library,picks,apply,stamp};

// 命令行与工作台调用同一个选配器。写入只接受显式的新文件名。
module.exports.command=function(root,op,file,out){
  if(op==='add')return register(root,read(file));
  const all=library(root);
  if(op==='list')return all;
  need(op==='match'&&file,'用法：broll 工作区 list | add 片单.json | match 分镜.json [新分镜.json]');
  const board=require('./board.cjs');
  const p=board.create({file}),rows=picks(p,all);
  if(out){
    const items=rows.filter(r=>r.pick).map(r=>({sid:r.sid,id:r.pick}));
    need(items.length,'没有可自动应用的素材');
    const q=apply(p,all,items);
    board.validate(q);
    fs.writeFileSync(out,JSON.stringify(q.plan,null,2)+'\n',{flag:'wx'});
  }
  return rows;
};
