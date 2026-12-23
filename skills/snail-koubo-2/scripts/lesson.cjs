'use strict';
const {need,read,local}=require('./common.cjs');
const {readCapture}=require('./capture.cjs');
const {probe}=require('./frames.cjs');
const {resolver,loadMaster,plan}=require('./plan.cjs');
const fs=require('node:fs'),path=require('node:path');

// 将实录事件对齐到原话，保留素材连续时间，不插帧移动按钮或替换实录结果。
function lesson(file,out){
  const cfg=read(file),src=p=>local(path.dirname(path.resolve(file)),p);
  const handoff=src(cfg.handoff),master=loadMaster(handoff),at=resolver(master.words);
  const result={handoff,preset:cfg.preset??'blue',theme:cfg.theme,shots:[],layers:[]};
  need(Array.isArray(cfg.steps)&&cfg.steps.length,'请给出教程步骤');
  let end=0;
  const steps=cfg.steps.map((s,i)=>{
    const a=at(s.start),b=at(s.end),anchor=at(s.at);
    need(a>=end&&a<=anchor&&anchor<b&&b<=master.frames,'步骤越界或重叠');
    need(['实录','演示'].includes(s.role)&&typeof s.title==='string'&&s.title.trim(),'请给步骤标题和素材性质');
    need(!s.proof||s.role==='实录','实测需要真实画面');
    const capture=src(s.capture),record=readCapture(capture,30,need);
    const p=Number.isInteger(s.event)&&record.focus[s.event-1];
    need(p&&(p.click||p.drag==='start'),'请指定录屏中的点击或拖动起点，事件序号从 1 起');
    const sourceIn=p.at-(anchor-a),limit=sourceIn+b-a;
    need(sourceIn>=0&&limit<=Math.round(probe(record.source).duration*30),'录屏缺少动作之前或之后的画面');
    const done=p.drag?record.focus.slice(s.event).find(x=>x.drag==='end'):p;
    need(sourceIn<p.at&&done&&done.at+1<limit,'步骤需展示操作前和结果');
    end=b;
    result.shots.push({type:'screen',start:a,end:b,capture,title:s.title,sourceIn,role:s.role,...(s.proof?{proof:true,want:'真实结果'}:{})});
    return {step:i+1,at:anchor,sourceIn,remaining:limit-done.at-1};
  });
  need(out&&out.endsWith('.json')&&!fs.existsSync(out),'请选择新的分镜 JSON');
  fs.writeFileSync(out,JSON.stringify(result,null,2),{flag:'wx'});
  plan(path.resolve(out));
  return {steps,plan:path.resolve(out),review:steps.filter(s=>s.remaining<15).map(s=>s.step)};
}
module.exports={lesson};
