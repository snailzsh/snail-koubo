'use strict';

// 只接受本地素材。统一按旋转后的像素和剪后 30 fps 时间轴读帧，start 含、end 不含。
const fs = require('node:fs');
const path = require('node:path');
const {spawn, execFileSync} = require('node:child_process');
const env = process.env;

function rate(s) {
  const [n,d=1] = String(s).split('/').map(Number);
  return n>0 && d>0 ? n/d : 0;
}

function inspect(input) {
  if (typeof input !== 'string' || !input || input.includes('\0')) throw Error('需要本地视频或蒙版路径');
  const file = path.resolve(input);
  const png = path.basename(file) === '%06d.png';
  let first = file, total;
  if (png) {
    const dir = path.dirname(file);
    if (dir.includes('%')) throw Error('逐帧蒙版目录不能含 %');
    const names = fs.readdirSync(dir).filter(n=>/^\d{6}\.png$/.test(n)).sort();
    total = names.length;
    if (!total || names.some((n,i)=>parseInt(n,10)!==i)) throw Error('蒙版应从 000000.png 开始连续编号，发现缺帧');
    first = path.join(dir,names[0]);
  }
  if (!fs.statSync(first).isFile()) throw Error('输入必须是本地文件');
  const raw = execFileSync('ffprobe', ['-v','error','-protocol_whitelist','file','-show_entries',
    'stream=index,codec_type,codec_name,width,height,color_space,avg_frame_rate,r_frame_rate,duration,nb_frames:stream_disposition=attached_pic:stream_tags=rotate:stream_side_data=rotation:format=duration',
    '-of','json',first], {env,timeout:30000,killSignal:'SIGKILL',stdio:['ignore','pipe','pipe']});
  const {streams,format} = JSON.parse(raw);
  const v = streams.find(s=>s.codec_type==='video' && !s.disposition?.attached_pic);
  if (!v?.width || !v.height || v.width*v.height>65536*1024) throw Error('未发现可用的视频流或尺寸过大');
  const rotation = v.side_data_list?.find(s=>s.rotation!=null)?.rotation ?? Number(v.tags?.rotate ?? 0);
  const swap = Math.abs(rotation%180) === 90;
  const width = swap?v.height:v.width, height = swap?v.width:v.height;
  const frames = png ? total : Number(v.nb_frames)||null;
  const fps = png ? 30 : rate(v.avg_frame_rate)||rate(v.r_frame_rate);
  const duration = png ? frames/30 : Number(v.duration)||Number(format.duration)||(frames && fps ? frames/fps : 0);
  if (!fps || !duration) throw Error('无法确定视频帧率或时长');
  return {file,png,v,info:{width,height,frames,fps,duration,hasAudio:streams.some(s=>s.codec_type==='audio')}};
}

function probe(file) {return inspect(file).info;}

async function* rawFrames(input,{start=0,count,alpha=false}={}) {
  if (!Number.isSafeInteger(start) || start<0 || !Number.isSafeInteger(count) || count<1 ||
      !Number.isSafeInteger(start+count) || typeof alpha!=='boolean') throw Error('解码需非负整数 start、正整数 count 和布尔值 alpha');
  const {file,png,v,info} = inspect(input);
  if (png && (!alpha || start+count>info.frames)) throw Error('PNG 蒙版需 alpha=true 且帧范围不得越界');
  if (alpha && !png && v.codec_name!=='vp9') throw Error('人像蒙版需要 VP9 透明视频或 %06d.png 序列');
  const args = ['-nostdin','-v','error','-xerror','-filter_threads','2','-threads','3','-protocol_whitelist','file'];
  if (png) args.push('-f','image2','-framerate','30','-start_number',String(start),'-start_number_range','1');
  else if (alpha) args.push('-c:v','libvpx-vp9');
  // fps 在 trim 前。不可把 30 fps 的 start 直接当作原录屏的帧号。
  const filters = png ? [] : ['setpts=PTS-STARTPTS','fps=30','trim=start_frame='+start+':end_frame='+(start+count)];
  if (alpha) {
    if (!png) filters.push('alphaextract');
    filters.push('scale=1080:1920:flags=bilinear:in_range=pc:out_range=pc','format=gray');
  } else {
    filters.push('scale=out_range=pc'+(v.color_space==='bt709'?':in_color_matrix=bt709':''),'format=rgba');
  }
  args.push('-i',file,'-map','0:'+v.index,'-an','-vf',filters.join(','),'-frames:v',String(count),
            '-fps_mode','passthrough','-f','rawvideo','pipe:1');
  const size = alpha ? 1080*1920 : info.width*info.height*4;
  const child = spawn('ffmpeg',args,{env,stdio:['ignore','pipe','pipe']});
  let error = '', timedOut = false;
  child.stderr.setEncoding('utf8').on('data',s=>{error=(error+s).slice(-1600)});
  child.once('error',e=>{error=e.message});
  const closed = new Promise(resolve=>child.once('close',resolve));
  const watch = ()=>setTimeout(()=>{timedOut=true;child.kill('SIGKILL')},60000).unref();
  let timer=watch(), got=0, pos=0, frame;
  try {
    for await (const chunk of child.stdout) {
      timer.refresh();
      let off=0;
      while (off<chunk.length) {
        if (!pos) frame=Buffer.allocUnsafe(size);
        const n=chunk.copy(frame,pos,off,off+Math.min(size-pos,chunk.length-off));
        off+=n; pos+=n;
        if (pos===size) {
          pos=0; got++;
          clearTimeout(timer); // 调用者绘制画面期间允许背压。
          yield frame;
          timer=watch();
        }
      }
    }
    const status=await closed;
    if (timedOut) throw Error('解码超时，连续 60 秒没有进度');
    if (status!==0 || error.trim()) throw Error('解码失败 '+(error.trim()||status));
    if (pos || got!==count) throw Error('视频缺帧，应取 '+count+' 帧，实际 '+got+' 帧');
  } finally {
    clearTimeout(timer);
    if (child.exitCode==null && child.signalCode==null) child.kill('SIGKILL');
    await closed;
  }
}

module.exports={probe,rawFrames};
