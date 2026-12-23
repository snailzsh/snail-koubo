'use strict';
const path = require('node:path');
const {probe} = require('./frames.cjs');
const {read, hash, local, isObject, need} = require('./common.cjs');
const {effects, defaultsFor} = require('./library.cjs');
const {presets, theme} = require('./styles.cjs');

function grade(settings) {
  if (settings === undefined) return;
  need(isObject(settings) && Object.entries(settings).every(([k, v]) =>
    ['light','warmth','contrast','saturation'].includes(k) && Number.isInteger(v) && Math.abs(v)<=40),
    '调色参数应为 -40 至 40 的整数');
  return settings;
}
const int=Number.isInteger;
function loadMaster(file){
  const m=read(file),video=local(path.dirname(file),m.video);
  need(m.schema===1&&m.fps===30&&int(m.frames)&&m.frames>0,'需要 1.0 的 30 fps 定稿交接');
  need(hash(video)===m.videoSha256,'定稿摘要不匹配，请重新交接');
  const p=probe(video);
  need(p.width===1080&&p.height===1920&&p.fps===30&&p.hasAudio&&
      (p.frames===null?Math.abs(p.duration*30-m.frames)<0.5:p.frames===m.frames),'定稿需 1080×1920、30fps、带原声且帧数一致');
  let prev=0;
  need(Array.isArray(m.subtitles)&&Array.isArray(m.words),'缺少剪后词表或字幕');
  const cues=m.subtitles.map(([s,e,text])=>{
    need(Number.isFinite(s)&&Number.isFinite(e)&&s>=prev&&s<e&&e<=m.frames/30+.034&&typeof text==='string'&&text.trim(),'字幕为空、越界或重叠');
    prev=e;
    return {start:Math.round(s*30),end:Math.min(m.frames,Math.round(e*30)),text};
  });
  prev=0;
  for(const [word,t] of m.words){
    need(typeof word==='string'&&Number.isFinite(t)&&t>=prev&&t<=m.frames/30,'词表时间无效');prev=t;
  }
  return {video,frames:m.frames,words:m.words,cues};
}
function resolver(words){
  let phrase='',starts=[];
  for(const [word,t] of words){
    const chunk=word.replace(/\s/g,'');
    phrase+=chunk;
    for(let i=0;i<chunk.length;i++)starts.push(Math.round(t*30));
  }
  return mark=>{
    if(int(mark))return mark;
    need(mark&&typeof mark.word==='string'&&mark.word.trim()&&int(mark.offset??0),'时间需为整数帧或词锚点');
    const key=mark.word.replace(/\s/g,''),hits=[];
    for(let n=phrase.indexOf(key);n!==-1;n=phrase.indexOf(key,n+1))hits.push(starts[n]);
    need(hits.length,'没有找到词语 '+key);
    need(hits.length===1||mark.occurrence!==undefined,'词语重复，请明确 occurrence：'+key);
    const k=mark.occurrence??1;
    need(int(k)&&k>0&&k<=hits.length,'词语序号不存在：'+key);
    return hits[k-1]+(mark.offset??0);
  };
}
function plan(file) {
  const data = read(file);
  const dir = path.dirname(file);
  const master = loadMaster(local(dir, data.handoff));
  const at = resolver(master.words);
  const name = data.preset ?? 'gold';
  need(typeof name === 'string' && Object.hasOwn(presets, name), '未找到主题 ' + name);
  const defaults = defaultsFor(name);
  const style = theme(presets[name], data.theme, dir);
  need(Array.isArray(data.shots), '缺少分镜 shots');
  need(data.layers === undefined || Array.isArray(data.layers), '叠层 layers 需要数组');
  need(data.captions === undefined || typeof data.captions === 'boolean', 'captions 应为 true 或 false');
  need(data.highlights === undefined || Array.isArray(data.highlights) &&
    data.highlights.every(x => typeof x === 'string' && x.trim()), '高亮词需要非空字符串列表');

  let maskNeeded = false;
  const api = {at, need, fps: 30,
    overlays: s => (data.layers||[]).filter(l=>at(l.start)<s.end && at(l.end)>s.start),
    local: source => local(dir, source)};
  function prepare(raw, kind) {
    need(isObject(raw), '分镜需要对象');
    const fx = typeof raw.type === 'string' && effects[raw.type];
    need(fx, '不支持的镜头 ' + raw.type);
    need(fx.kind === kind, '镜头与叠层类型不匹配 ' + raw.type);
    const s = {...defaults[raw.type], ...raw, start: at(raw.start), end: at(raw.end), theme: theme(style, raw.theme, dir)};
    need(s.start >= 0 && s.end > s.start && s.end <= master.frames, '分镜时间越界 ' + raw.type);
    require('./common.cjs').evidence(s);
    grade(s.grade);
    const resources = fx.prepare(s, api) ?? {};
    if (resources.matte) maskNeeded = true;
    s.details = resources.details;
    s.baseFrame = Boolean(resources.baseFrame);
    s.video = Boolean(resources.video);
    if(s.asset&&['screen','insert'].includes(s.type)){
      const f=local(dir,s.source);
      need(require('./studio/broll.cjs').stamp(f)===s.asset.fingerprint,'已选素材变化，请重新登记');
      need(s.asset.end===null||s.sourceIn>=(s.asset.start??0)&&s.sourceIn+s.end-s.start<=s.asset.end,'镜头超出登记的片段');
    }
    if (s.video) {
      s.source = local(dir, s.source);
      s.sourceIn ??= 0;
      const v = probe(s.source);
      need(Number.isSafeInteger(s.sourceIn) && s.sourceIn >= 0 &&
        s.sourceIn + s.end - s.start <= Math.round(v.duration * api.fps), '录屏时长不足或源入点无效');
      s.width = v.width;
      s.height = v.height;
    }
    return s;
  }

  const shots = data.shots.map(s => prepare(s, 'shot'));
  for (let i = 1; i < shots.length; i++) {
    need(shots[i].start >= shots[i-1].end, '主镜头倒序或重叠，请将前景效果放入 layers');
  }
  // 叠层按声明顺序覆盖，允许相互重叠、跨越主镜头和空档。
  const layers = (data.layers ?? []).map(s => prepare(s, 'layer'));
  const stories=layers.filter(l=>l.type==='story').sort((a,b)=>a.start-b.start);
  for(const [i,l] of stories.entries()) {
    need(!i||l.start>=stories[i-1].end,'连续动效重复占用同一画面');
    need(!shots.some(s=>s.start<l.end&&s.end>l.start&&s.type!=='host'),'连续动效放在原画上，实录等主镜头请分开编排');
  }
  let matte;
  if (maskNeeded) {
    need(data.matte, '此分镜需要同一条定稿生成的人像遮罩');
    matte = local(dir, data.matte);
    const v = probe(matte);
    need(v.fps === 30 && v.width * 16 === v.height * 9 &&
      (v.frames === null ? Math.abs(v.duration * 30 - master.frames) < 1.1 : v.frames === master.frames),
      '人像遮罩画幅、帧率或长度与交接不一致');
  }
  return {...master, grade:grade(data.grade), shots, layers, style, matte, highlights: data.highlights || [], captions: data.captions !== false};
}
module.exports = {plan, loadMaster, presets, resolver, effects, need};
