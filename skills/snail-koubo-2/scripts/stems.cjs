'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {need,hash,read,local}=require('./common.cjs');
function stems(file,out,mixFile){
  const job=require('./plan.cjs').plan(path.resolve(file));
  const cfg=mixFile?read(mixFile):{mode:'original'};
  need(['original','mix'].includes(cfg.mode),'指定 original 或 mix');
  const tracks=['music','sfx'].filter(k=>Object.hasOwn(cfg,k));
  need(cfg.mode==='original'?tracks.length===0:tracks.length>0,'原声模式不接收额外音轨，混音需明确给出已授权分轨');
  const cues=[];
  const mark=(frame,action,text)=>cues.push({frame,seconds:+(frame/30).toFixed(4),action,text});
  for(const s of [...job.shots,...job.layers]){
    if(s.type!=='host')mark(s.start,s.type,s.title||s.purpose);
    for(const a of s.details?.actions||[])mark(a.frame,a.action,a.text);
    for(const p of s.focus||[])if(p.click||p.drag)mark(p.at,p.drag||'点击',s.title);
  }
  const samples=job.frames*1600;
  const picture=cfg.picture&&local(path.dirname(path.resolve(mixFile)),cfg.picture);
  if(picture){
    const p=require('./frames.cjs').probe(picture);
    need(tracks.length&&p.fps===30&&p.frames===job.frames&&p.hasAudio,'需选择同一分镜导出的原声视频');
    const audio=f=>execFileSync('ffmpeg',['-v','error','-protocol_whitelist','file','-i',f,'-map','0:a:0','-c:a','copy','-f','hash','-hash','sha256','-'],{encoding:'utf8'});
    need(audio(job.video)===audio(picture),'提供的原声视频与分镜的音轨不一致');
  }
  const inputs=tracks.map(k=>{
    const src=local(path.dirname(path.resolve(mixFile)),cfg[k]);
    const metadata=JSON.parse(execFileSync('ffprobe',['-v','error','-protocol_whitelist','file','-select_streams','a:0',
      '-show_entries','stream=duration','-of','json',src]));
    need(Math.abs(Number(metadata.streams[0]?.duration)*30-job.frames)<=1,'请先将 '+k+' 分轨对齐全片，含起始静音与尾音');
    return src;
  });
  need(out&&!fs.existsSync(out),'分轨需要新目录');
  fs.mkdirSync(out,{mode:0o700});
  const f=n=>path.resolve(out,n);
  const ff=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin','-n','-xerror',...args]);
  const input=src=>['-protocol_whitelist','file','-i',src];
  const paths=[job.video,...inputs],names=['voice',...tracks];
  for(const [i,src] of paths.entries()){
    ff(...input(src),'-map','0:a:0','-map_metadata','-1','-af','aresample=48000,apad,atrim=end_sample='+samples,
      '-ac','2','-c:a','pcm_s24le',f(names[i]+'.wav'));
  }
  // 原声路径不重混，不执行外部配乐服务。其他轨道必须是同一起点的干净母带。
  if(tracks.length){
    const music=names.indexOf('music'),fx=names.indexOf('sfx');
    const duck=music>0?'[0:a]asplit=2[v][key];['+music+':a][key]sidechaincompress=threshold=0.04:ratio=4:attack=16:release=320[m];':'';
    const buses=(music>0?'[v][m]':'[0:a]')+(fx>0?'['+fx+':a]':'');
    ff(...names.flatMap(n=>input(f(n+'.wav'))),'-filter_complex',duck+buses+'amix=inputs='+names.length+
      ':normalize=0:duration=first,alimiter=limit=0.89:level=false:latency=true,apad,atrim=end_sample='+samples+'[mix]',
      '-map','[mix]','-c:a','pcm_s24le',f('mix.wav'));
  }
  if(picture)ff(...input(picture),...input(f('mix.wav')),'-map','0:v:0','-map','1:a:0','-map_metadata','-1',
    '-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart',f('mix.mp4'));
  const note={mode:cfg.mode,fps:30,frames:job.frames,source:hash(job.video),stems:names,voice:job.cues,
    cues:cues.sort((a,b)=>a.frame-b.frame),review:tracks.length?'混音待听审':'只导出原录音轨，不分离现场声'};
  fs.writeFileSync(f('cue-sheet.json'),JSON.stringify(note,null,2),{flag:'wx'});
  return {out:path.resolve(out),tracks:names,events:cues.length,mixed:!!tracks.length};
}
module.exports={stems};
