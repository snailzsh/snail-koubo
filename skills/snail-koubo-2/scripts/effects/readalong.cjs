'use strict';
const {prepare,label,box,index,ease}=require('./sequence.cjs');
function render({g,shot:s,theme:t,frame:f,layout}){
  const k=index(s,f);
  if(k<0)return;
  if(layout?.readalongBottom)g.translate(0,layout.readalongBottom-265-52-s.items.length*107);
  box(g,64,265,952,52+s.items.length*107,32,'#0e111aed');
  s.items.forEach(({at,text},i)=>{
    const y=342+107*i;
    if(k===i)box(g,85,y-46,910*ease((f-at+1)/8),92,19,t.accent+'50');
    label(g,t.font,54,text,830,121,y,i===k?'#ffffff':'#a1a7b7');
  });
}
module.exports={name:'逐行高亮',kind:'layer',prepare,render};
