'use strict';
// 所有变更只写入新建临时工程。
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {plan}=require('../scripts/plan.cjs');
const {pictures}=require('../scripts/render.cjs');
const {hash,read}=require('../scripts/common.cjs');
const {probe}=require('../scripts/frames.cjs');
const {direct}=require('../scripts/studio/direct.cjs');
const {create,bind,missing,compile,waveform}=require('../scripts/studio/board.cjs');
const {produce,json}=require('../scripts/studio/export.cjs');
const {takeScore,readNotes}=require('../studio/review.js');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'director22-'));
const target=file=>path.join(tmp,file);
const save=(name,o)=>{json(target(name),o);return target(name)};
const media=(...args)=>execFileSync('ffmpeg',['-nostdin','-v','error','-n',...args],{encoding:'utf8'});
const audio=f=>media('-i',f,'-map','0:a','-c:a','copy','-f','hash','-hash','sha256','-');
async function main(){
  console.log(tmp);
  media('-f','lavfi','-i','testsrc2=s=1080x1920:r=30','-f','lavfi','-i','sine=frequency=770:duration=1,apad=pad_dur=1',
    '-t','2','-preset','ultrafast','-c:v','libx264','-c:a','aac',target('base.mp4'));
  const file=save('handoff.json',{schema:1,video:'base.mp4',frames:60,fps:30,videoSha256:hash(target('base.mp4')),
    subtitles:[[0,1,'打开设置'],[1,2,'选择模型']],words:[['打开',0],['设置',.5],['选择',1],['模型',1.5]]});
  const paper=create({script:'打开设置\t目标按钮\n选择模型',kind:'实操教程'});
  assert.equal(paper.plan.shots[0].purpose,'目标按钮');
  assert.equal(missing(paper).length,1);
  assert.throws(()=>compile(paper),/未绑定/);
  assert.throws(()=>bind(create({script:'字句缺失'}),file),/出入/);
  const p=bind(paper,file);
  assert.equal(p.frames,60);assert.equal(p.plan.shots[1].start,30);
  assert(p.pauses.length&&p.pauses[0].start>=29);assert.equal(waveform(p.video).length,800);
  assert.equal(readNotes('S001\t12\t聚光\t本镜\t1',p,1).result.length,1);
  assert.equal(readNotes('S001\t31\t错误',p,1).errors.length,1);
  assert.equal(readNotes('S001\t1\t错误\t本镜\t5',p,1).errors.length,1);
  assert.equal(takeScore({line:'打开',spoken:'打开！',voice:5,face:5}),100);
  save('v000001.json',p);
  assert.equal(direct(tmp).words.length,4);
  const patch=save('patch.json',{version:1,changes:[{id:'S001',set:{type:'insert',source:p.video},addLayers:[
    {type:'spotlight',box:[.2,.2,.5,.2]},{type:'bubble'}]}]});
  assert.equal(direct(tmp,patch).version,2);
  assert.throws(()=>direct(tmp,patch),/较新/);
  for(const [i,bad] of [{id:'S003',set:{title:'错误'}},{id:'S001',set:{end:19}},{id:'S002',addLayers:[{type:'progress',start:0,end:52}]}].entries()){
    assert.throws(()=>direct(tmp,save('bad'+i+'.json',{version:2,changes:[bad]})));
  }
  const q=read(target('v000002.json'));
  assert.deepEqual(q.plan.shots[1],p.plan.shots[1]);
  const seq=[{at:30,text:'开始'},{at:{word:'模型'},text:'结束'}];
  q.plan.grade={light:12,contrast:8,warmth:-5};
  q.plan.layers.push(...['progress','readalong'].map(type=>({type,start:30,end:60,items:seq})));
  q.plan.shots[1]={...q.plan.shots[1],type:'diagram',title:'选择模型',items:seq};
  const results=new Set();
  for(const preset of ['flow','ink','orbit','pop']){
    q.plan.preset=preset;
    const job=plan(save(preset+'.json',compile(q)));
    const {header,bottom}=job.shots[1].layout;
    assert(header+90>203&&bottom<1440-52-2*107);
    for await(const canvas of pictures(job,49,50)){
      const png=canvas.toBuffer('image/png');
      fs.writeFileSync(target(preset+'.png'),png,{flag:'wx'});
      results.add(createHash('sha256').update(png).digest('hex'));
    }
  }
  assert.equal(results.size,4);
  const base=compile(q);
  for(const [i,layer] of [{type:'bubble',x:1.4},{type:'spotlight',box:[.9,.1,.9,.5]},
    {type:'readalong',items:[]},{type:'progress',items:[{at:30,text:'过迟'}]}].entries()){
    assert.throws(()=>plan(save('broken'+i+'.json',{...base,layers:[{start:0,end:30,...layer}]})));
  }
  assert.throws(()=>plan(save('grade.json',{...base,grade:{light:78}})),/调色/);
  assert.throws(()=>plan(save('grade2.json',{...base,grade:{skin:8}})),/调色/);
  async function render(mode,args={}){
    const dir=target(mode);fs.mkdirSync(dir);return produce(q,dir,{mode,...args});
  }
  const full=await render('full');
  assert.equal(audio(full.media),audio(q.video));
  assert.equal(probe(full.media).frames,60);
  media('-xerror','-i',full.media,'-f','null','-');
  const single=await render('shot',{sid:'S002'});
  assert.equal(probe(single.media).frames,30);
  await assert.rejects(render('opening',{seconds:-1}),/时长/);
  if(process.argv.includes('--draft'))assert((await render('draft')).draft);
  console.log('通过拍前稿、定稿绑定、静音候选、协作、逐镜修改、四种叠层、四种图解、原声和片段导出');
}
main().catch(e=>{console.error(e);process.exitCode=1});
