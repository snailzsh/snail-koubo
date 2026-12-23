'use strict';
const {Path2D}=require('@napi-rs/canvas');
const {fit}=require('../drawing.cjs');
const names={talk:'一问一答',rounds:'逐轮积累',merge:'合成一页',file:'资料归档',read:'取出资料',prompt:'提示位置',
  warn:'标出问题',type:'打字',strike:'划去错误',save:'保存规则',use:'取用结果',
  split:'拆分关系',cause:'因果关系',compare:'并列对照',highlight:'标重点',check:'确认结果',count:'数字增长',letter:'信纸改写',entry:'逐项记录'};
function prepare(s,{at,need}){
  const label=t=>typeof t==='string'&&t.trim()&&!/[\r\n\t]/.test(t)&&[...t].length<=16;
  need(['host','board'].includes(s.layout??'host'),'连续动效布局需 host 或 board');
  need(Array.isArray(s.items)&&s.items.length,'连续动效需要动作');
  if(s.title!==undefined)need(label(s.title),'图解标题应为单行短语');
  if(s.presenter!==undefined)need(['window','cutout'].includes(s.presenter)&&s.layout==='board'&&s.end-s.start>=60,
    '人物进退场需要全屏图解、window 或 cutout，且至少两秒');
  const marks=s.items.map(v=>at(v?.at));
  if(s.layout==='board')need(marks[0]===s.start,'全屏图解首动作要覆盖首帧');
  let file,prev;
  const warnings=[];
  s.items=s.items.map((v,i)=>{
    const a=marks[i],b=marks[i+1]??s.end;
    need(a>=s.start&&b-a>=6&&b<=s.end,'动作应按时间递增，每步至少 6 帧');
    need(typeof v.op==='string'&&Object.hasOwn(names,v.op)&&label(v.text),'动作类型或内容无效');
    if(['talk','cause','compare','use'].includes(v.op))need(label(v.to),'请补全对应对象 to');
    if(v.to!==undefined||v.title!==undefined)need([v.to,v.title].every(t=>t===undefined||label(t)),'附加文字应为单行短语');
    if(v.op==='rounds'||v.op==='count')need(Number.isSafeInteger(v.n)&&v.n>0&&v.n<=(v.op==='rounds'?5:999999),'轮次为 1–5，计数为正整数且至多六位');
    if(v.op==='letter')need(Number.isInteger(v.n)&&v.n>=1&&v.n<=8,'信纸示意行数为 1–8');
    if(v.op==='split')need(Array.isArray(v.parts)&&v.parts.length>=2&&v.parts.length<=4&&v.parts.every(label),'拆分需要 2–4 个短语');
    if(['read','save','use','warn','prompt','entry'].includes(v.op))need(file,'先交代归档对象再使用');
    if(v.op==='strike')need(prev?.op==='type'&&prev.text===v.text,'需划去上一步打出的原文');
    if(v.op==='file')file=v.text;
    const pause=v.op==='save'?Math.min(18,Math.floor((b-a)*.5)):0;
    const duration=pause+Math.min(v.op==='rounds'?v.n*8:18,Math.floor((b-a-pause)*.62));
    if(['file','save','use','check','merge','count'].includes(v.op)&&b-a-duration<15)
      warnings.push(names[v.op]+'在第 '+a+' 帧后停留不足半秒，复核可读性');
    prev=v;
    return {...v,at:a,end:b,duration,pause,file};
  });
  return {baseFrame:!!s.presenter,matte:s.presenter==='cutout',details:{actions:s.items.map(v=>({frame:v.at,action:names[v.op],text:v.text,settled:v.at+v.duration})),warnings}};
}
function render(ctx){
 const {g,frame:f,shot,theme}=ctx;
 const i=shot.items.findLastIndex(v=>v.at<=f);
 if(i<0)return;
 const item=shot.items[i],prev=shot.items[i-1],next=shot.items[i+1];
 const {op,text,to,n,file,at:start,duration}=item;
 const board=shot.layout==='board';
 const ink='#192736',white='#fffaf1',gold=theme.accent,sea=theme.success;
const mix=(a,b,v)=>a+(b-a)*v,cl=x=>Math.min(1,Math.max(x,0)),lin=(a,b)=>cl((f-a)/(b-a));
const sm=(a,b)=>{let x=lin(a,b);return x*x*(3-2*x)};
const pop=(a,b)=>{let x=lin(a,b)-1;return 1+2.33*x*x*x+1.33*x*x};
const rad=d=>d*Math.PI/180;
function at(x,y,s,a,alpha,fn){if(s<.002||alpha<.001)return;g.save();g.translate(x,y);g.scale(s,s);g.rotate(rad(a));g.globalAlpha*=cl(alpha);fn();g.restore()}
function shadow(y=9,b=22,c='#090b1890'){g.shadowColor=c;g.shadowOffsetY=y;g.shadowBlur=b}
function flat(){g.shadowBlur=g.shadowOffsetY=0;g.shadowColor='transparent'}
function grad(y,end,...cols){const gr=g.createLinearGradient(0,y,0,end);cols.forEach((c,i)=>gr.addColorStop(i/(cols.length-1),c));return gr}
function form(p,c,b,w=2){if(c){g.fillStyle=c;g.fill(p)}if(b){g.strokeStyle=b;g.lineWidth=w;g.stroke(p)}}
function box(x,y,w,h,r,c,b,l){let p=new Path2D();p.roundRect(x,y,w,h,r);form(p,c,b,l)}
function circ(x,y,r,c,b,w){let p=new Path2D();p.arc(x,y,r,0,Math.PI*2);form(p,c,b,w)}
function pathD(p,c,b,w){form(new Path2D(p),c,b,w)}
function line(x1,y1,x2,y2,w,c){g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.strokeStyle=c;g.lineWidth=w;g.stroke()}
function typ(s,x,y,size,color,max=340,anchor='center'){
 fit(g,theme.headingFont||theme.font,size,s,max);
 g.fillStyle=color;g.textAlign=anchor;g.textBaseline='middle';g.fillText(s,x,y)
}
function shine(x,y,s,c){at(x,y,s,0,1,()=>pathD('M0 -28 Q4 -4 25 0 Q4 4 0 28 Q-4 4 -25 0 Q-4 -4 0 -28Z',c))}
function tick(x,y,v,s=1){at(x,y,s,0,v,()=>{circ(0,0,33,sea,'#d0fff4',3);const a=cl(v*2.9),b=cl((v-.32)/.68);line(-15,0,-15+10*a,10*a,7,'#125046');if(b>0)line(-5,10,-5+21*b,10-23*b,7,'#125046')})}
function wave(x,y,count,s,p,c,mag=1){
 for(let i=0;i<count;i++){
  const t=i/(count-1),a=Math.sin(Math.PI*t)**.65;
  const anim=Math.abs(.62*Math.sin(f*.26+i*.72)+.36*Math.sin(f*.43-i*.94));
  const h=4*s+mag*(9+anim*35)*a*s*(.26+.74*p);
  line(x+(i-(count-1)*.5)*14*s,y-h,x+(i-(count-1)*.5)*14*s,y+h,7*s,c)
 }
}
function mic(){
 shadow(12,28,'#0a0e15aa');circ(0,-16,142,'#182a38','#798487',3);flat();
 circ(0,-16,129,null,'#efcc7a77',2);
 const bob=3*Math.sin(f*.18);at(0,bob-8,1,0,1,()=>{
  line(0,49,0,85,14,gold);line(-35,85,35,85,13,gold)
  pathD('M-72 -16 L-72 -7 C-72 82 72 82 72 -7 L72 -16',null,'#f7ca6c',13)
  box(-49,-111,98,145,49,grad(-112,37,'#fff4cc',gold,'#e59434'),'#ffebbb',3)
  for(let i=0;i<5;i++){const y=-79+i*17;const a=i===0?26:31;line(-a,y,a,y,7,'#5e451f')}
  circ(0,12,7,'#344555');circ(0,11,4,sea)
 })
 shine(116,-130,.98+.22*Math.sin(f*.25),gold);shine(144,-92,.41,white)
}
function clip(x,y,s=1){
 at(x,y,s,10,1,()=>{pathD('M-12 49 V-16 Q-12 -35 4 -35 Q21 -35 21 -15 V44 Q21 70 -2 70 Q-23 70 -23 49 V1',null,'#9c6b27',10);pathD('M-12 49 V-16 Q-12 -35 4 -35 Q21 -35 21 -15 V44 Q21 70 -2 70 Q-23 70 -23 49 V1',null,'#f4cb6d',6)})
}
function corner(w,h,bg=white){
 const x=w/2,y=h/2;
 shadow(13,23,'#07101c62');
 pathD(`M${-x+22} ${-y} H${x-63} L${x} ${-y+63} V${y-22} q0 22 -22 22 H${-x+22} q-22 0 -22 -22 V${-y+22} q0 -22 22 -22Z`,bg,'#ffffffce',3);flat()
 pathD(`M${x-63} ${-y} L${x} ${-y+63} H${x-42} q-21 0 -21 -21Z`,'#decfae')
}
function back(){
 shadow(10,25,'#080e1e77')
 pathD('M-223 125 L-223 -103 Q-223 -138 -189 -138 H-60 Q-44 -138 -32 -124 L-12 -102 H193 Q223 -102 223 -72 L223 125Z',grad(-141,120,gold,'#cb791d'),'#ffe3a3',4);flat()
 for(let i=0;i<2;i++)at(0,0,1,i?2:-3,1,()=>box(-203,-80+i*8,406,169,18,i?'#fff8dd':'#f6d9a1'))
}
function front(s){
 const k=s*31;shadow(7,15,'#7a411743');
 pathD(`M-222 111 L${-232-k} -14 Q${-236-k} -51 ${-200-k} -51 H${200+k} Q${236+k} -51 ${232+k} -14 L222 111 Q219 140 184 140 H-184 Q-219 140 -222 111Z`,grad(-54,139,'#ffe69f',gold,'#f3ab38'),'#ffeca7',4);flat()
 line(-196-k,-40,196+k,-40,4,'#fff4ccaa')
 typ(file,0,38,61,ink,382);box(-38,97,76,6,3,'#b17222')
}
const t=sm(start,start+duration),grow=pop(start-1,start+duration),age=f-start;
const gone=next?sm(item.end-7,item.end):0;
const flight=u=>-115*Math.sin(Math.PI*u);
function page(title){
 corner(386,256);clip(-121,-119,.77)
 typ(title,0,-40,53,ink,306)
 for(let j=0;j<2;j++)box(-145,23+40*j,j?214:282,13,6,j?'#ccd4d3':'#97abb9')
}
function notes(total,unit,fold=0){
 const index=op==='rounds'?Math.min(total,1+Math.floor(age*total/duration)):total;
 at(-246,0,1,0,1-fold,()=>{
  circ(0,0,149,'#101e2bcc','#ffffff37',3);
  for(let j=0;j<total;j++){
   const p=new Path2D(),a=360/total;
   p.arc(0,0,147,rad(-87+j*a),rad(-87+j*a+a-8));form(p,null,j<index?gold:'#ffffff30',13)
  }
  typ(String(index),-27,-6,172,gold,128);typ(unit,77,26,48,white,92)
 })
 for(let j=0;j<total;j++){
  const a=start+duration*j/total;
  const q=op==='rounds'?pop(a-1,a+8):1;
  at(mix(176+(1-q)*120,0,fold),mix((j-(total-1)/2)*92,0,fold),1-.12*fold,mix(-3,0,fold),q*(1-fold**3),()=>{
   shadow(6,14);box(-181,-42,362,84,18,white);flat();
   box(-168,-29,74,58,11,j%2?sea:gold);typ('0'+(j+1),-131,0,36,ink)
   wave(27,0,16,.82,j===index-1?.9:.13,ink,.66);circ(151,0,9,'#528f7b')
  })
 }
}
function badge(x,y,label,bg,w=378){
 at(x,y,1,0,1,()=>{shadow();box(-w/2,-58,w,116,23,bg,'#ffffffaa',2);flat();typ(label,0,0,53,ink,w-42)})
}
function dialogue(label,x,live,color,k){
 at(x,-14-15*live,k*(1+.06*live),x<0?-4:4,k,()=>{
  shadow();box(-128,-63,256,122,39,color,'#ffffffaa',3);flat()
  const d=Math.sign(x);
  pathD('M'+(-d*42)+' 53 l'+(-d*44)+' 35 l'+(d*14)+' -35Z',color)
  typ(label,0,0,55,ink,218);wave(0,122,13,.83,live,color)
 })
}
function stage(){
 if(op==='letter'){
  const widths=[530,470,510,394,475,540,445,320];
  const before=prev?.op==='letter'?prev.n:0;
  const reducing=n<before;
  const progress=reducing?sm(start+duration*.45,start+duration):t;
  const lines=mix(before,n,progress),height=205+lines*50;
  const top=-height/2;
  corner(702,height);clip(-275,top+8,.86);
  typ(text,0,top+82,68,ink,530);
  for(let j=0;j<Math.max(n,before);j++){
   const u=cl(lines-j);
   if(!u)continue;
   const len=widths[j]*u,y=top+153+50*j;
   box(-269,y,len,17,8,j<n&&n<6?'#28877a':'#849ba9');
   if(before===n&&next?.op==='letter'&&next.n<n&&j>=next.n)
    line(-279,y+14,-279+(len+20)*sm(start+j,start+j+duration),y,7,'#d95841');
   if(reducing&&j>=n)line(-279,y+14,-279+(len+20)*(shot.items[i-2]?.n===before?1:sm(start,start+.45*duration)),y,7,'#d95841');
  }
  if(age<duration||age%30<16){
   const j=Math.max(0,Math.ceil(lines)-1),x=-262+widths[j]*cl(lines-j);
   line(x,top+147+50*j,x,top+177+50*j,5,ink)
  }
 }else if(op==='entry'||op==='save'&&prev?.op==='entry'){
  const entries=[];
  for(let j=op==='entry'?i:i-1;j>=0&&shot.items[j].op==='entry'&&entries.length<4;j--)entries.unshift(shot.items[j]);
  const fold=op==='save'?sm(start,start+Math.min(duration,18)):0;
  const x=-250*(1-fold);
  at(x,30,.85+.15*fold,0,1,back);
  entries.forEach((v,j)=>{
    const y=(j-(entries.length-1)/2)*111;
    const u=sm(v.at-1,v.at+10);
    at(mix(229+62*(1-u),x,fold),mix(y,30,fold),1-.38*fold,0,u*(1-fold**4),()=>{
      shadow(5,10);box(-224,-45,448,90,18,white);flat();
      box(-207,-27,11,54,5,j%2?gold:sea);typ(v.text,9,0,44,ink,374)
    })
  });
  at(x,30,.85+.15*fold,0,1,()=>front(Math.sin(Math.PI*fold)));
  if(op==='save')tick(182,112,sm(start+12,start+21),1.36)
 }else if(op==='talk'){
  const speak=sm(start+duration,start+duration*1.5)-sm(start+(item.end-start)*.6,start+(item.end-start)*.77);
  at(0,-20*gone,1-.24*gone,0,1-gone,()=>{
   dialogue(text,-302,speak,gold,grow);dialogue(to,302,1-speak,sea,pop(start+duration*.55,start+duration*1.6));
   at(0,0,1,5-10*speak,1,mic)
  })
 }else if(op==='rounds')notes(n,text);
 else if(op==='merge'){
  if(prev?.op==='rounds')notes(prev.n,prev.text,t)
  at(0,-48*t,.84+.16*t,-4*t,t,()=>page(text))
 }else if(['split','cause','compare'].includes(op)){
  const parts=op==='split'?item.parts:[to],target=op==='compare';
  const pitch=132;
  parts.forEach((part,j)=>{
   const y=(j-(parts.length-1)/2)*pitch;
   const u=sm(start+j*duration/parts.length,start+(j+1)*duration/parts.length);
   if(!target){
    const x=mix(-60,57,u);
    line(-60,0,x,y*u,6,gold);
    if(u>.9){line(x-15,y-13,x,y,5,gold);line(x-15,y+13,x,y,5,gold)}
   }
   at(267+35*(1-u),y,u,0,u,()=>badge(0,0,part,sea))
  })
  badge(-267,0,text,gold);
  if(target)typ('VS',0,0,42,theme.text,90)
 }else if(op==='check'||op==='highlight'||op==='count'){
  const label=op==='count'?String(Math.round(n*t))+text:text;
  at(0,0,.94+.06*grow,0,cl(age/4),()=>{
   typ(label,op==='check'?-48:0,-8,112,theme.text,708);
   if(op==='check')tick(387,-8,t,1.6);
   else line(-348,79,mix(-348,348,t),74,12,gold)
  })
 }else{
  // 文件夹是同一物件。纸张从后板和封面之间进出，单帧预览由时间直接求姿态。
  const compact=v=>['type','strike','read','use','prompt'].includes(v?.op);
  const side=mix(+compact(prev),+compact(item),t);
  const x=-255*side,y=54-25*side+(op==='file'?130*(1-t):0),s=(1-.18*side)*(op==='file'?grow:1);
  const folder=fn=>{if(file)at(x,y,s,-2,1,fn)};
  folder(back);
  if(op==='prompt')typ(text,-255,-175,51,theme.text,418)
  if(op==='file'||op==='save'){
   const a=op==='file'?(prev?.op==='merge'?prev.text:to):text;
   const u=sm(start+(item.pause||duration*.32),start+duration);
   if(a)at(x,mix(op==='save'?-104:-48,82,u),1-.45*u,-4+4*u,(1-u**4)*(op==='save'?cl(age/4):1),()=>page(a));
  }
  if(op==='use'||op==='read'){
   at(218,0,grow,0,t,()=>{
    shadow();box(-222,-145,444,290,32,'#203541','#88a9a8',3);flat();
    if(t>.9){typ(to||'读取',-57,-78,53,white,246);typ('示意',144,-78,33,'#bbd1d4',77)}
    box(-191,-16,382,114,18,'#0d212c','#618386',2)
   })
   const u=sm(start+duration*.26,start+duration);
   at(mix(x,218,u),38+flight(u),.62+.38*u,-13*Math.sin(Math.PI*u),u,()=>{
    box(-185,-49,370,98,20,sea);typ(text,-29,0,50,ink,284);tick(141,0,u,.95)
   })
  }
  if(op==='type'||op==='strike'){
   const w=file?460:710;
   const strike=op==='strike';
   const u=strike?1:t;
   at(file?mix(-210,206,u):0,16*(1-u),.55+.45*u,2*u,u,()=>{
    corner(w,295);clip(62-w/2,-141,.78)
    typ(item.title||prev?.title||'',0,-79,38,ink,w-96)
    const chars=[...text],shown=chars.slice(0,Math.ceil(chars.length*u)).join('');
    fit(g,theme.headingFont||theme.font,65,text,w-72);g.fillStyle=ink;g.textAlign='left';g.textBaseline='middle';g.fillText(shown,34-w/2,4);
    box(36-w/2,78,w*.67,14,7,'#afbec2')
    if(strike){line(26-w/2,30,26-w/2+(w-52)*t,30-54*t,10,'#e86240');
     at(w/2-51,83,grow,-7,t,()=>{circ(0,0,41,'#ef7050');line(-14,-14,14,14,8,white);line(-14,14,14,-14,8,white)})}
   })
  }
  folder(()=>{
   front(Math.sin(Math.PI*t));
   if(op==='file'||op==='save'){
    tick(195,104,sm(start+duration-3,start+duration+5),1.42);
    shine(262,-146,Math.sin(Math.PI*lin(start+duration-4,start+duration+10)),white)
   }
   if(op==='warn'){
    at(184,76,grow,8,1,()=>{circ(0,0,52,'#fb7958','#ffe5ce',4);typ('!',0,0,72,ink)});
    typ(text,0,-206,56,theme.text,565)
   }
  })
 }
}
g.lineJoin='round';g.lineCap='round';
if(board){
 g.fillStyle=theme.background;g.fillRect(0,0,1080,1920)
 if(op==='letter'&&item.title)typ(item.title,540,326,84,theme.heading,880)
 else if(shot.title)typ(shot.title,540,326,84,theme.heading,880)
}else{
 g.fillStyle=grad(0,868,theme.background+'f5',theme.background+'cc',theme.background+'91',theme.background+'00')
 g.fillRect(0,0,1080,870)
}
const paper=op==='letter';
const center=board?(shot.presenter?760:852):(paper?299:341);
const zoom=board?(paper&&shot.presenter ? .91 : 1):(paper ? .68 : .953);
at(540,center,zoom,0,1,stage)
if(shot.presenter)require('./presenter.cjs').present(ctx)
}
module.exports={name:'连续动效',kind:'layer',styleKeys:['layout'],prepare,render,names};
