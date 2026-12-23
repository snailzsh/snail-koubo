'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {article,narrate,angles}=require('../scripts/article.cjs');
const {lesson}=require('../scripts/lesson.cjs');
const {plan}=require('../scripts/plan.cjs');
const {probe}=require('../scripts/frames.cjs');
const {create}=require('../scripts/studio/board.cjs');
const {read}=require('../scripts/common.cjs');
const {stems}=require('../scripts/stems.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'snail25-'));
console.log(root);
const f=x=>path.join(root,x);
const json=(file,obj)=>{fs.writeFileSync(f(file),JSON.stringify(obj),{flag:'wx'});return f(file)};
const run=(bin,...args)=>execFileSync(bin,args,{encoding:'utf8'}).trim();
const cli=(...args)=>run(path.resolve(__dirname,'../scripts/koubo2'),...args);
const ff=(...args)=>run('ffmpeg','-nostdin','-n','-v','error','-xerror',...args);
const pcm=x=>ff('-i',x,'-map','0:a','-c:a','copy','-f','hash','-hash','sha256','-');
const source='为什么记录会重复？\n因为多个群里转了同一件事。\n首先选择要整理的消息。\n整理完成后只保留三条待办。';
fs.writeFileSync(f('文.md'),source);
assert.deepEqual(JSON.parse(cli('article',f('文.md'))),article(f('文.md')));
const a=angles(source);
assert.equal(a.length,4);assert(a.every(v=>source.split('\n')[v.line-1].includes(v.quote)));
assert.throws(()=>angles('https://untrusted.invalid/'));
assert.equal(angles('怎么做会议纪要？').length,1);
assert.equal(create({script:'为什么重复？',article:a[0]}).plan.article.line,1);
for(const [i,key] of ['voice','music','sfx','short'].entries())
 ff('-f','lavfi','-i','sine=frequency='+(370+i*110)+':sample_rate=48000','-t',i===3?'0.2':'3',f(key+'.wav'));
ff('-f','lavfi','-i','testsrc2=s=640x360:r=30','-t','4','-c:v','libx264','-preset','ultrafast',f('demo.mp4'));
const rows=[
 {line:'记录怎么重复了',from:0,to:1.5,quote:'记录会重复',visual:{type:'story',items:[{at:0,op:'compare',text:'群聊甲',to:'群聊乙'}]}},
 {line:'只留三条待办',from:1.5,to:3,quote:'只保留三条待办',visual:{type:'story',items:[{at:{word:'只留'},op:'count',n:3,text:'条待办'}]}}];
const cfg={article:'文.md',audio:'voice.wav',rows,words:[['记录怎么重复了',0],['只留三条待办',1.5]]};
const paper=json('paper.json',cfg),scene=JSON.parse(cli('narrate',paper,f('article'))).plan;
const movie=f('lecture.mp4'),voice=f('article/旁白底片.mp4'),master=f('article/交接.json');
assert.equal(plan(scene).layers[1].items[0].at,45);
assert.throws(()=>narrate(paper,f('article')),/新目录/);
for(const [i,bad] of [{quote:'文中没有这件事'},{from:1.4},{proof:true},{visual:{type:'host'}},{line:'台词不一致'}].entries()){
  assert.throws(()=>narrate(json('bad'+i,{...cfg,rows:[rows[0],{...rows[1],...bad}]}),f('bad-out'+i)));
}
cli('render',scene,movie);assert.equal(pcm(movie),pcm(voice));assert.equal(probe(movie).frames,90);
ff('-i',movie,'-f','null','-');
const events=[{ms:500,x:.2,y:.3,zoom:1.1,click:true},{ms:2000,x:.3,y:.5,zoom:1.5,drag:'start'},
 {ms:2200,x:.4,y:.4,zoom:1.5,drag:'move'},{ms:2500,x:.7,y:.5,zoom:1.5,drag:'end'}];
const capture=json('capture.json',{schema:1,cursor:'guide',video:'demo.mp4',events});
const step={title:'合并记录',role:'演示',start:0,end:45,at:9,event:1,capture};
const s2={...step,start:45,end:90,at:{word:'只留',offset:9},event:2};
const task=json('course.json',{handoff:master,steps:[step,s2]});
const demo=f('plan.json'),l=JSON.parse(cli('lesson',task,demo));
assert.deepEqual(l.steps.map(s=>s.sourceIn),[6,6+45]);
const job=plan(demo);
assert.deepEqual(job.shots[0].details.clickFrames,[9]);
assert.deepEqual(job.shots[1].details.dragFrames,[['start',54],['move',60],['end',69]]);
assert.equal(job.shots[1].role,'演示');
const broken=json('broken.json',{schema:1,video:'demo.mp4',events:events.slice(0,-1)});
for(const [i,bad] of [{proof:true},{event:4},{at:29},{at:0,end:1},{event:2,capture:broken}].entries())
 assert.throws(()=>lesson(json('no'+i,{handoff:master,steps:[{...step,...bad}]}),f('no'+i+'.json')));
cli('proof',demo,'0','90',f('check.png'));
assert(fs.statSync(f('check.png')).size>10000);
cli('render',demo,f('steps.mp4'));
assert.equal(pcm(voice),pcm(f('steps.mp4')));
const clean=JSON.parse(cli('stems',demo,f('dry')));
assert(!clean.mixed&&clean.events===6);assert.deepEqual(fs.readdirSync(f('dry')).sort(),['cue-sheet.json','voice.wav']);
const mix={mode:'mix',picture:'lecture.mp4',music:'music.wav',sfx:'sfx.wav'};
for(const [i,bad] of [{...mix,mode:'original'},{...mix,music:'short.wav'},{mode:'mix'},{...mix,picture:'demo.mp4'},{...mix,music:'https://invalid'}].entries())
 assert.throws(()=>stems(demo,f('mix'+i),json('cfg'+i,bad)));
const audio=JSON.parse(cli('stems',scene,f('audio'),json('audio.json',mix)));
assert(audio.mixed);
assert.equal(probe(f('audio/mix.mp4')).frames,90);
assert.notEqual(pcm(f('audio/mix.mp4')),pcm(movie));
const video=x=>ff('-i',x,'-map','0:v','-c:v','copy','-f','hash','-hash','sha256','-');
assert.equal(video(f('audio/mix.mp4')),video(movie));
for(const name of ['music','voice','sfx','mix']){
 const wav=f('audio/'+name+'.wav');
 const frames=+run('ffprobe','-v','error','-show_entries','stream=duration_ts','-of','csv=p=0',wav);
 assert.equal(frames,144000);
}
assert.notEqual(pcm(f('audio/mix.wav')),pcm(f('audio/voice.wav')));
console.log('文章与出处、实测词表、90 帧讲解、教程点击与拖动、原声、动作表、分轨混音、拒绝非法输入通过');
