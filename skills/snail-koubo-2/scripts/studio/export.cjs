'use strict';
const path=require('node:path'),fs=require('node:fs');
const {execFile}=require('node:child_process');
const run=require('node:util').promisify(execFile);
const {need}=require('../common.cjs');
const {compile}=require('./board.cjs');
const cli=path.resolve(__dirname,'../koubo2.cjs');
const json=(p,data)=>fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
async function produce(p,folder,{mode,sid,seconds,frame}){
  const row=p.plan.shots.find(x=>x.id===sid);
  let start=0,end=p.frames;
  if(mode==='sequence'){
    const story=p.plan.layers.find(l=>l.type==='story'&&row&&(l.inFrame??l.start)<row.end&&(l.outFrame??l.end)>row.start);
    need(story,'本镜没有连续动效');
    start=story.inFrame??story.start;end=story.outFrame??story.end;
  }else if(mode==='shot'||mode==='proof'){
    need(row,'没有该镜头');start=row.start;end=row.end;
  }else if(mode==='opening'){
    need(Number.isInteger(seconds)&&seconds>=1&&seconds<=30,'开头时长为 1 至 30 秒');
    end=Math.min(p.frames,seconds*30);
  }else if(mode==='still'){
    need(Number.isInteger(frame)&&frame>=0&&frame<p.frames,'帧号无效');
    start=frame;end=frame+1;
  }else need(['full','draft','plan','stems'].includes(mode),'不支持的导出类型');
  const plan=compile(p,start,end);
  if(mode==='draft'){
    plan.exportCaptions=plan.captions!==false;plan.captions=false;
    json(path.join(folder,'剪点.json'),p.plan.shots.map(s=>[s.start,s.end]));
  }
  const input=path.join(folder,'分镜.json');
  json(input,plan);
  if(mode==='stems'){
    await run(process.execPath,[cli,'stems',input,path.join(folder,'分轨')]);
    return {start,end};
  }
  if(mode==='plan')return {start,end};
  const dest=path.join(folder,({sequence:'连续段.mp4',proof:'三帧核对.png',draft:'无字幕画面.mp4',full:'全片.mp4',still:'画面.png',shot:'单镜.mp4',opening:'片头.mp4'})[mode]);
  const args=mode==='proof'?['proof',input,String(start),String(end),dest]:mode==='still'?['frame',input,String(frame),dest]:['sequence','shot','opening'].includes(mode)?
    ['clip',input,String(start),String(end),dest]:['render',input,dest];
  await run(process.execPath,[cli,...args]);
  if(mode==='draft'){
    const env={...process.env,PYTHONPATH:path.resolve(__dirname,'../../.deps/jy')};
    await run('python3.12',['-B',path.join(__dirname,'draft.py'),folder],{env});
    return {start,end,draft:true};
  }
  return {start,end,media:dest};
}
function feishu(url){
  need(typeof url==='string'&&/^https:\/\/[a-zA-Z0-9-]+\.(feishu\.cn|larksuite\.com)\/(wiki|docx)\/[a-zA-Z0-9]+(?:[?#].*)?$/.test(url),'仅接收飞书文档或知识库页面链接');
  return run('lark-cli',['docs','+fetch','--as','user','--doc',url,'--doc-format','markdown'],{timeout:35000,maxBuffer:5e6})
    .then(({stdout})=>{
      const r=JSON.parse(stdout),d=r.data?.document||r.data;
      const text=d?.content||d?.markdown||r.markdown;
      need(typeof text==='string','文档格式不匹配，请粘贴表格');return text;
    },()=>{throw Error('飞书读取失败，请检查本机登录与文档权限，或粘贴表格')});
}
module.exports={produce,json,feishu};
