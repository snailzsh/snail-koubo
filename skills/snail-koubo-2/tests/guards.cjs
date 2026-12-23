'use strict';
const assert=require('node:assert/strict'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {narrate}=require('../scripts/article.cjs'),{plan}=require('../scripts/plan.cjs');
const {read}=require('../scripts/common.cjs'),{lesson}=require('../scripts/lesson.cjs');
const {create}=require('../scripts/studio/board.cjs'),{direct}=require('../scripts/studio/direct.cjs');
const {execFileSync}=require('node:child_process');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'guard25-')),p=n=>path.join(root,n);
const put=(n,v)=>{fs.writeFileSync(p(n),JSON.stringify(v),{flag:'wx'});return p(n)};
execFileSync('ffmpeg',['-v','error','-n','-f','lavfi','-i','color=c=blue:s=120x80:r=30','-f','lavfi','-i','sine=duration=3','-t','3','-c:a','aac',p('a.mp4')]);
execFileSync('ffmpeg',['-v','error','-n','-i',p('a.mp4'),'-frames:v','1',p('image.png')]);
fs.writeFileSync(p('s.txt'),'放入档案。取用资料。');
const rows=['放入档案','取用资料'].map((line,i)=>({line,quote:line,from:i*1.5,to:i*1.5+1.5,
 visual:{group:'资料',type:'story',items:[i?{op:'use',text:'资料',to:'新窗口',at:45}:{op:'file',text:'档案',at:0}]}}));
const cfg={article:'s.txt',audio:'a.mp4',rows};
let errors=0;
function test(name,f){
 try{f();console.log('通过',name)}catch(e){console.log('未通过',name,e.message);errors++}
}
test('跨句复用同一档案',()=>{
 const a=plan(narrate(put('ok.json',cfg),p('group')).plan);
 assert.equal(a.layers.length,1);assert.equal(a.layers[0].items[1].file,'档案');
});
test('不能空白开场',()=>{
 const r=structuredClone(rows[0]);r.visual.items[0].at=29;
 assert.throws(()=>narrate(put('gap.json',{...cfg,rows:[r]}),p('gap')),/首动作/);
});
test('静图不能当实测',()=>{
 const r={...rows[0],proof:true,visual:{type:'insert',source:'image.png',role:'实录'}};
 assert.throws(()=>narrate(put('img.json',{...cfg,rows:[r]}),p('img')),/实测|实录/);
});
test('换来源后重验',()=>{
 const m=narrate(put('two.json',{...cfg,rows:[rows[0]]}),p('master'));
 const capture=put('events.json',{schema:1,video:'a.mp4',events:[{ms:500,x:.3,y:.5,click:true}]});
 const step={title:'实测',proof:true,role:'实录',capture,event:1,at:15,start:0,end:60};
 const v=lesson(put('lesson.json',{handoff:p('master/交接.json'),steps:[step]}),p('clip.json'));
 const q=read(v.plan);assert(q.shots[0].proof);
 const b=create({file:v.plan});
 put('v000001.json',b);
 const patch=put('patch.json',{version:1,changes:[{id:'S001',set:{source:p('a.mp4')}}]});
 assert.throws(()=>direct(root,patch),/实录/);
 q.shots[0].role='演示';assert.throws(()=>plan(put('wrong.json',q)),/实录/);
});
test('拖动中变焦保留目标',()=>{
 const screen=require('../scripts/effects/screen.cjs');
 const s={type:'screen',source:'test.mp4',start:0,end:45,cursor:'guide',focus:[
   {at:0,x:.9,y:.5,zoom:1,center:[.5,.5],drag:'start'},
   {at:30,x:.9,y:.5,zoom:6,center:[.82,.5],drag:'end'}]};
 screen.validate(s);
 let left,width;
 const g=new Proxy({drawImage(img,x,y,w){left=x;width=w},translate(x){assert(Math.abs(x-left-.9*width)<.001&&x>=32&&x<=1048,'投影出画 '+x)}},{get:(o,k)=>o[k]||(()=>{})});
 for(let frame=0;frame<45;frame++)screen.draw(g,frame,s,{}, {width:1280,height:720});
});
test('演示标签适用非素材库的插入画面',()=>{
 const {createCanvas}=require('@napi-rs/canvas');
 const canvas=createCanvas(1080,1920),g=canvas.getContext('2d');
 require('../scripts/effects/insert.cjs').render({g,image:createCanvas(30,30),width:1080,height:1920,
    theme:{background:'#fff',font:'Hiragino Sans GB'},shot:{role:'演示',fit:'contain'}});
 assert(g.getImageData(70,102,1,1).data[0]<80);
});
if(errors)process.exitCode=1;
