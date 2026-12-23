'use strict';
const categories=['真人','实拍','录屏','图片','动效','AI 视频'];
const rollButton=(key,label,cls='tiny')=>button('roll',label,cls,key);
const rollButtons=()=>'<div class="two">'+rollButton('pool','浏览素材库','')+rollButton('match','自动选配','primary')+'</div>';
function rollFields(s){
  const tag=s.asset;
  return `<div class="rollInfo">${rollButtons()}
    ${sel('want','本镜需求',['自动','保留','真实结果',...categories],s.want||'自动')}
    ${s.type==='insert'?sel('fitMode','画面布局',[['contain','完整画面'],['cover','铺满竖屏'],['split','上方实拍 · 下方真人']],s.fit||'contain'):''}
    ${tag?`<div><span class="tag">${esc(tag.role)}</span> ${esc(tag.name)}<p class="caption">${esc(tag.credit)}</p></div>`:''}
    ${!s.source&&!s.capture&&s.want==='真实结果'?'<span class="warn">待补实录 · 保留当前镜头</span>':''}</div>`;
}
let poolData;
function showPool(){
  pop('B-roll 素材库',`<div class="row"><small>仅本机 · ${poolData.assets.length} 段</small><div class="stretch"></div>
    ${rollButton('new','＋ 登记素材','')}${rollButton('match','自动选配','primary')}</div>
    <div class="two">${txt('filterText','按名称、标签或出处查找')}${sel('filterKind','素材类别',['全部',...poolData.kinds],'全部')}</div>
    <p class="caption">当前镜头 ${esc(shot().id)} · ${sec(shot().end-shot().start)}　${esc(shot().line)}</p>
    <div id="bankCards"></div>`);
  $('#filterText').oninput=$('#filterKind').onchange=filterCards;filterCards();
}
function filterCards(){
  const query=value('filterText').toLowerCase(),kind=value('filterKind');
  const s=shot();
  $('#bankCards').innerHTML=poolData.assets.map((a,i)=>{
    if(kind!=='全部'&&kind!==a.kind||![a.name,a.credit,...a.tags].join(' ').toLowerCase().includes(query))return '';
    const why=a.issue||(s.want==='保留'?'本镜已保留':s.want==='真实结果'&&a.role!=='实录'?'需实录':a.end!==null&&a.end-a.start<s.end-s.start?'时长不足':'');
    return `<article class="rollCard">
      ${a.url?a.end===null?`<img src="${a.url}" alt="">`:`<video preload="metadata" controls muted playsinline src="${a.url}#t=${a.start/30},${a.end/30}"></video>`:''}
      <div><div class="row"><small class="mint">${esc(a.kind)} · ${esc(a.role)}</small><div class="stretch"></div><small>${a.end===null?'静图':sec(a.end-a.start)}</small></div>
      <strong>${esc(a.name)}</strong><p class="caption">${esc(a.tags.join(' / '))}</p><small>${esc(a.credit)}</small>
      <div class="row">${rollButton('edit'+i,'核对')}${why?'<small class="warn">'+esc(why)+'</small>':rollButton('manual'+i,'用在本镜')}</div></div></article>`;
  }).join('')||'<div class="box">没有相关素材。可登记本地文件，填写镜头内容和出处。</div>';
}
function editAsset(a={}){
  pop('登记本机素材',fileInput('bankFile','本机视频或图片',a.file)+txt('bankName','素材名称',a.name)+
    '<div class="two">'+sel('bankKind','类别',poolData.kinds,a.kind||'实拍')+sel('bankRole','来源性质',poolData.roles,a.role||'情景')+'</div>'+
    txt('bankTags','内容标签 · 至少两个字，逗号分隔',a.tags?.join('，'))+txt('bankCredit','出处与使用范围',a.credit)+
    '<div class="two">'+txt('bankStart','入点 · 30 帧/秒',a.start??0,'type="number" min="0"')+
    txt('bankEnd','出点 · 留空到片尾',a.end??'','type="number" min="1"')+'</div><div class="two">'+
    sel('bankFit','非录屏布局',[['contain','完整画面'],['cover','铺满竖屏'],['split','上下分屏']],a.fit||'contain')+
    txt('bankX','水平取景 · 左 0 → 右 1',a.x??0.5,'type="number" min="0" max="1" step="0.01"')+'</div>'+
    '<label class="row"><input id="checkedRoll" type="checkbox" style="width:auto">已核过画面、隐私与使用范围，允许参加选配</label>'+
    '<p class="caption">实录仅用于能核实的真实现场或操作。登记同一文件的同一区间会更新库内信息，不改原文件和历史版本。空白工程之间共享本机素材库。</p>'+
    '<div class="two">'+rollButton('pool','返回','')+rollButton('register','登记片段','primary')+'</div>');
}
function showMatches(){
  const rows=poolData.rows,linked=p.plan.shots.filter(s=>s.asset).length;
  const offered=rows.filter(r=>r.pick).length,gaps=rows.filter(r=>r.gap).length;
  pop('自动选配',`<div class="row"><span class="tag">已用 ${linked}</span><span class="mint">推荐 ${offered}</span><span class="warn">待补 ${gaps}</span>
    <div class="stretch"></div>${rollButton('pool','素材库')}</div><p class="caption">按台词、画面意图、标签与片长匹配。已有素材和保留镜头不替换。应用后另存版本，沿用剪点、叠层和原声。</p>
    <div class="rollResults">${rows.map((r,i)=>{
      const s=p.plan.shots[i];
      if(!s.asset&&!r.gap&&!r.choices.length)return '';
      const options=r.choices.map(c=>[c.id,poolData.assets.find(a=>a.id===c.id).name+' · '+c.hits.join(' / ')]);
      return `<div class="box"><div class="row"><small>${esc(r.sid)}　${tc(s.start)}　${sec(s.end-s.start)}</small><div class="stretch"></div>${rollButton('jump'+i,'定位')}</div>
      <p>${esc(s.line)}</p><small>${esc(r.why)}</small>
      ${s.asset?'<span class="mint">'+esc(s.asset.role+' · '+s.asset.name)+'</span>':''}
      ${r.gap?'<small class="warn">'+esc(r.gap+' · '+(s.request||s.purpose))+'</small>':''}
      ${options.length?sel('pick'+i,'候选素材与命中词',[['','保留当前画面'],...options],r.pick||''):''}</div>`;
    }).join('')||'<p>尚无合适的片段。可在右侧选择本镜需求，补充画面意图或素材标签。</p>'}</div>
    <details><summary>保留画面的理由</summary>${rows.map((r,i)=>r.keep&&!p.plan.shots[i].asset?'<p class="caption">'+esc(r.sid+' · '+r.why)+'</p>':'').join('')}</details>
    ${rows.some(r=>r.choices.length)?rollButton('apply','应用选择并保存新版本','primary'):''}`);
}
async function rollAction(cmd){
  video.pause();
  const i=Number(cmd.replace(/^\D+/,''));
  if(cmd==='new'||cmd.startsWith('edit'))return editAsset(cmd==='new'?{}:poolData.assets[i]);
  if(cmd.startsWith('jump')){modal.close();return act('select',i)}
  if(cmd.startsWith('manual')){
    const a=poolData.assets[i];
    return pop('替换当前主画面','<p>'+esc(shot().line)+'</p><p class="mint">'+esc(a.name+' · '+a.role)+'</p><p class="caption">保留原声、剪点与叠层。请核对叠层位置。</p>'+rollButton('put'+i,'保存为新版本','primary'));
  }
  if(cmd==='apply'||cmd.startsWith('put')){
    const items=cmd==='apply'?poolData.rows.flatMap((r,k)=>$('#pick'+k)?.value?[{sid:r.sid,id:value('pick'+k)}]:[]):[{sid:shot().id,id:poolData.assets[i].id,manual:true}];
    if(!items.length)throw Error('未选择任何素材');
    const v=await api('place',{...identity(),items});
    enter(v,pos);msg('已保存新版本，请用「看此帧」或单镜预览检查新画面');return;
  }
  if(cmd==='register'){
    const entry={file:value('bankFile'),name:value('bankName'),kind:value('bankKind'),role:value('bankRole'),
      tags:value('bankTags').split(/[,，、]/),credit:value('bankCredit'),checked:$('#checkedRoll').checked,
      start:+value('bankStart'),end:value('bankEnd')?+value('bankEnd'):null,fit:value('bankFit'),x:+value('bankX')};
    poolData=await api('register',{...identity(),entry});return showPool();
  }
  if(dirty)throw Error('请先保存当前分镜，再使用素材库');
  poolData=await api(cmd,identity());
  if(cmd==='pool')showPool();else showMatches();
}
