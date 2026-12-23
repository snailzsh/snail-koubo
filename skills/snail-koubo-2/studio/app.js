'use strict';
const $=s=>document.querySelector(s),video=$('#player'),modal=$('#modal');
const icons={
  down:'m6 9 6 6 6-6',out:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
  history:'M3 12a9 9 0 1 1 3 6.7M3 5v7h7m2-5v5l3 2',
  note:'M21 14a4 4 0 0 1-4 4H9l-5 3V7a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4zM9 10.5h7M12.5 7v7',
  play:'M7 4v16l12-8z',pause:'M8 5v14m8-14v14',prev:'M5 5v14m14-14L9 12l10 7z',next:'M19 5v14M5 5l10 7-10 7z',
  fit:'M4 9V4h5m6 0h5v5M4 15v5h5m11-5v5h-5',audio:'M3 9h4l5-4v14l-5-4H3zM15 8q4 4 0 8m3-11q7 7 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',folder:'M2 6h7l3 3h10v11H2z',
  shot:'M3 8h18v12H3zM4 8 2 4l18-2 1 4M7 4l3 3m4-4 3 3',clip:'M4 4h16v16H4zM10 9l5 3-5 3z',close:'M5 5l14 14M5 19 19 5',
  arrow:'m10 6 6 6-6 6',plus:'M5 12h14M12 5v14',pic:'M3 4h18v16H3zM3 15l4-4 5 5 3-3 6 6M14 8h1',
};
function icon(k,n=16){return `<svg width="${n}" height="${n}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="${['play','prev','next'].includes(k)?'currentColor':'none'}"><path d="${icons[k]}"/></svg>`}
function esc(x=''){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const pad=n=>String(n).padStart(2,'0'),tc=f=>[pad(Math.floor(f/1800)),pad(Math.floor(f/30)%60),pad(f%30)].join(':');
const sec=f=>(f/30).toFixed(1)+' 秒';
const txt=(id,label,v='',other='')=>`<label>${label}<input id="${id}" value="${esc(v)}" ${other}></label>`;
const area=(id,label,v='',attr='')=>`<label>${label}<textarea id="${id}" ${attr}>${esc(v)}</textarea></label>`;
const sel=(id,label,choices,v)=>`<label>${label}<select id="${id}">${choices.map(x=>{const [k,n]=Array.isArray(x)?x:[x,x];return `<option value="${esc(k)}" ${v===k?'selected':''}>${esc(n)}</option>`}).join('')}</select></label>`;
const button=(action,title,cls='tiny',index='')=>`<button data-cmd="${action}" data-i="${index}" class="${cls}">${title}</button>`;
const fileInput=(id,label,v)=>`<div>${txt(id,label,v,'placeholder="粘贴绝对路径或点选本机文件"')}${button('choose','选取文件','tiny',id)}</div>`;
let boot,h,p,idx=0,tab=0,left=0,dirty=false,pos=0,range=null,mode='',timer,thumbs={},busy=false,activeToken=0;
const shot=()=>p.plan.shots[idx],fx=t=>boot.library.effects.find(e=>e.id===t)?.name||t;
let edition='2.2';
async function api(op,data={}){
  const r=await fetch('/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-Snail':edition},body:JSON.stringify(data)});
  const value=await r.json();if(!r.ok)throw Error(value.error);return value;
}
function msg(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,5200)}
function error(e){if(modal.open){$('#err').textContent=e.message;return}msg(e.message)}
window.addEventListener('unhandledrejection',e=>error(e.reason));
function pop(title,html){
  modal.innerHTML=`<div class="row"><h2>${title}</h2><div class="stretch"></div>${button('close',icon('close'),'icon')}</div><div class="section">${html}<p id="err" class="warn"></p></div>`;
  if(!modal.open)modal.showModal();
}
const identity=()=>({id:h.id,rev:h.rev});
modal.addEventListener('cancel',e=>{if(!p)e.preventDefault()});
function changes(){
  dirty=true;$('#saved').textContent='有未保存修改';$('#status').textContent=(p.video?'当前播放 · '+mode:'拍前稿')+'  /  待更新';
}
function topbar(){
  $('#projects').innerHTML=esc(p.name)+' '+icon('down');
  $('#versions').innerHTML=icon('history')+'V'+pad(h.rev);
  $('#saved').textContent=dirty?'有未保存修改':'已保存到本机';
  $('#meta').textContent=(p.video?'1080 × 1920   ·   30 fps':'拍前估时')+'   ·   '+sec(p.frames)+(p.test?'   ·   技术试用':'');
}
function byFrame(f){return Math.max(0,p.plan.shots.findIndex(s=>s.start<=f&&s.end>f))}
function tabs(){
  const n=p.notes.filter(a=>!a.done).length;
  $('#lefttabs').innerHTML=['分镜','素材清单','选片'].map((s,i)=>button('left',s,i===left?'active':'',i)).join('');
  $('#tabs').innerHTML=['导演','调色','复听','审片'+(n?' '+n:'')].map((s,i)=>button('tab',s,i===tab?'active':'',i)).join('');
}
function thumb(i){return `<img data-thumb="${i}" ${thumbs[i]?'src="'+thumbs[i]+'"':'hidden'} alt="">`}
function brief(s){return s.title||s.line||fx(s.type)}
function list(){
  tabs();
  const el=$('#list'),rows=p.plan.shots;
  if(left===1){
    el.innerHTML=`<div class="section"><div class="row"><h3>素材需求</h3><div class="stretch"></div>${button('sheet','导出清单')}</div><p class="caption">${h.missing.length?'上次保存时有 '+h.missing.length+' 处缺口':'上次保存未发现缺少的文件'} · 渲染时核对时长</p>${fileInput('matte','全片人像遮罩 · WebM / %06d.png',p.plan.matte)}
    ${edition!=='2.2'?rollButtons():''}
    ${rows.map((s,i)=>button('select',`<span><small>${esc(s.id)} · ${fx(s.type)}</small><br>${esc(s.request||s.purpose||s.line)}<br><small class="${h.missing.some(m=>m.sid===s.id)?'warn':'mint'}">${esc(h.missing.find(m=>m.sid===s.id)?.why||(s.source||s.capture||'').split('/').pop()||'使用现有画面')}</small></span>${icon('arrow')}`,'tile',i)).join('')}</div>`;
    return;
  }
  if(left===2){
    const entries=p.takes.filter(x=>x.sid===shot().id).sort((a,b)=>takeScore(b)-takeScore(a));
    el.innerHTML=`<div class="section"><h3>${esc(shot().id)} · 多遍择优</h3><p class="quote">${esc(shot().line)}</p><p class="caption">按稿件吻合度 55%、表达 25%、神态 20% 排序。确认的条目进入选片单，不改定稿。</p>
      ${button('addTake','＋ 登记一遍','')}${entries.map(t=>`<div class="box"><strong>${esc(t.name)} · ${takeScore(t)} 分</strong><p>${esc(t.spoken)}</p>${button('prefer',t.chosen?'已选用':'选用这遍',t.chosen?'tiny mint':'tiny',p.takes.indexOf(t))}</div>`).join('')}
      ${button('sheet','导出选片及素材单','')}</div>`;return;
  }
  el.innerHTML=`<div class="line">共 ${rows.length} 镜<div class="stretch"></div>${(edition!=='2.2'?button('roll','素材库','tiny','pool'):'')+button('assistant','AI 分镜','tiny')}</div>`+rows.map((s,i)=>
    `<button class="shot ${i===idx?'sel':''}" data-cmd="select" data-i="${i}"><span class="idx">${pad(i+1)}</span><div class="thumb">${thumb(i)}</div>
    <div class="cut"><strong>${esc(brief(s))}</strong><span class="time">${tc(s.start)} – ${tc(s.end)}</span><div class="row"><span class="tag ${s.type}">${fx(s.type)}</span>${h.missing.some(m=>m.sid===s.id)?'<small class="warn">缺素材</small>':''}</div></div></button>`).join('');
}
const pct=x=>100*x/p.frames+'%';
function timeline(){
  const bar=(s,html,cls='')=>`<div class="seg ${cls}" style="left:${pct(s.start)};width:${pct(s.end-s.start)}">${html}</div>`;
  $('#timeline').innerHTML=`<div class="ruler">${Array.from({length:11},(_,i)=>`<i style="left:${i*10}%">${tc(Math.round(p.frames*i/10)).slice(p.frames<300?3:0,p.frames<300?8:5)}</i>`).join('')}</div>
  <div class="strip" data-title="画面">${p.plan.shots.map((s,i)=>bar(s,thumb(i)+esc(brief(s)),s.type+(i===idx?' sel':''))).join('')}</div>
  <div class="strip sub" data-title="${p.video?'字幕':'文稿'}">${(p.video?p.cues:p.plan.shots).map(c=>bar(c,esc(c.text||c.line))).join('')}</div>
  <div class="strip voice" data-title="${p.video?'原声':'待拍'}"><canvas width="1600" height="44" id="wave"></canvas></div>
  ${p.notes.filter(n=>!n.done).map(n=>`<div class="pin" style="left:${pct(n.frame)}" title="${esc(n.text)}"></div>`).join('')}
  <div id="needle" style="left:${pct(pos)}"></div>`;
  if(h.wave){const g=$('#wave').getContext('2d');g.fillStyle='#82d9ae';h.wave.forEach((a,i)=>g.fillRect(i*2,22-21*a,1.4,Math.max(1,a*42)))}
}
function lines(s){return (s.items||[]).map(x=>x.text).join('\n')}
function right(){
  tabs();
  const s=shot(),a=$('#inspect'),plan=p.plan;
  a.scrollTop=0;
  if(tab===3){
    a.innerHTML=`<div class="section"><div class="row"><h2>审片意见</h2><div class="stretch"></div>${button('pull','飞书导入')}${button('notes','导出表格')}</div>
    ${area('note','定位到当前帧 · '+tc(pos),'','placeholder="这一帧要改什么？"')}<div class="row"><select id="scope"><option>本镜</option><option>全局</option></select>${button('annotate','添加批注','primary')}</div></div>
    ${p.notes.map((n,i)=>`<div class="box"><div class="row">${n.snap?'<img class="notesnap" src="'+esc(n.snap)+'">':''}<div><small>V${n.version} · ${n.global?'全局':esc(n.sid)} · ${tc(n.frame)}</small><p>${esc(n.text)}</p></div></div><div class="row">${button('goto','回到此帧','tiny',i)}${button('done',n.done?'已解决 · 重开':'标为已解决','tiny',i)}</div></div>`).reverse().join('')||'<p class="caption">按 M 为当前帧添加意见。保存后，截图、镜号和版本一起保留。</p>'}`;
    return;
  }
  if(tab===2){
    a.innerHTML=`<div class="section"><h2>气口复听 · ${p.pauses.length}</h2><p class="caption">低于 −36 dB 且超过 0.22 秒的候选。点击听前后各 0.8 秒，保留原音轨。</p>
    ${p.pauses.map((q,i)=>`<div class="box"><div class="row">${button('listen',icon('play',13)+tc(q.start),'tiny',i)}<small>${((q.end-q.start)/30).toFixed(2)} 秒</small></div>
    ${sel('pause'+i,'复听判断',['待复听','保留','建议收紧','检查吞字'],q.verdict)}</div>`).join('')||'<small>当前没有候选区间。</small>'}</div>`;
    return;
  }
  if(tab===1){
    const tone=s.grade??plan.grade??{};
    a.innerHTML=`<div class="section"><h2>原片调色</h2><p class="caption">先选范围。只调真人底片，后加的图解和字幕保持原色。</p>
    ${sel('gradeScope','调整范围',['当前镜头','全片'],s.grade?'当前镜头':'全片')}
    ${Object.entries({light:'亮度',contrast:'对比度',warmth:'冷暖',saturation:'饱和度'}).map(([k,n])=>`<label>${n} <b id="n${k}">${tone[k]||0}</b><input type="range" min="-40" max="40" value="${tone[k]||0}" id="g${k}"></label>`).join('')}
    <div class="two">${button('resetGrade','撤销本范围调色','')}${button('still','渲染当前帧','primary')}</div></div>
    <div class="section"><h3>我的参考图库</h3><input type="file" id="ref" accept="image/jpeg,image/png,image/webp">
    <p class="caption">图片缩小后只保存在本机。点击参考图，用当前底片估算亮度和冷暖，结果可手调。</p>
    <div class="two">${h.images.map((r,i)=>button('match',`<img src="${r.url}" style="max-height:128px;object-fit:contain">`,'tile',i)).join('')}</div></div>`;
    return;
  }
  const layers=plan.layers.map((l,i)=>({l,i})).filter(({l})=>l.owner===s.id||((l.inFrame??l.start)<s.end&&(l.outFrame??l.end)>s.start));
  const missing=h.missing.find(m=>m.sid===s.id);
  const scene=h.staging?.scenes.find(x=>x.start<=s.start&&x.end>s.start);
  const story=layers.find(({l})=>l.type==='story')?.l;
  a.innerHTML=`<div class="section"><div class="row"><h2>镜头 ${pad(idx+1)}</h2><span class="tag">${sec(s.end-s.start)}</span><div class="stretch"></div>${boot?.library.actions&&p.video?button('generate','三帧核对','tiny','proof'):''}${button('still',icon('pic')+' 看此帧')}</div>
  ${p.video?'<p class="quote">'+esc(s.line||'此处无对白')+'</p>':area('line','口播稿',s.line)}
  ${plan.article?.quote?'<details><summary>原文 · 第 '+esc(plan.article.line)+' 行</summary><p class="quote">'+esc(plan.article.quote)+'</p></details>':''}
  ${scene?`<div class="direction"><div class="row"><b>${esc(scene.kind)}</b><div class="stretch"></div>${button('staging','段落导演')}</div>
    <p>${esc(story?(story.presenter?'真人退场与回场':'连续动效 · 已编排'):scene.host)}</p>
    ${story&&p.video?button('generate','静音看整段','tiny','sequence'):''}</div>`:''}
  ${area('purpose','画面意图',s.purpose)}
  ${edition!=='2.2'?rollFields(s):''}
  <div class="two">${sel('type','主画面',boot.library.effects.filter(e=>e.kind==='shot').map(e=>[e.id,e.name]),s.type)}
  ${sel('preset','全片风格',boot.library.styles.map(e=>[e.id,e.name]),plan.preset)}</div>
  ${s.type!=='host'&&s.type!=='insert'?txt('title','镜头标题',s.title):''}
  ${s.type==='diagram'?sel('visual','本镜图解样式',[['','跟随全片 · 默认黑底科技'],['ink','手绘笔记'],['orbit','黑底科技'],['pop','立体卡通'],['flow','扁平流程图']],s.mode||''):''}
  ${['diagram','folder'].includes(s.type)?area('items','逐项内容 · 每行一项',lines(s)):''}
  ${['screen','insert'].includes(s.type)?fileInput('assetSource',s.type==='screen'?'本地视频或录屏清单':'本地视频或图片',s.capture||s.source)+txt('sourceIn','素材入点 · 帧',s.sourceIn||0,'type="number" min="0"')+txt('request','所需素材',s.request):''}
  ${['2.5','2.6'].includes(edition)&&!s.asset&&['screen','insert'].includes(s.type)?sel('role','素材性质',['','演示','实录','情景','生成'],s.role||''):''}
  ${missing?'<p class="warn">上次保存 · '+esc(missing.why)+'</p>':''}</div>
  <div class="section"><div class="row"><h3>叠加动效</h3><div class="stretch"></div>${button('layer','＋ 添加')}</div>
  ${layers.map(({l,i})=>button('editLayer',fx(l.type)+' · '+tc(l.inFrame??l.start)+icon('arrow'),'tile',i)).join('')||'<p class="caption">可叠加聚光、逐行高亮、进度和真人小窗</p>'}</div>
  <div class="section"><details><summary>片型、字幕与字体</summary>${sel('kind','片型',boot.kinds,p.kind)}${sel('caption','字幕',['开启','关闭'],plan.captions===false?'关闭':'开启')}${txt('font','字体名或本机字体路径',plan.theme?.font)}${txt('accent','高亮色 · #RRGGBB',plan.theme?.accent)}${txt('keywords','高亮词 · 逗号分隔',(plan.highlights||[]).join('，'))}</details>
  <details><summary>高级镜头参数</summary>${area('raw','支持词锚点、焦点、组件参数',JSON.stringify(s,null,2))}${button('raw','应用本镜参数')}</details></div>`;
}

function once(el,event){return new Promise((ok,fail)=>{
  const done=()=>{el.removeEventListener('error',bad);ok()};
  const bad=()=>{el.removeEventListener(event,done);fail(Error('本机浏览器未能解码视频'))};
  el.addEventListener(event,done,{once:true});el.addEventListener('error',bad,{once:true})
})}
function image(el,w=154){
  const c=document.createElement('canvas');c.width=w;c.height=Math.round(w*el.videoHeight/el.videoWidth);
  c.getContext('2d').drawImage(el,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8);
}
async function scan(){
  const token=++activeToken;
  if(!p.video)return;
  const v=document.createElement('video');v.muted=true;v.preload='auto';
  v.src=h.origin||h.video;await once(v,'loadeddata');
  const rows=p.plan.shots;
  for(const i of [idx,...rows.map((_,i)=>i).filter(i=>i!==idx)]){
    if(token!==activeToken)return;
    const s=rows[i];v.currentTime=(s.start+Math.floor((s.end-s.start)*.54)+.2)/30;await once(v,'seeked');
    if(token!==activeToken)return;
    thumbs[i]=image(v,112);
    document.querySelectorAll('[data-thumb="'+i+'"]').forEach(img=>{img.hidden=false;img.src=thumbs[i]});
    if(idx===i)halo();
  }
}
function halo(){$('#halo').style.backgroundImage=thumbs[idx]?'url('+thumbs[idx]+')':'none'}
function clock(){
  if(tab===3&&$('#note'))$('#note').parentElement.firstChild.textContent='定位到当前帧 · '+tc(pos);
  $('#clock').innerHTML=tc(pos)+' <span>/ '+tc(p.frames)+'</span>';
  $('#needle').style.left=pct(pos);halo();
  if(!p.video)$('#paper').textContent=shot().line;
}
function loadMedia(url,label,f=0,start=0,end=p.frames){
  video.pause();mode=label;range={url,start,end};
  $('#still').hidden=true;video.hidden=!url;$('#paper').hidden=!!url;$('#source').disabled=!p.video;
  if(url){
    if(video.getAttribute('src')!==url)video.src=url;
    video.currentTime=(Math.max(start,Math.min(f,end-1))-start+.08)/30;
  }else video.removeAttribute('src');
  $('#status').textContent=label;
  $('#source').innerHTML=(url===h.video&&h.origin?(p.pair?'看对照版':'看参考片'):(p.pair?'看净片':'看原片'))+' ⇄';
  $('#source').disabled=!url||url===h.video&&!h.origin&&!compared;
  updatePos(f);
}
function resetVideo(f){loadMedia(h.origin||h.video,h.origin?(p.pair?'对照版':'原工程参考片'):p.video?'定稿底片':'拍前分镜 · 估时',f)}
let stopAt=null;
function seek(f,explicit=false){
  video.pause();stopAt=null;
  f=Math.max(0,Math.min(p.frames-1,Math.floor(f)));
  if(explicit||!$('#still').hidden||f<range.start||f>=range.end)resetVideo(f);
  else{if(p.video)video.currentTime=(f-range.start+.08)/30;updatePos(f)}
}
function updatePos(f){
  pos=Math.max(0,Math.min(p.frames-1,Math.floor(f)));
  const i=byFrame(pos);
  if(idx!==i){
    idx=i;list();timeline();
    if(tab!==3&&tab!==2)right();
    $('.shot.sel')?.scrollIntoView({block:'nearest'});
  }
  clock();
}
function tick(){
  if(video.paused||!range)return;
  const f=Math.min(range.end-1,range.start+Math.floor(video.currentTime*30+.001));
  if(stopAt!==null&&f>=stopAt){video.pause();stopAt=null}
  updatePos(f);requestAnimationFrame(tick);
}
function play(){
  if(!p?.video)return;
  if(!$('#still').hidden)resetVideo(pos);
  if(video.paused){stopAt=null;video.play()}else video.pause();
}
video.onplay=()=>{$('#play').innerHTML=icon('pause',18);tick()};
video.onpause=()=>$('#play').innerHTML=icon('play',18);
video.onclick=play;
$('#still').onclick=()=>resetVideo(pos);
// 两个版本都有完整预览并共用同一定稿时，在当前帧换片。
let changingCut=false;
function compareBar(){
  $('#cutPair')?.remove();
  if(!p.pair||!h.origin)return;
  const block=document.createElement('div');
  block.id='cutPair';
  p.pair.cuts.forEach((cut,i)=>{
    const b=document.createElement('button');
    b.className='tiny'+(cut.id===h.id?' primary':'');
    b.textContent=cut.label;b.title='按 '+(i+1)+' 切换到 '+cut.label;
    b.onclick=()=>switchCut(i);block.appendChild(b);
  });
  const jump=document.createElement('select');
  jump.title='跳到相同段落';
  jump.add(new Option('重点段落',''));
  for(const [frame,label] of p.pair.marks)jump.add(new Option(tc(frame).slice(0,5)+' '+label,frame));
  jump.onchange=()=>{
    if(jump.value!==''){
      const go=!video.paused;
      seek(+jump.value,true);jump.value='';jump.blur();
      if(go)video.play().catch(()=>msg('点击播放继续'));
    }
  };
  block.appendChild(jump);$('#bar').prepend(block);
}
async function switchCut(i){
  if(changingCut||!p?.pair)return;
  if(dirty)return msg('有未保存的修改，请先保存版本');
  const cut=p.pair.cuts[i];
  if(!cut)return;
  const resume=!video.paused,frame=pos;
  changingCut=true;video.pause();stopAt=null;
  try{
    if(cut.id!==h.id){
      const v=await api('load',{id:cut.id});
      if(!v.origin||v.p.video!==p.video||v.p.frames!==p.frames||v.p.pair?.group!==p.pair.group)
        throw Error('对照版本的定稿或时长不一致，已停止切换');
      enter(v,frame);
      $('.shot.sel')?.scrollIntoView({block:'nearest'});
    }else resetVideo(frame);
    if(resume)await video.play().catch(()=>msg('点击播放继续'));
  }finally{changingCut=false}
}
function enter(v,at=null){
  if(!v){$('#projects').textContent='新建工程';popNew();return}
  modal.close();h=v;p=h.p;dirty=false;compared=null;
  idx=Math.max(0,p.plan.shots.findIndex(s=>s.type==='folder'||s.type==='diagram'));left=0;tab=0;
  const row=shot();
  pos=at??(h.origin&&!p.pair?Math.floor(row.start+(row.end-row.start)*.52):0);idx=byFrame(pos);
  stopAt=null;
  if(p.pair||location.hash.startsWith('#cut-'))history.replaceState(null,'',p.pair?'#cut-'+h.id:location.pathname);
  compareBar();
  thumbs={};topbar();list();timeline();right();resetVideo(pos);scan();
  for(const name of ['play','shot','opening','prev','next','mark','audio'])$('#'+name).disabled=!p.video;
  if(!p.video)$('#status').textContent='拍前文稿 · 时间为估算';
}
async function save(){
  if(!p||!dirty)return;
  const snapshot=JSON.stringify(p);
  h=await api('save',{...identity(),p});
  if(JSON.stringify(p)!==snapshot){topbar();throw Error('保存时发生新的编辑，请再保存一次')}
  p=h.p;dirty=false;topbar();list();timeline();right();
  $('#status').textContent=mode+(p.video?' · 已存 V'+h.rev:'');
}
let extras,articleQuote=null;
function loadExtras(){
  if(extras)return extras;
  const script=document.createElement('script');script.src='/extras.js';
  extras=once(script,'load');document.body.appendChild(script);return extras;
}
function popNew(){
  articleQuote=null;
  pop('新建工程',(['2.5','2.6'].includes(edition)?button('article','从文章选题')+button('capture','录制教程窗口')+button('markers','标记录屏动作'):'')+txt('pname','片名')+sel('pkind','主要类型',boot.kinds)+
    fileInput('planFile','已有 1.0 定稿交接或 2.x 分镜 JSON')+area('script','或粘贴拍前稿 · 每行一句，Tab 后可写画面要求','','rows="5"')+
    '<p class="caption">文稿和空交接按词句给出本机规则初稿。已有分镜保留原设计。请让 Codex 或 Claude 结合实拍内容复核。</p>'+button('create','生成分镜','primary'));
}
function storyFields(l,n,m){
  const options=Object.entries(boot.library.actions),items=l?.type==='story'?l.items:[{op:'highlight',at:n,text:shot().title||''}];
  const row=(v,i)=>'<div class="step">'+sel('op'+i,'动作',options,v.op)+txt('at'+i,'起帧或词锚点',JSON.stringify(v.at))+
    txt('word'+i,'内容',v.text)+txt('arg'+i,'对象 / 数量',v.to??v.n??v.parts?.join('、')??'')+button('omit','×','tiny',i)+'</div>';
  const body=sel('layout','画面位置',[['host','真人上方'],['board','全屏图解']],l?.layout||'host')+
    (edition==='2.6'?sel('presenter','全屏时人物进退场',[['','无'],['window','缩成小窗'],['cutout','抠像退场 · 需遮罩']],l?.presenter||''):'')+
    '<p class="caption">信纸填 1–8 行。问答、对比、因果、取用要填第二个对象。逐轮填轮数，拆分用顿号分隔。动作可跨镜延续。</p>'+
    '<div id="steps">'+items.map(row).join('')+'</div>'+button('append','＋ 添加动作');
  queueMicrotask(()=>{
    const steps=$('#steps');
    if(!steps)return;
    let count=items.length;
    modal.querySelector('[data-cmd=append]').onclick=()=>{
      const t=+$('#le').value,a=+$('#ls').value;
      steps.insertAdjacentHTML('beforeend',row({at:pos>a&&pos<t?pos:Math.floor((a+t)/2),op:'highlight'},count++));
    };
    steps.onclick=e=>{if(e.target.dataset.cmd==='omit')e.target.closest('.step').remove()};
  });
  return body;
}
function storyValues(old){
  const items=Array.from(document.querySelectorAll('#steps .step'),r=>{
    const [op,at,text,arg]=Array.from(r.querySelectorAll('select,input'),el=>el.value.trim());
    const item={op,at:JSON.parse(at),text};
    const prev=old?.items?.[+r.querySelector('button').dataset.i];
    if(prev?.title)item.title=prev.title;
    if(arg){
      if(['rounds','count','letter'].includes(op))item.n=Number(arg);
      else if(op==='split')item.parts=arg.split(/[、,，]/).map(s=>s.trim());
      else item.to=arg;
    }
    return item;
  });
  if(!items.length)throw Error('至少保留一个动作');
  return {items,layout:value('layout'),presenter:value('layout')==='board'&&$('#presenter')?.value||undefined};
}
function layerDialog(i=-1,type){
  const s=shot(),l=p.plan.layers[i],kind=type||l?.type||'spotlight';
  const n=l?.inFrame??l?.start??s.start,m=l?.outFrame??l?.end??s.end;
  pop(l?'调整叠层':'添加叠层',sel('layerType','动效',boot.library.effects.filter(e=>e.kind==='layer').map(e=>[e.id,e.name]),kind)+
    `<div class="two">${txt('ls','起帧',n,'type="number"')}${txt('le','止帧 · 不含',m,'type="number"')}</div>`+
    (kind==='story'?storyFields(l,n,m):kind==='clip-window'?fileInput('windowFile','本机素材',l?.source||'')+sel('windowRole','画面性质',['演示','实录'],l?.role)+txt('winIn','源入点 · 帧',l?.sourceIn??0):kind==='spotlight'?txt('lbox','聚光框 · 左、上、宽、高，均为 0–1 比例',(l?.box||[.16,.33,.68,.21]).join(', ')):
    kind==='bubble'?txt('lbox','圆心 X、Y、直径、取景中心 X、Y',[l?.x??.8,l?.y??.67,l?.diameter??.32,l?.cropX??.5,l?.cropY??.39].join(', ')):
    ['readalong','progress'].includes(kind)?area('ltext','每行一项 · 最多 5 项，可按「文字@帧号」填写',l?.items?.map(x=>x.text+'@'+(typeof x.at==='number'?x.at:JSON.stringify(x.at))).join('\n')||lines(s)):
    kind==='callout'?txt('ltext','提示文字',l?.text||''):area('ltext','组件参数 JSON',JSON.stringify(l||{},null,2)))+
    button('putLayer','应用到分镜','primary',i)+(l?button('removeLayer','从本版移除此层','',i):''));
  $('#layerType').onchange=e=>layerDialog(i,e.target.value);
}
function parseItems(value,start,end,previous=[],folder=false){
  const lines=value.split(/\r?\n/).filter(x=>x.trim());
  if(lines.length<1||lines.length>5)throw Error('请输入 1 到 5 行');
  return lines.map((v,i)=>{
    const [text,mark]=v.split('@');
    let at=mark?JSON.parse(mark):previous.length===lines.length?previous[i]?.at:undefined;
    at??=folder?start+8+Math.floor(i*(end-start-46-2*(lines.length-1))/lines.length):start+Math.floor(i*(end-start)/lines.length);
    return {text:text.trim(),at};
  });
}
async function putLayer(i){
  const type=$('#layerType').value,start=+$('#ls').value,end=+$('#le').value,old=p.plan.layers[i];
  if(!(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<end&&end<=p.frames))throw Error('叠层时间越界');
  const nums=$('#lbox')?.value.split(/[,，]/).map(Number),text=$('#ltext')?.value;
  let extra={};
  if(type==='story')extra={...(old?.type===type?old:{}),...storyValues(old)};
  else if(type==='clip-window')extra={...(old?.type===type?old:{}),source:value('windowFile'),sourceIn:+value('winIn'),role:value('windowRole')};
  else if(type==='spotlight')extra.box=nums;
  else if(type==='bubble')[extra.x,extra.y,extra.diameter,extra.cropX,extra.cropY]=nums;
  else if(type==='callout')extra.text=text;
  else if(type==='progress'||type==='readalong')extra.items=parseItems(text,start,end);
  else extra=JSON.parse(text);
  const layer={...extra,type,start,end,inFrame:start,outFrame:end,owner:shot().id};
  if(['story','clip-window'].includes(type)){
    if(start===old?.inFrame)layer.start=old.start;
    if(end===old?.outFrame)layer.end=old.end;
    layer.owner=p.plan.shots.find(x=>start>=x.start&&start<x.end)?.id;
    await api('validateLayer',{...identity(),layer});
  }
  if(old)p.plan.layers[i]=layer;else p.plan.layers.push(layer);
  changes();right();modal.close();
}
function showResult(r){
  if(r.mode==='proof'){
    pop('三帧核对 · V'+r.rev,'<img src="'+esc(r.url)+'" style="width:100%"><p class="caption">起、中、落预检。动态衔接请播放单镜样片。</p>');return;
  }
  if(r.mode==='still'){
    video.pause();seek(r.start);$('#still').src=r.url;$('#still').hidden=false;
    $('#status').textContent='V'+r.rev+' · 当前帧，点击回到视频';return;
  }
  if(r.url){
    if(r.mode==='sequence'&&!video.muted)$('#audio').click();
    loadMedia(r.url,'V'+r.rev+' · '+labels[r.mode],r.start,r.start,r.end);
    video.play().catch(()=>msg('已完成，点击播放'));return;
  }
  pop('导出完成',`<p>${labels[r.mode]} · V${r.rev}</p><p class="caption">${esc(r.folder)}</p>`+button('reveal','打开文件夹','primary',h.renders.findIndex(a=>a.folder===r.folder)));
}
const labels={sequence:'静音复核 · 连续段',stems:'原声 WAV 与动作时间表',proof:'三帧核对',still:'预览帧',shot:'单镜样片',opening:'片头样片',full:'完整视频',draft:'剪映工程',plan:'分镜 JSON'};
async function render(mode,seconds){
  if(!p.video)throw Error('请先从工程菜单绑定 1.0 定稿');
  if(busy)throw Error('已有渲染任务进行中');
  video.pause();modal.close();busy=true;
  try{
    await save();
    const item=h.id,rev=h.rev;
    $('#loading').hidden=false;$('#loading').textContent='正在生成'+labels[mode]+'…';
    const task=await api('render',{...identity(),mode,seconds,sid:shot().id,frame:pos});
    while(true){
      await new Promise(r=>setTimeout(r,650));
      const state=await api('status',task);
      if(state.busy)continue;
      if(state.error)throw Error(state.error);
      if(h.id===item){
        h.renders.unshift(state.result);
        if(!dirty&&h.rev===rev)showResult(state.result);else msg('已导出 V'+rev+'，可在导出记录查看');
      }
      break;
    }
  }finally{busy=false;$('#loading').hidden=true}
}
function download(name,rows){
  const safe=x=>String(x??'').replace(/[\t\n\r]/g,' ').replace(/^[=+\-@]/,"'$&");
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(safe).join('\t')).join('\n')],{type:'text/tab-separated-values'}));
  a.download=name+'.tsv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
async function match(i){
  if(!p.video)throw Error('需要真人定稿');
  const ref=new Image();ref.src=h.images[i].url;await ref.decode();
  const v=document.createElement('video');v.muted=true;v.src=h.video;await once(v,'loadeddata');v.currentTime=(pos+.1)/30;await once(v,'seeked');
  function stats(el){
    const c=document.createElement('canvas');c.width=c.height=48;
    const g=c.getContext('2d');g.drawImage(el,0,0,48,48);
    const d=g.getImageData(0,0,48,48).data;
    let y=0,w=0;
    for(let j=0;j<d.length;j+=4){y+=d[j]*.21+d[j+1]*.72+d[j+2]*.07;w+=(d[j]-d[j+2])/2}
    return [y/2304,w/2304];
  }
  const a=stats(ref),b=stats(v),limit=v=>Math.round(Math.max(-30,Math.min(30,v*.58)));
  for(const [id,num] of [['glight',0],['gwarmth',1]]){
    $('#'+id).value=limit(a[num]-b[num]);$('#'+id).dispatchEvent(new Event('input',{bubbles:true}));
  }
  msg('已估算参数，点「渲染当前帧」查看实际效果');
}

const value=id=>$('#'+id).value.trim();
async function act(cmd,i){
  const s=p&&shot();
  switch(cmd){
    case 'omit':case 'append':return;
    case 'roll':return rollAction(i);
    case 'close':if(p||!$('#pname'))modal.close();break;
    case 'choose':{
      const el=$('#'+i);el.value=(await api('choose')).file;el.dispatchEvent(new Event('change',{bubbles:true}));break;
    }
    case 'select':left=0;tab=0;seek(p.plan.shots[+i].start);list();right();break;
    case 'left':left=+i;list();break;
    case 'tab':tab=+i;right();break;
    case 'article':case 'angles':case 'pickAngle':await loadExtras();return articleAction(cmd,i);
    case 'markers':await loadExtras();return markersDialog();
    case 'capture':await loadExtras();return captureDialog();
    case 'new':popNew();break;
    case 'staging':{
      if(dirty)throw Error('请先保存修改，再查看新的段落建议');
      const {scenes,routes,rejected,avoid}=h.staging;
      pop('段落导演',`<p class="caption">V${h.rev} · ${scenes.length} 段，${scenes.filter(x=>x.items).length} 段有连续动效建议。采用只另存所选段，原声和剪点不变。</p>`+
        scenes.map((x,k)=>`<div class="section" id="beat${k}">
        <div class="row"><b>${esc(x.title||x.kind)}</b><div class="stretch"></div>${button('gotoBeat',tc(x.start)+'  ↗','tiny',k)}</div>
        <p class="quote">${esc(x.items?.map(v=>v.op==='letter'&&v.title==='短一点'?v.title:v.text+(v.op==='rounds'?' × '+v.n:'')).join(' → ')||x.host)}</p>
        <p class="caption">${esc(x.why)}</p>
        ${x.items?`<p class="mint">静音复核 · ${esc(x.question)}</p>
          <p class="caption">${esc(x.host)} · ${p.plan.matte?'使用已填遮罩':'收成小窗，无需抠像'}</p>
          ${x.warnings.map(w=>'<p class="warn">'+esc(w)+'</p>').join('')}
          ${routes.map(r=>button('stage',(r.id===x.prefer?'推荐 · ':'采用 · ')+esc(r.name),r.id===x.prefer?'primary':'',k+'-'+r.id)).join('')}`:''}</div>`).join('')+
        [{why:avoid},...rejected].map(x=>'<p class="caption">'+esc(x.why)+'</p>').join(''));
      $('#beat'+scenes.findIndex(x=>x.start<=s.start&&s.start<x.end))?.scrollIntoView({block:'nearest'});
      break;
    }
    case 'gotoBeat':modal.close();seek(h.staging.scenes[+i].start,true);break;
    case 'stage':{
      const [k,route]=i.split('-'),x=h.staging.scenes[k];
      enter(await api('stage',{...identity(),route,first:x.first}),x.start);
      msg('已另存新版本。播放器仍为参考画面，请用「静音看整段」查看效果');break;
    }
    case 'assistant':{
      await save();
      const latest=await api('revision',identity());
      pop('交给 AI 导演',area('prompt','复制给本机 Codex 或 Claude',
        '用蜗牛口播 '+edition+' 读取导演工作台工程「'+h.dir+'」的 V'+h.rev+' 版。先看 staging 与原话，复核跨句动作、真人进退场、真实素材和批注，淘汰装饰性方案，给出逐段安排与缺口。保留已定剪点、原声和风格，暂不渲染。','rows="6"')+
        button('copy','复制任务','primary')+'<p class="caption">工作台不会向外发送素材。AI 修改后，在这里重新载入本机版本。</p>'+
        button('switch','重新载入 · V'+pad(latest.rev),'',h.id));
      break;
    }
    case 'copy':await navigator.clipboard.writeText(value('prompt'));modal.close();msg('已复制，可交给本机助手');break;
    case 'create':{
      const obj={article:articleQuote,name:value('pname'),kind:value('pkind'),file:value('planFile'),script:value('script')};
      if(obj.file&&obj.script)throw Error('请选择一种输入，拍前稿可以稍后绑定定稿');
      await save();enter(await api('new',obj));break;
    }
    case 'bind':await save();enter(await api('bind',{...identity(),file:value('bound')}));break;
    case 'switch':await save();enter(await api('load',{id:i}));break;
    case 'restore':await save();enter(await api('restore',{...identity(),version:+i}));msg('历史版本已另存，原版本仍保留');break;
    case 'raw':{
      const o=JSON.parse(value('raw'));
      if(o.proof!==s.proof||o.id!==s.id||o.start!==s.start||o.end!==s.end||!boot.library.effects.some(e=>e.id===o.type&&e.kind==='shot'))throw Error('请保留镜号和帧范围，使用已安装主镜头');
      if(o.source!==s.source||o.capture!==s.capture){delete o.asset;delete o.role}
      p.plan.shots[idx]=o;changes();right();list();timeline();break;
    }
    case 'layer':layerDialog();break;
    case 'editLayer':layerDialog(+i);break;
    case 'putLayer':await putLayer(+i);break;
    case 'removeLayer':p.plan.layers.splice(+i,1);changes();modal.close();right();break;
    case 'still':await render('still');break;
    case 'generate':await render(i,i==='opening'?+value('length'):null);break;
    case 'result':modal.close();showResult(h.renders[+i]);break;
    case 'reveal':await api('reveal',{...identity(),out:h.renders[+i]?.folder});break;
    case 'listen':{
      const q=p.pauses[+i];loadMedia(h.video,'复听定稿原声',Math.max(0,q.start-24));
      stopAt=Math.min(p.frames-1,q.end+24);await video.play();break;
    }
    case 'resetGrade':delete ($('#gradeScope').value==='全片'?p.plan:s).grade;changes();right();break;
    case 'match':await match(+i);break;
    case 'annotate':{
      const text=value('note');if(!text)throw Error('请填写修改意见');
      video.pause();
      const view=$('#still').hidden?mode:$('#status').textContent;
      const n={sid:s.id,frame:pos,text,global:value('scope')==='全局',version:Number(/^V(\d+)/.exec(view)?.[1]||h.rev),done:false,view};
      if(p.video&&video.readyState>=2){
        if($('#still').hidden)n.snap=image(video,128);
        else{const c=document.createElement('canvas');c.width=128;c.height=228;c.getContext('2d').drawImage($('#still'),0,0,128,228);n.snap=c.toDataURL('image/jpeg',.82)}
      }
      p.notes.push(n);changes();await save();break;
    }
    case 'goto':seek(p.notes[+i].frame);right();break;
    case 'done':p.notes[+i].done=!p.notes[+i].done;changes();await save();break;
    case 'notes':download('蜗牛审片-V'+h.rev,[['镜号','帧号','修改意见','范围','版本','状态'],...p.notes.map(n=>[n.sid,n.frame,n.text,n.global?'全局':'本镜',n.version,n.done?'已解决':'待改'])]);break;
    case 'pull':pop('飞书审片',`<p class="caption">用 Tab 分隔镜号、帧号、意见、范围、版本，或从飞书文档读取该表格。只在你点读取时访问指定文档，不回写。</p>${txt('link','飞书文档或知识库链接')}${button('read','读取指定文档','')}${area('paste','先核对，导入时按镜号与版本去重','','placeholder="S001    15    标题再放大    本镜    1" rows="5"')}${button('import','导入意见','primary')}`);break;
    case 'read':$('#paste').value=(await api('feishu',{url:value('link')})).body;break;
    case 'import':{
      const r=readNotes(value('paste'),p,h.rev);
      if(r.errors.length)throw Error('检查以下行的镜号、时间和版本 '+r.errors.join('、'));
      if(!r.result.length)throw Error('没有新的有效意见');
      p.notes.push(...r.result);changes();await save();modal.close();msg('已导入 '+r.result.length+' 条意见');break;
    }
    case 'addTake':video.pause();pop('登记候选镜头','<label>本机试看 · 可选，素材不上传<input id="takeFile" type="file" accept="video/*"></label><video id="takeVideo" controls playsinline hidden></video><div class="row">'+button('in','标记入点')+button('end','标记出点')+'</div>'+txt('takeName','素材名与入出点，如 A 00:04–00:08')+area('spoken','这遍的实际转写',s.line)+sel('voice','表达流畅度',['5','4','3','2','1'],'4')+sel('face','神态自然度',['5','4','3','2','1'],'4')+button('take','加入比较','primary'));break;
    case 'in':case 'end':{
      const clip=$('#takeVideo');
      if(clip.hidden||!clip.readyState)throw Error('请先选一遍素材');
      const time=clip.currentTime.toFixed(2)+'s';
      const field=$('#takeName');
      field.value=field.value.split(' · ')[0]+' · '+(cmd==='in'?time:(field.value.split(' · ')[1]||'0s').split('–')[0]+'–'+time);
      break;
    }
    case 'take':{
      if(!value('takeName')||!value('spoken'))throw Error('请填写素材和实录文字');
      p.takes.push({sid:s.id,line:s.line,name:value('takeName'),spoken:value('spoken'),voice:+value('voice'),face:+value('face')});
      modal.close();changes();list();break;
    }
    case 'prefer':p.takes.forEach((t,k)=>{if(t.sid===s.id)t.chosen=k===+i});changes();list();break;
    case 'sheet':download('分镜素材单',[['镜号','口播','画面意图','类型','所需素材','本地文件名','来源性质','出处','需求','选用的原片','复听'],
      ...p.plan.shots.map(a=>[a.id,a.line,a.purpose,fx(a.type),a.request,(a.source||a.capture||'').split('/').pop(),
        a.asset?.role,a.asset?.credit,a.want,p.takes.find(t=>t.sid===a.id&&t.chosen)?.name,p.pauses.filter(q=>q.start>=a.start&&q.start<a.end).map(q=>tc(q.start)+' '+(q.verdict||'待复听')).join('、')])]);break;
  }
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-cmd]');
  if(el)act(el.dataset.cmd,el.dataset.i).catch(error);
});
document.addEventListener('input',e=>{
  if(!p||!e.target.closest('aside'))return;
  const id=e.target.id,v=e.target.value,s=shot(),plan=p.plan;
  if(['line','title','purpose','request'].includes(id)){s[id]=v;if(id!=='line')s.manual=true;list();timeline();clock()}
  else if(['font','accent'].includes(id)){
    plan.theme??={};if(v.trim())plan.theme[id]=v.trim();else delete plan.theme[id];
  }else if(id==='keywords')plan.highlights=v.split(/[,，]/).map(x=>x.trim()).filter(Boolean);
  else if(id==='matte')plan.matte=v.trim();
  else if(id==='sourceIn')s.sourceIn=+v;
  else if(id==='assetSource'){
    delete s.capture;delete s.source;delete s.asset;delete s.role;
    if(s.type==='screen'&&/\.json$/i.test(v.trim())){delete s.focus;s.capture=v.trim()}else s.source=v.trim();
  }else if(/^g(light|warmth|contrast|saturation)$/.test(id)){
    const target=value('gradeScope')==='全片'?plan:s;
    target.grade??={...plan.grade};target.grade[id.slice(1)]=+v;$('#n'+id.slice(1)).textContent=v;
  }else return;
  changes();
});
let takeURL;
modal.addEventListener('close',()=>{
  if(!p&&!modal.open)popNew();
  $('#takeVideo')?.pause();
  if(takeURL){URL.revokeObjectURL(takeURL);takeURL=null}
});
document.addEventListener('change',async e=>{
  if(e.target.id==='takeFile'&&e.target.files.length){
    const file=e.target.files[0],el=$('#takeVideo');
    if(takeURL)URL.revokeObjectURL(takeURL);
    takeURL=URL.createObjectURL(file);el.src=takeURL;el.hidden=false;$('#takeName').value=file.name;return;
  }
  if(!p||!e.target.closest('aside'))return;
  const id=e.target.id,v=e.target.value,s=shot(),plan=p.plan;
  if(['source','matte','assetSource'].includes(id)){e.target.dispatchEvent(new Event('input',{bubbles:true}));return}
  if(id==='role'){s.role=v;changes();return}
  if(id==='want'||id==='fitMode'){
    s[id==='want'?'want':'fit']=v;changes();right();return;
  }
  if(id==='type'){
    const copy={manual:true,id:s.id,start:s.start,end:s.end,startAnchor:s.startAnchor,endAnchor:s.endAnchor,type:v,line:s.line,purpose:s.purpose,grade:s.grade,proof:s.proof};
    if(['behind','folder','diagram'].includes(v))copy.title=brief(s).slice(0,10);
    if(['folder','diagram'].includes(v))copy.items=s.items||parseItems(s.line.split(/[，、。！, ]/).filter(Boolean).slice(0,3).map(x=>x.slice(0,10)).join('\n')||'待填',s.start,s.end,[],v==='folder');
    if(v==='folder'){copy.read=s.end-24;copy.collect=copy.read-12-2*(copy.items.length-1);copy.person=!!plan.matte}
    if(v==='screen'||v==='insert')copy.source=s.source;
    plan.shots[idx]=copy;
  }else if(id==='items'){
    const before=s.items;
    try{s.items=parseItems(v,s.start,s.end,s.items,s.type==='folder')}
    catch(e){e.target.value=lines(s);throw e}
    if(before?.length===s.items.length){changes();return}
    if(s.type==='folder'&&Number.isInteger(s.read)&&Number.isInteger(s.collect))s.collect=s.read-12-2*(s.items.length-1);
  }else if(id==='visual'){if(v)s.mode=v;else delete s.mode}
  else if(id==='preset')plan.preset=v;
  else if(id==='kind')p.kind=v;
  else if(id==='caption')plan.captions=v==='开启';
  else if(/^pause\d+$/.test(id))p.pauses[+id.slice(5)].verdict=v;
  else if(id==='gradeScope'){
    const g=v==='全片'?plan.grade:s.grade??plan.grade;
    for(const k of ['light','contrast','warmth','saturation'])$('#g'+k).value=$('#n'+k).textContent=g?.[k]??0;
    return;
  }else if(id==='ref'){
    const bitmap=await createImageBitmap(e.target.files[0]),scale=Math.min(1,720/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');
    c.width=bitmap.width*scale;c.height=bitmap.height*scale;c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);
    h.images=await api('reference',{jpeg:c.toDataURL('image/jpeg',.88)});right();return;
  }else return;
  changes();list();timeline();right();
});
$('#timeline').onpointerdown=e=>{
  const t=e.currentTarget,r=t.getBoundingClientRect();
  const drag=a=>seek((a.clientX-r.left)/r.width*p.frames);
  t.setPointerCapture(e.pointerId);drag(e);t.onpointermove=drag;t.onlostpointercapture=()=>t.onpointermove=null;
};
$('#play').onclick=play;
$('#prev').onclick=()=>seek(pos-1);$('#next').onclick=()=>seek(pos+1);
$('#fit').onclick=()=>$('#middle').classList.toggle('max');
$('#audio').onclick=()=>{video.muted=!video.muted;$('#audio').innerHTML=icon(video.muted?'mute':'audio',18)};
let compared;
$('#source').onclick=()=>{
  if(range.url!==h.video){
    compared={range,mode,id:h.id};
    loadMedia(h.video,'定稿底片',pos);$('#source').textContent='看效果 ⇄';
  }else if(compared?.id===h.id&&pos>=compared.range.start&&pos<compared.range.end){
    const r=compared.range;loadMedia(r.url,compared.mode,pos,r.start,r.end);
  }else resetVideo(pos);
};
$('#zones').onclick=()=>{
  $('#zone').hidden=!$('#zone').hidden;
  $('#zones').classList.toggle('primary',!$('#zone').hidden);
};
new ResizeObserver(([{contentRect:r}])=>{
  $('#zone').style.width=Math.min(r.width,r.height*9/16)+'px';
}).observe($('#stage'));
$('#mark').onclick=()=>{video.pause();$('#middle').classList.remove('max');tab=3;right();$('#note').focus()};
$('#save').onclick=async()=>{await save();msg('已保存为 V'+pad(h.rev))};
$('#shot').onclick=()=>render('shot');
$('#opening').onclick=()=>pop('片头动态样片',sel('length','目标时长 · 最长至片尾',[['8','8 秒 · 开场'],['15','15 秒 · 第一段'],['20','20 秒 · 完整演示'],['30','30 秒 · 延长']],'8')+'<p class="caption">复制原剪点，片段原声单独编码。不会覆盖原视频。</p>'+button('generate','渲染片头','primary','opening'));
$('#export').onclick=()=>pop('本机导出',`<p class="caption">每次生成独立文件夹。全片保留原音轨，剪映工程把动效合在画面里，原声和字幕可独立编辑。</p>${(['2.5','2.6'].includes(edition)?['full','draft','plan','stems']:['full','draft','plan']).map(m=>button('generate',labels[m]+icon('arrow'),'tile',m)).join('')}${button('sheet','分镜与素材单 TSV','tile')}${button('notes','审片意见 TSV','tile')}`);
$('#out').onclick=()=>pop('导出记录',button('reveal','打开本机工程目录','',-1)+h.renders.map((r,i)=>`<div class="row">${button('result','V'+r.rev+' · '+labels[r.mode]+' · '+tc(r.start),'tile',i)}${button('reveal',icon('folder'),'icon',i)}</div>`).join(''));
$('#projects').onclick=async()=>{
  if(!p){popNew();return}
  const all=await api('boot');
  pop('切换工程',button('new','＋ 新建工程','primary')+(['2.5','2.6'].includes(edition)?button('capture','录制教程窗口')+button('markers','标记录屏动作'):'')+(p&&!p.video?fileInput('bound','为此拍前稿绑定定稿交接')+button('bind','按实录校准时间',''):'')+all.projects.map(x=>button('switch',esc(x.name)+icon('arrow'),'tile',x.id)).join(''));
};
$('#versions').onclick=()=>pop('历史版本','<p class="caption">恢复会另存当前工程，之前保存的版本全部保留。</p>'+Array.from({length:h.rev},(_,i)=>i?button('restore','V'+pad(h.rev-i)+' · 恢复为新版本','tile',h.rev-i):`<strong>V${pad(h.rev)} · 当前</strong>`).join(''));
document.addEventListener('focusin',e=>{
  if(e.target.closest('aside input, aside textarea, aside select'))video.pause();
});
document.addEventListener('keydown',e=>{
  if(modal.open||!p)return;
  if((e.metaKey||e.ctrlKey)&&e.key==='s'){e.preventDefault();$('#save').click();return}
  if(e.target.closest('textarea,input,select'))return;
  if(p.pair&&/^[1-9]$/.test(e.key)&&+e.key<=p.pair.cuts.length&&!e.metaKey&&!e.ctrlKey&&!e.altKey){e.preventDefault();switchCut(+e.key-1);return}
  if(e.key==='Escape')$('#middle').classList.remove('max');
  const id=({' ':'play',ArrowRight:'next',ArrowLeft:'prev',m:'mark'})[e.key];
  if(id){e.preventDefault();$('#'+id).click()}
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
for(const [k,title] of Object.entries({play:'',prev:'',next:'',audio:'',fit:'',mark:'批注',shot:'单镜预览',opening:'片头样片',out:'导出记录',export:'导出'}))
  $('#'+k).innerHTML=icon(({export:'out',mark:'note',opening:'clip',out:'folder'})[k]||k,17)+title;
async function startStudio(){
  const info=await (await fetch('/identity')).json();
  if(/^snail-koubo-2\.[3456]$/.test(info.app)){
    edition=info.app.slice(-3);
    const script=document.createElement('script');script.src='/broll.js';
    const loaded=once(script,'load');document.body.appendChild(script);await loaded;
    $('.brand small').textContent=edition;
  }
  return api('boot');
}
startStudio().then(async b=>{
  boot=b;
  const id=location.hash.slice(5);
  const target=location.hash.startsWith('#cut-')&&b.projects.some(x=>x.id===id);
  enter(target&&b.active?.id!==id?await api('load',{id}):b.active);
}).catch(error);
