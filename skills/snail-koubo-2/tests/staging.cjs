'use strict';
const assert=require('node:assert/strict');
const {create,validate}=require('../scripts/studio/board.cjs');
const {review,compose}=require('../scripts/studio/staging.cjs');
const draft=(script,kind)=>create({script,kind});
const sample=draft('比如一封邮件\n助手写了 400 字\n内容过长\n请精简一下\n最后变成两句\n我读完了\n换个模型，又是 400 字\n又得修改\n我觉得可以换个方法');
const before=JSON.stringify(sample);
const r=review(sample),beat=r.scenes.find(x=>x.key==='edit');
assert.deepEqual(beat.items.map(x=>x.n),[8,8,2,8]);
assert.equal(beat.first,'S002');assert.equal(beat.last,'S008');
assert.deepEqual(r.routes.map(x=>x.id),['focus','along']);
assert(r.avoid.includes('重复口播'));assert(beat.question.includes('两句'));
const a=compose(sample,'focus'),b=compose(sample,'along');
assert.equal(a.plan.layers[0].presenter,'window');
assert.equal(b.plan.layers[0].layout,'host');
assert.equal(JSON.stringify(sample),before);
assert.equal(review(a).routes.length,0);
assert.throws(()=>compose(a,'focus'));assert.throws(()=>compose(sample,'other'));
validate(a);validate(b);
assert(review(draft('它回了一大段\n我让它精简一下\n最后只剩一句话')).scenes.some(x=>x.key==='edit'));
assert(!review(draft('我写了三百字\n明天要去见朋友\n两句话也没聊')).routes.length);
assert(!review(draft('今天挺开心的\n你说是不是？\n我觉得挺值的')).routes.length);
assert(review(draft('我让它采访我\n它问我答\n前后聊了三轮\n整理好\n就放进去了')).scenes.some(x=>x.items?.some(v=>v.n===3)));
assert(review(draft('因为空气受热\n所以体积变大','科普讲解')).scenes.some(x=>x.key==='cause'));
assert(!review(draft('因为我很累\n所以打算休息')).routes.length);
const keep=structuredClone(sample);
keep.plan.shots[3].want='保留';assert(!review(keep).routes.length);
const screen=draft('点击设置\n实测结果出来了\n我觉得挺好的','实操教程');
assert.deepEqual(review(screen).scenes.map(x=>x.kind),['教程','实测','观点']);
assert(!review(screen).routes.length);
const mixed=draft('先存进手机备忘录\n第一条日志就有了\n把这些放进一个文件夹里\n让它每次干活前先看一眼');
assert.equal(review(mixed).scenes.find(s=>s.key==='archive').items[0].text,'文件夹');
assert(!review(draft('它写了300字\n我让它短一点\t保留原画面\n只剩两句')).routes.length);
assert(review(draft('先过滤杂质\n再加热原液\n最后冷却结晶')).scenes.some(s=>s.key==='process'));
for(const script of [
 '我让它采访我\n一共聊了十五轮\n整理结果','我让它采访我\n一共聊了13轮\n整理结果',
 '它回了300字\n我说短一点\n最后只剩12句','它回了300字\n我说短一点\n最后只剩十二句',
 '新建一个文件夹\n不要存进去\n先读取里面的文件','先选文件\n再选目标目录\n最后点确定',
 '先喝杯水\n再去散个步\n最后回家睡觉','把材料放进文件夹\n再存进另一个文件夹',
 '它回了300字\n我没让它短一点\n只剩两句','我让它采访我\n一共聊了八轮\n整理结果'
])assert(!review(draft(script)).routes.length,script);
const {pose}=require('../scripts/effects/presenter.cjs');
assert.equal(beat.items.find(x=>x.text==='两句').at,sample.plan.shots[4].start);
assert.equal(pose({start:0,end:130,items:[{at:0,duration:18},{at:103,duration:16}]},124).exit,1);
const list=review(draft('电脑里面的文件夹\n我是谁\n手里有哪些事\n哪天做过什么决定\n全在里面'));
assert(list.scenes[0].items.some(x=>x.text==='我是谁'));
const {missing}=require('../scripts/studio/board.cjs');
const mask=structuredClone(sample);mask.plan.matte='/does-not-exist/%06d.png';
const cutout=compose(mask);
assert.equal(cutout.plan.layers[0].presenter,'cutout');
assert(missing(cutout).some(x=>x.why.includes('遮罩')));
for(const patch of [{presenter:'invalid'},{layout:'host',presenter:'window'},{end:12},{items:[{op:'letter',text:'信',at:beat.start,n:9}]}]){
 const bad=structuredClone(a);Object.assign(bad.plan.layers[0],patch);assert.throws(()=>validate(bad));
}
const openNote=structuredClone(sample);openNote.notes.push({sid:'S004',text:'原画'});
assert(!review(openNote).routes.length);
const near=review(draft('它写了300字\n要求精简\n只剩两句\n换模型又写1300字'));
assert.equal(near.scenes[0].items.at(-1).n,2);
const brief=draft('先过滤杂质\n再冷却原液\n最后形成结晶');
assert.equal(compose(brief).plan.layers[0].layout,'host');
const tooFast=structuredClone(brief);tooFast.plan.shots[1].start=8;
assert(review(tooFast).rejected.some(s=>s.why.includes('过密')));
const single=structuredClone(sample);
single.plan.layers.push({type:'story',items:[{op:'highlight',text:'短一点',at:beat.start}],start:beat.start,end:beat.end});
assert(review(single).rejected.some(s=>s.why.includes('高亮')));
console.log('通过段落、否定和数字边界、退场、变式、证据、聊天、已有编排保护与弱方案预检');
