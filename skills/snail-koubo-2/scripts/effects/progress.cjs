'use strict';
const {prepare,label,box,index,ease}=require('./sequence.cjs');
function render({g,shot:s,theme:t,frame:f}){
  const n=s.items.length,k=index(s,f),w=944/n;
  box(g,44,65,992,138,30,'#0c101aeb');
  s.items.forEach(({at,text},i)=>{
    const x=68+w*i;
    label(g,t.font,41,text,w-24,x+w/2,121,i===k?'#ffffff':'#a1a7b7','center');
    box(g,x+6,168,w-12,9,4,'#ffffff30');
    if(i<=k)box(g,x+6,168,(w-12)*ease((f-at+1)/9),9,4,t.accent);
  });
}
module.exports={name:'流程进度',kind:'layer',prepare,render};
