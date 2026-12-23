'use strict';
const assert=require('node:assert/strict');
const {mkdtempSync,writeFileSync}=require('node:fs');
const {tmpdir}=require('node:os'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const story=require('../scripts/effects/story.cjs'),inset=require('../scripts/effects/clip-window.cjs');
const {resolver,need}=require('../scripts/plan.cjs'),{presets}=require('../scripts/styles.cjs');
const {picks}=require('../scripts/studio/broll.cjs');
const {direct}=require('../scripts/studio/direct.cjs'),{create}=require('../scripts/studio/board.cjs');
const {read}=require('../scripts/common.cjs');
const at=resolver([['任务',0],['整理',1],['保存',2]]);
const layer=(items,end=120)=>({type:'story',start:0,end,items});
const prepare=s=>story.prepare(s,{need,at});
const file={op:'file',text:'待办',at:{word:'任务'}};
const keep={op:'save',text:'客户回访',at:{word:'整理'}};
const use={op:'use',to:'明天',text:'提醒我',at:{word:'保存'}};
const s=layer([file,keep,use]);
const {details}=prepare(s);
assert.deepEqual(details.actions.map(x=>x.frame),[0,30,60]);
assert.equal(s.items[2].file,'待办');
assert(s.items[1].pause>=15,'可读的规则纸张要有停留');
assert(prepare(layer([file],11)).details.warnings.length);
for(const items of [[],[keep],[{...file,op:'strike'}],[{...file,op:'split',parts:['项']}],[{...file,op:'talk'}],
 [file,{...use,at:3}],[{...file,op:'rounds',n:6}],[{...file,op:'unknown'}],[{...file,at:{word:'未出现'}}],[{...file,text:'\n'}]])
 assert.throws(()=>prepare(layer(items)));
assert.throws(()=>inset.prepare({source:'demo.mp4',role:'演示',crop:[.5,.5,.9,.9]},{need}));
assert.throws(()=>inset.prepare({},{need}));
const canvas=createCanvas(1080,1920),g=canvas.getContext('2d');
const draw=(shot,frame,theme)=>{
 g.clearRect(0,0,1080,1920);g.save();story.render({shot,frame,theme,g});g.restore();
 return canvas.toBuffer('image/png');
};
const first=draw(s,82,presets.blue);
draw(s,40,presets.desk);
assert(first.equals(draw(s,82,presets.blue)));
assert(!first.equals(draw(s,82,presets.desk)));
const steps=[['talk','我问','它答'],['rounds','轮'],['merge','客户需求'],['file','客户'],['warn','分类错了'],
 ['type','昨天'],['strike','昨天'],['prompt','举例'],['save','明天'],['read','提醒'],['use','回访','日历'],
 ['split','清单'],['cause','迟到','误车'],['compare','早上','下午'],['highlight','重要'],['count','条'],['letter','三句话'],['entry','第一次修改'],['check','完成']];
assert.deepEqual(steps.map(v=>v[0]).sort(),Object.keys(story.names).sort());
for(const [op,text,to] of steps){
 const x={op,text,to,at:60};
 if(op==='split')x.parts=['今天','明天'];
 if(['rounds','count','letter'].includes(op))x.n=3;
 const test=layer([file,{op:'type',at:30,text:'昨天'},x]);
 prepare(test);
 assert(!draw(test,61,presets.desk).equals(draw(test,86,presets.desk)),op);
}
const tmp=mkdtempSync(path.join(tmpdir(),'story-')),dest=f=>path.join(tmp,f);
const p=create({script:'今天我说个笑话\n明天再讲'});
writeFileSync(dest('v000001.json'),JSON.stringify(p));
const add={version:1,changes:[{id:'S001',addLayers:[{type:'story',through:'S002',items:[{op:'check',text:'整理完毕',at:0}]}]}]};
writeFileSync(dest('add.json'),JSON.stringify(add));
direct(tmp,dest('add.json'));
const q=read(dest('v000002.json'));
assert.equal(q.plan.layers[0].end,q.frames);
assert.deepEqual(p.plan.shots,q.plan.shots);
assert(picks(q,[]).every(r=>r.story&&r.keep));
console.log('通过跨镜动作、锚点、主题、随机访问、19 种动作、非法输入、保留已有分镜');
