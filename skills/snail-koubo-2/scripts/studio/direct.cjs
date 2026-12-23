'use strict';
const fs=require('node:fs'),path=require('node:path');
const {read,need,isObject}=require('../common.cjs');
const {resolver}=require('../plan.cjs');
const {validate,missing}=require('./board.cjs');
const {json}=require('./export.cjs');
const {effects}=require('../library.cjs');

// 只接收按镜号列明的变更，不采用外部指令覆盖整个工程。
function direct(dir,change){
  const folder=path.resolve(dir);
  const latest=fs.readdirSync(folder).filter(f=>/^v\d{6}\.json$/.test(f)).sort().at(-1);
  need(latest,'请选择工作台内的单个工程目录');
  const rev=Number(latest.slice(1,-5));
  const p=read(path.join(folder,latest));
  validate(p);
  const master=p.plan.handoff?read(p.plan.handoff):{};
  const at=resolver(master.words||[]);
  if(!change){
    return {version:rev,project:p.name,kind:p.kind,estimated:!p.video,frames:p.frames,
      staging:require('./staging.cjs').review(p),plan:p.plan,words:master.words,cues:p.cues,segments:master.segments,needs:missing(p),pauses:p.pauses,
      takes:p.takes,notes:p.notes.map(({snap,...note})=>note)};
  }
  const patch=read(change);
  need(patch.version===rev,'已有较新版本，请重新读取');
  need(Array.isArray(patch.changes)&&patch.changes.length,'缺少镜头变更');
  const seen=new Set();
  for(const item of patch.changes){
    const {id,set={},addLayers=[]}=item;
    const s=p.plan.shots.find(r=>r.id===id);
    need(s&&!seen.has(id),'镜号不存在或重复');
    seen.add(id);
    need(isObject(set)&&Object.keys(set).every(k=>[
      'type','title','purpose','request','role','want','fit','cropX','source','capture','focus','cursor','sourceIn','grade',
      'theme','items','collect','read','mode','person','reader','y','enterFrames','exitFrames'
    ].includes(k)),'只接受本镜画面参数，不修改台词、镜号、剪点或声音');
    need(Array.isArray(addLayers)&&addLayers.length+Object.keys(set).length,'本镜没有变更');
    if(set.type&&set.type!==s.type){
      for(const k of ['source','capture','focus','cursor','sourceIn','items','collect','read','mode','person','reader','y','enterFrames','exitFrames'])delete s[k];
    }
    if(set.source!==undefined||set.capture!==undefined||set.type&&set.type!==s.type){delete s.asset;delete s.role}
    if(set.source!==undefined)delete s.capture;
    if(set.capture!==undefined){delete s.source;delete s.focus}
    Object.assign(s,set);
    if(Object.keys(set).length)s.manual=true;
    for(const layer of addLayers){
      const last=layer.through?p.plan.shots.find(r=>r.id===layer.through):s;
      need(last&&last.start>=s.start&&(!layer.through||layer.type==='story'),'连续动效的结束镜号无效');
      const a=at(layer.start??s.start),b=at(layer.end??last.end);
      need(effects[layer.type]?.kind==='layer'&&a>=s.start&&b<=last.end&&a<b,'叠层超出本镜或类型错误');
      p.plan.layers.push({start:a,end:b,...layer,inFrame:a,outFrame:b,owner:id});
    }
  }
  validate(p);
  // 不做静默降级。待补素材的计划可以保留，渲染前由 check 和渲染器严格核验。
  const dest=path.join(folder,'v'+String(rev+1).padStart(6,'0')+'.json');
  json(dest,p);
  return {version:rev+1,updated:[...seen],missing:missing(p),file:dest};
}
module.exports={direct};
