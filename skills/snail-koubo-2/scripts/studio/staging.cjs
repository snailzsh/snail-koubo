'use strict';
const {need}=require('../common.cjs');
const {decision}=require('./intent.cjs');
const story=require('../effects/story.cjs');
const cases=require('../../references/cases.json');

// 规则只接管有明确语义和时间依据的空白段。其余交给导演复核，不把旧镜头重置成模板。
function role(s,p){
  const d=decision(s,p.kind);
  if(d.want==='真实结果')return ['实测',d.why];
  if(d.want==='录屏')return ['教程',d.why];
  if(s.type!=='host'||s.source||s.capture||s.asset||s.want&&s.want!=='自动'||s.request||s.manual||s.title||s.grade||s.theme||
    p.plan.layers.some(l=>(l.inFrame??l.start)<s.end&&(l.outFrame??l.end)>s.start)||
    p.notes?.some(n=>!n.done&&n.sid===s.id)||/留真人|回到真人|表情|包袱/.test(s.purpose||'')&&!/^(保留说话人的表情与判断|保留真人表达)$/.test(s.purpose))
    return ['已编排','尊重手动安排、已有画面或待处理批注'];
  if(/不要|不用|不必|没让|不想|不能|别再|禁止|不需要|没有让|另一个文件夹/.test(s.line))return ['观点','否定或对象变化，先复核原意'];
  if(d.want==='实拍')return ['叙事',d.why];
  if(/^(但|可是|不过|说到底|所以[，,]|我自己|我觉得|我认为|我以前|我的|其实我|对我来说)|[?？]$/.test(s.line))
    return ['观点','转折、判断或反问交还本人'];
  if(/比如|举个例子|打个比方|假设|举例|有一回|就跟.+一样/.test(s.line))return ['举例','找出例子中的对象、动作和后果，再决定是否需要画面'];
  if(/原理|机制|分为|原因|导致|意味着/.test(s.line)||p.kind==='科普讲解')return ['科普','核对因果、过程或对照，缺少关系时保留讲述'];
  return ['聊天','保留本人节奏和表情'];
}
const clean=s=>s.line.replace(/[\s，。！？、,.!?]/g,'');
const short=s=>s&&[...s].length<=16;
const countOf=c=>({'一':1,'二':2,'两':2,'三':3,'四':4,'五':5}[c]||Number(c));
const units=/(?<![0-9零一二两三四五六七八九十百千万.点])([一二两三四五1-5])句/;
const rounds=t=>countOf(t.match(/(?<![0-9零一二两三四五六七八九十百千万.点])([一二两三四五1-5])轮/)?.[1]);
function propose(rows,kind){
  const t=rows.map(clean),first=t[0];
  const find=(re,after=0)=>t.findIndex((s,i)=>i>after&&re.test(s));
  const step=(i,op,text,extra)=>({at:rows[i].start,op,text,...extra});
  const long=/(?:写|回|生成|输出|发|给|答|长文|长信).*?((?<![0-9.点])\d{3,5}字|(?<![零一二两三四五六七八九十百千万])[一二两三四五六七八九]百字|一大段|长篇大论|长信|一大篇)/;
  const size=first.match(long)?.[1];
  if(size){
    const cut=find(/短点|短一|精简|缩短|简短|删掉|压缩|少写/);
    const result=t.findIndex((s,i)=>i>=cut&&units.test(s));
    if(cut>0&&result>=cut&&result<=cut+3){
      const label=t[result].match(units)[0];
      const count=countOf(label[0]);
      const items=[step(0,'letter',size,{n:8,title:'原回复'})];
      if(cut<result)items.push(step(cut,'letter',size,{n:8,title:'短一点'}));
      items.push(step(result,'letter',label,{n:count,title:'改短后'}));
      let end=result;
      const reset=find(/换.*(工具|模型|对话|AI)|又是|还是.*字/i,result);
      const repeated=x=>x&&(!/^\d/.test(size)?x.includes(size):x.match(/\d+字/g)?.includes(size));
      if(reset>0&&reset-result<=3&&(repeated(t[reset])||repeated(t[reset+1]))){
        end=repeated(t[reset])?reset:reset+1;
        items.push(step(end,'letter',size,{n:8,title:/换/.test(t[reset])?'换了工具':'又变长了'}));
        if(/又得|从头|重新来/.test(t[end+1]||''))end++;
      }
      return {key:'edit',kind:'举例',title:'回复长度',end,items,question:'能看出长回复缩成'+label+(items.at(-1).n===8?'，随后又变长':'')+'吗？'};
    }
  }
  if(/采访|一问一答|访谈/.test(first)){
    const i=t.findIndex((x,j)=>j>0&&rounds(x)),j=find(/整理|汇总|合成|写成/,i),k=find(/放进|归档|存|收进/,j);
    if(i>0&&j>i){
      const items=[step(0,'talk','问',{to:'答'}),step(i,'rounds','轮',{n:rounds(t[i])}),step(j,'merge','整理记录')];
      if(k>j)items.push(step(k,'file','归档'));
      return {key:'interview',kind:'举例',title:'一问一答',items,end:k>j?k:j,question:'每轮回答有积累吗？汇总后去了哪里？'};
    }
  }
  const storage=/备忘录|文件夹|笔记本|日记本|日志|知识库|资料库/;
  const obj=first.match(storage)?.[0];
  if(obj){
    const change=t.findIndex((x,i)=>i>0&&storage.test(x)&&!x.includes(obj));
    if(change>0)t.length=change;
    const save=find(/存[到进下入]|记下|写入|放进|保存在|补了进去|收进|全在里|都在里|装进/);
    const read=find(/读取|翻阅|取出|看一眼|先进去看|先看|先让它看|读一遍|再读|查阅|先读/);
    if(save>0||read>0){
      const items=[step(0,'file',obj)];
      if(save>0&&(read<0||save<read)){
        const content=t.slice(1,save+1).join('');
        const label=/一页纸/.test(content)?'一页纸':/改了什么|哪些已经定了/.test(content)?'决定和变更':/哪里写得不对/.test(content)?'纠正记录':t[save];
        // 逐条收集口播里已经列出的内容，不能用一个静止文件夹占满数秒。
        for(let j=1;j<save;j++){
          if(/谁|哪些|什么|哪里|怎么|哪天/.test(t[j])&&short(t[j]))items.push(step(j,'entry',t[j]));
          else if(/采访/.test(t[j]))items.push(step(j,'talk','问',{to:'答'}));
        }
        if(!short(label))return;
        items.push(step(save,'save',label));
      }
      if(read>0)items.push(step(read,'read',items.at(-1).op==='save'?items.at(-1).text:'资料'));
      return {key:'archive',kind:'科普',title:obj,items,end:read>0?read:save,question:'看得出资料在哪里、发生了什么变化吗？'};
    }
  }
  if((kind==='科普讲解'||/原料|过滤|提取|加热|冷却|分离|蒸发|吸收|合成|转化|压缩|编码|提纯|结晶/.test(t.slice(0,3).join('')))&&/^先./.test(first)&&/^(再|然后)/.test(t[1]||'')&&/^最后./.test(t[2]||'')){
    const parts=[first.slice(1),t[1].replace(/^(再|然后)/,''),t[2].slice(2)];
    if(parts.every(short))return {key:'process',kind:'科普',title:'过程',end:2,
      items:[step(0,'highlight',parts[0]),step(1,'cause',parts[0],{to:parts[1]}),step(2,'cause',parts[1],{to:parts[2]})],
      question:'每一步都接住了上一步的结果吗？'};
  }
  if((kind==='科普讲解'||/导致|从而/.test(t[1]||''))&&/^因为|^由于/.test(first)&&/^(所以|导致|因此|从而)/.test(t[1]||'')){
    const a=first.slice(2),b=t[1].slice(2);
    if(short(a)&&short(b))return {key:'cause',kind:'科普',title:'因果关系',end:1,
      items:[step(0,'highlight',a),step(1,'cause',a,{to:b})],question:'起因和结果的方向看得明白吗？'};
  }
}
const routes=[{id:'focus',name:'图解主讲 · 真人进退场'},{id:'along',name:'真人主讲 · 上方连续演示'}];
function review(p){
  const rows=p.plan.shots,roles=rows.map(s=>role(s,p)),scenes=[],rejected=[];
  const free=i=>['聊天','科普','举例'].includes(roles[i]?.[0]);
  for(let i=0;i<rows.length;i++){
    const s=rows[i],[kind,why]=roles[i];
    let stop=i;
    while(stop<rows.length&&stop<i+9&&free(stop)&&rows[stop].end-s.start<=600)stop++;
    const beat=stop>i&&propose(rows.slice(i,stop),p.kind);
    if(beat){
      const last=rows[i+beat.end],end=last.end;
      const settled=beat.items.every((v,j)=>(beat.items[j+1]?.at??end)-v.at>=18);
      const prefer=end-s.start<120||beat.key==='cause'||beat.key==='process'?'along':'focus';
      if(settled&&end-s.start>=60){
        const span={...beat,first:s.id,last:last.id,start:s.start,end};
        const ready={...span,layout:'board'};
        const {details}=story.prepare(ready,{at:f=>f,need});
        const tail=require('../effects/presenter.cjs').returnSpan(ready);
        if(!tail)rejected.push({first:s.id,why:'落点时间短，淘汰提前回场，改用段尾切回'});

        scenes.push({...span,prefer,why:cases[beat.key],warnings:details.warnings,
          host:prefer==='focus'?'真人缩小 → 退出 → '+(tail?'回到本人':'段尾切回'):'本人主讲，图解在上方推进'});
        i+=beat.end;continue;
      }
      rejected.push({first:s.id,why:'动作过密，先合并动作或保留真人'});
    }
    const prev=scenes.at(-1);
    if(prev&&!prev.items&&prev.kind===kind&&prev.why===why){prev.last=s.id;prev.end=s.end}
    else scenes.push({kind,why,first:s.id,last:s.id,start:s.start,end:s.end,host:
      ['实测','教程'].includes(kind)?'让出操作区，核对真实素材':kind==='已编排'?'保留现场安排':'本人主讲'});
  }
  const any=scenes.some(x=>x.items);
  if(!any)rejected.push({why:'没有未编排且能讲清变化的连续段，不强塞动效'});
  for(const l of p.plan.layers){
    if(l.type==='story'&&l.items?.every(v=>v.op==='highlight'))
      rejected.push({first:l.owner,why:'整段只有文字高亮，请核对能否看懂变化，已编排层保持不动'});
  }
  return {scenes,routes:any?routes:[],rejected,avoid:cases.decoration};
}
function compose(p,route='auto',first){
  const report=review(p);
  need(report.routes.length&&(route==='auto'||report.routes.some(r=>r.id===route)),'该方案不可用或当前没有可编排的段落');
  const beats=report.scenes.filter(s=>s.items&&(!first||s.first===first));
  need(beats.length,'找不到可用的段落');
  const draft=structuredClone(p);
  for(const b of beats){
    const full=(route==='auto'?b.prefer:route)==='focus';
    draft.plan.layers.push({owner:b.first,type:'story',start:b.start,end:b.end,inFrame:b.start,outFrame:b.end,
      items:b.items,layout:full?'board':'host',...(full?{title:b.title,presenter:p.plan.matte?'cutout':'window'}:{})});
  }
  return draft;
}
module.exports={review,compose};
