'use strict';
const {fit,ease}=require('../drawing.cjs');
function prepare(s,{need,at}){
  need(Array.isArray(s.items)&&s.items.length>0&&s.items.length<=5,'需要 1 至 5 条内容');
  let last=s.start-1;
  s.items=s.items.map(v=>{
    const f=at(v.at);
    need(f>last&&f<s.end&&typeof v.text==='string'&&v.text.trim()&&
      !/[\r\n]/.test(v.text)&&[...v.text].length<=(s.type==='progress'?6:16),'检查逐项文字或出场顺序');
    last=f;return {at:f,text:v.text};
  });
}
function label(g,font,size,text,w,x,y,color,align='left'){
  fit(g,font,size,text,w);g.fillStyle=color;g.textBaseline='middle';g.textAlign=align;g.fillText(text,x,y);
}
function box(g,x,y,w,h,r,color){
  g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
}
const index=(shot,frame)=>shot.items.findLastIndex(v=>v.at<=frame);
module.exports={prepare,label,box,index,ease};
