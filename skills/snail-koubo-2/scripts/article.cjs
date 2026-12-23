'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {hash,need,read,local}=require('./common.cjs');

// 只给可核对的原文片段，角度取舍、改写和事实核实由导演完成。
function angles(text){
  need(typeof text==='string'&&text.trim(),'请提供文章正文');
  const lines=text.split(/\r?\n/).flatMap((s,i)=>{
    const clean=s.replace(/^[#>\s*\-]+/,'').trim();
    if(!clean||/^https?:\/\/\S+$/.test(clean))return [];
    return clean.split(/(?<=[。！？!?])/u).map(t=>({line:i+1,quote:t.trim()})).filter(t=>t.quote.length>3);
  });
  need(lines.length,'没有可提取的段落');
  const pool=[...new Map(lines.map(v=>[v.quote,v])).values()],list=[];
  for(const [angle,re] of [['解决一个问题',/为什么|怎么|[?？]|困扰|难点/],['跟着操作',/首先|第一步|点击|打开|选择|接着/],['解释原因',/原因|因为|所以|原理|导致/],['对照结果',/之前|之后|结果|对比|完成|节省/],['经验和判断',/建议|容易|误区|不要|注意/]]){
    const v=pool.find(x=>re.test(x.quote)&&!list.some(y=>y.quote===x.quote));
    if(v)list.push({...v,angle});
  }
  for(const v of pool){
    if(list.length>=3)break;
    if(!list.some(y=>y.quote===v.quote))list.push({...v,angle:'原文段落'});
  }
  return list;
}
function article(file){
  return angles(fs.readFileSync(local(process.cwd(),file),'utf8'));
}
// 已确认的讲稿和实测字幕共用一条时间线。禁止按字数生成配音时间或填空镜。
function narrate(file,out){
  const cfg=read(file),root=path.dirname(path.resolve(file));
  const src=local(root,cfg.article),body=fs.readFileSync(src,'utf8');
  const audio=local(root,cfg.audio);
  const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-protocol_whitelist','file','-select_streams','a:0',
    '-show_entries','stream=duration','-of','json',audio]));
  const seconds=Number(meta.streams[0]?.duration),frames=Math.ceil(seconds*30-1e-6);
  need(Number.isSafeInteger(frames)&&frames>0,'需要有确切时长的人声音频');
  const {rows,words=[]}=cfg;
  need(Array.isArray(rows)&&rows.length&&Array.isArray(words),'需要带时间、原文与画面的讲稿');
  const short=x=>typeof x==='string'&&x.trim()&&!/[\r\n]/.test(x);
  let end=0;
  const subtitles=rows.map(({line,quote,from,to})=>{
    need(short(line)&&short(quote)&&body.includes(quote),'每句需可在原文定位的 quote');
    need(Number.isFinite(from)&&Number.isFinite(to)&&from>=end&&Math.round(to*30)>Math.round(from*30)&&to<=seconds+.001,'讲稿时间越界或重叠');
    end=to;
    return [from,to,line];
  });
  const clean=s=>s.replace(/[\s\p{P}]/gu,'').toLowerCase();
  if(words.length){
    let time=0;
    for(const [w,t] of words){
      need(short(w)&&Number.isFinite(t)&&t>=time&&t<seconds,'实际词表的时间异常');time=t;
    }
    need(clean(words.map(w=>w[0]).join(''))===clean(rows.map(r=>r.line).join('')),'词表与讲稿不一致');
  }
  const plan={handoff:'交接.json',preset:cfg.preset??'desk',theme:cfg.theme,shots:[],layers:[],
    article:{source:src,sha256:hash(src),angle:cfg.angle,quotes:rows.map(r=>r.quote)}};
  const at=require('./plan.cjs').resolver(words);
  let previous;
  for(const [i,r] of rows.entries()){
    const start=i?Math.round(r.from*30):0,end=i+1===rows.length?frames:Math.round(rows[i+1].from*30);
    const v=r.visual;
    need(v&&['story','screen','insert','diagram'].includes(v.type),'每句要给图解、连续动效或已有实物画面');
    const s={...v,start,end,line:r.line,proof:!!r.proof};
    if(s.proof)s.want='真实结果';
    if(['insert','screen'].includes(v.type)){
      need(['实录','演示'].includes(v.role),'标明实录或演示');
      if(v.source)s.source=local(root,v.source);
      if(v.capture)s.capture=local(root,v.capture);
      if(r.proof)need(v.role==='实录'&&!/\.(png|jpe?g)$/i.test(v.source),'实测结果需要实录视频');
    }else need(!r.proof,'实测结果不能用图解代替');
    if(v.type==='story'){
      plan.shots.push({type:'host',start,end,line:r.line,purpose:'配音图解'});
      need(Array.isArray(s.items)&&s.items.length&&s.items.every(x=>at(x.at)>=start&&at(x.at)<end),'讲解动作应位于本句时间内');
      if(s.group&&s.group===previous?.group){
        need(!s.title||previous.title===s.title,'同组沿用首句图解标题');
        previous.end=end;previous.items.push(...s.items);
      }else{
        need(at(s.items[0].at)===start,'图解首动作应覆盖起帧');
        previous={...s,layout:'board'};
        plan.layers.push(previous);
      }
    }else{previous=undefined;plan.shots.push(s)}
  }
  need(out&&!fs.existsSync(out),'请选择新目录');
  fs.mkdirSync(out,{mode:0o700});
  const dest=name=>path.resolve(out,name);
  execFileSync('ffmpeg',['-v','error','-nostdin','-n','-protocol_whitelist','file','-i',audio,'-f','lavfi','-i',
    'color=c=0x122332:s=1080x1920:r=30','-map','1:v','-map','0:a:0','-t',String(frames/30),'-map_metadata','-1',
    '-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-af','apad','-c:a','aac','-b:a','192k',dest('旁白底片.mp4')]);
  const json=(name,o)=>fs.writeFileSync(dest(name),JSON.stringify(o,null,2)+'\n',{flag:'wx'});
  json('交接.json',{schema:1,kind:'narration',fps:30,frames,video:'旁白底片.mp4',videoSha256:hash(dest('旁白底片.mp4')),
    audioSha256:hash(audio),subtitles,words,segments:[{at:0,from:0,to:frames}]});
  json('分镜.json',plan);
  require('./plan.cjs').plan(dest('分镜.json'));
  return {plan:dest('分镜.json'),frames,lines:rows.length};
}
module.exports={angles,article,narrate};
