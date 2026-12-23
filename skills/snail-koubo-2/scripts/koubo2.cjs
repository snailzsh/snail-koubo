'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {plan, loadMaster, presets, need} = require('./plan.cjs');
const {catalog} = require('./library.cjs');
const {pictures}=require('./render.cjs');
const {probe}=require('./frames.cjs');
const save=(p,data)=>fs.writeFileSync(p,data,{flag:'wx'});
const help='用法：koubo2 library | stage 交接.json [新分镜.json auto或focus或along] | article 正文.md | narrate 讲稿.json 新目录 | lesson 教程.json 分镜.json | stems 分镜.json 新目录 [已授权分轨.json] | broll 工作区 list/add/match | direct 工程目录 [变更.json] | studio 工作目录 [交接或分镜.json] [已有预览.mp4] | clip 分镜.json 起帧 止帧 输出.mp4 | init 交接.json 分镜.json | check 分镜.json | proof 分镜.json 起帧 止帧 三帧.png | frame 分镜.json 帧号 关键帧.png | render 分镜.json 输出.mp4';
function output(file,ext){
  need(file&&file.toLowerCase().endsWith(ext),'指定新的 '+ext+' 文件');
  need(!fs.existsSync(file),'输出已存在，请另存：'+file);
  return path.resolve(file);
}
async function encode(job,dest,start=0,end=job.frames,clip=false){
  need(Number.isInteger(start)&&Number.isInteger(end)&&0<=start&&start<end&&end<=job.frames,'片段帧号越界');
  const seek=clip?['-ss',String(start/30),'-t',String((end-start)/30)]:[];
  // 独立读取定稿唯一的主音轨。录屏永远只送视频帧，不接入音频。
  const args=['-nostdin','-v','error','-n','-xerror','-f','rawvideo','-pixel_format','rgba',
    '-video_size','1080x1920','-framerate','30','-i','pipe:0',...seek,'-protocol_whitelist','file','-i',job.video,
    '-map','0:v:0','-map','1:a:0','-map_metadata','-1','-map_chapters','-1',
    '-vf','scale=in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v','libx264','-preset','veryfast','-threads','6','-crf','16','-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709',
    '-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a',...(clip?['aac','-b:a','192k']:['copy']),'-movflags','+faststart',dest];
  const child=spawn('ffmpeg',args,{stdio:['pipe','ignore','inherit']});
  let fault,frames=0;
  child.stdin.on('error',e=>{fault=e});
  const closed=once(child,'close');
  try{
    for await(const c of pictures(job,start,end)){
      if(fault)throw fault;
      if(!child.stdin.write(c.data()))await once(child.stdin,'drain');
      frames++;
    }
  }finally{child.stdin.end();await closed}
  need(!fault&&child.exitCode===0&&frames===end-start,'合成失败，输出未验收');
  const p=probe(dest);
  need(p.frames===end-start&&p.hasAudio&&p.fps===30&&p.width===1080&&p.height===1920,'输出帧数或音轨异常');
  if(clip) {
    console.log(JSON.stringify({output:dest,frames,start,end,preview:true}));
    return;
  }
  const audio=file=>execFileSync('ffmpeg',['-v','error','-protocol_whitelist','file','-i',file,'-map','0:a:0','-c:a','copy','-f','hash','-hash','sha256','-'],{encoding:'utf8'}).trim();
  const audioHash=audio(job.video);
  need(audioHash===audio(dest),'音轨摘要不一致，请复查定稿');
  console.log(JSON.stringify({output:dest,frames,audioHash}));
}
async function main(){
  const [cmd,file,a,b]=process.argv.slice(2);
  if(file&&['article','narrate','lesson','stems'].includes(cmd)){
    const mod=cmd==='narrate'?'article':cmd;
    const result=require('./'+mod+'.cjs')[cmd](file,a,b);
    console.log(JSON.stringify(result,null,2));return;
  }
  if (cmd === 'library') {
    console.log(JSON.stringify(catalog(), null, 2));
    return;
  }
  if(cmd==='broll'&&file){
    console.log(JSON.stringify(require('./studio/broll.cjs').command(file,a,b,process.argv[6]),null,2));return;
  }
  if(cmd==='stage'&&file){
    const {create,compile,missing}=require('./studio/board.cjs');
    const {review,compose}=require('./studio/staging.cjs');
    const p=create({file}),report=review(p);
    if(a){
      const dest=output(a,'.json');
      const draft=compose(p,b||'auto');
      save(dest,JSON.stringify(compile(draft),null,2)+'\n');
      report.output=dest;
    }
    console.log(JSON.stringify({...report,needs:missing(p)},null,2));return;
  }
  if(cmd==='direct' && file) {
    const result=require('./studio/direct.cjs').direct(file,a);
    console.log(JSON.stringify(result,null,2));return;
  }
  if(cmd==='studio' && file) return require('./studio/server.cjs').launch(file,a,b);
  need(file&&['clip','init','check','proof','frame','render'].includes(cmd),help);
  const full=path.resolve(file);
  if(cmd==='init'){
    const master=loadMaster(full),dest=output(a,'.json');
    const data={handoff:path.relative(path.dirname(dest),full),preset:'gold',theme:{},captions:true,highlights:[],shots:[],layers:[]};
    save(dest,JSON.stringify(data,null,2)+'\n');
    console.log('已生成空分镜，定稿 '+master.frames+' 帧，未改动原片。');return;
  }
  const p=plan(full);
  if(cmd==='check'){
    const describe = ({type, start, end, details}) => ({type, start, end, details});
    console.log(JSON.stringify({
      frames: p.frames, subtitles: p.cues.length, presets: Object.keys(presets),
      shots: p.shots.map(describe), layers: p.layers.map(describe)
    }));
  }else if(cmd==='proof'){
    const dest=output(process.argv[6],'.png');
    save(dest,await require('./proof.cjs').proof(p,Number(a),Number(b)));console.log(dest);
  }else if(cmd==='frame'){
    const dest=output(b,'.png'),f=Number(a);
    let buffer;
    for await(const c of pictures(p,f,f+1))buffer=c.toBuffer('image/png');
    save(dest,buffer);console.log(dest);
  }else if(cmd==='clip') await encode(p,output(process.argv[6],'.mp4'),Number(a),Number(b),true);
  else await encode(p,output(a,'.mp4'));
}
main().catch(e=>{console.error('蜗牛口播 2.6：'+e.message);process.exitCode=1});
