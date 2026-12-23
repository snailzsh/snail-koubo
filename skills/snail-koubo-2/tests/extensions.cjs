'use strict';

// 在临时目录构造画面和音轨，在副本里临时安装一种风格和两种叠层。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {plan} = require('../scripts/plan.cjs');
const {pictures} = require('../scripts/render.cjs');
const root = path.resolve(__dirname, '..');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'snail-21-test-'));
process.chdir(work);
console.log('验收目录', work);
const save = (file, value) => fs.writeFileSync(file, JSON.stringify(value), {flag: 'wx'});
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const run = (cmd, ...args) => execFileSync(cmd, args, {encoding:'utf8', stdio:'pipe'}).trim();
const media = (...args) => run('ffmpeg', '-nostdin', '-n', '-v', 'error', ...args);
const audio = file => media('-i', file, '-map', '0:a:0', '-c:a', 'copy', '-f', 'hash', '-hash', 'sha256', '-');
const cli = (dir, ...args) => run(path.join(dir, 'scripts/koubo2'), ...args);
const read = file => plan(path.resolve(file));

function fixtures() {
  for (const dir of ['media', 'mask']) fs.mkdirSync(dir);
  function video(file, source, tone) {
    media('-f','lavfi','-i',source,'-f','lavfi','-i','sine=frequency='+tone+':sample_rate=48000',
      '-t','2','-c:v','libx264','-pix_fmt','yuv420p','-preset','ultrafast','-c:a','aac', file);
  }
  video('master.mp4', 'color=c=navy:s=1080x1920:r=30,drawbox=x=360:y=840:w=360:h=1080:c=cyan:t=fill', 440);
  video('media/test.mp4', 'testsrc2=s=640x360:r=15', 880);
  media('-f','lavfi','-i','color=c=black:s=180x320:r=30,drawbox=x=60:y=140:w=60:h=180:c=white:t=fill',
    '-frames:v','60','-pix_fmt','gray','-start_number','0','mask/%06d.png');
  save('handoff.json', {schema:1, fps:30, frames:60, video:'master.mp4', videoSha256:hash('master.mp4'),
    words:[['点',.5],['保存',1]], subtitles:[[0,2,'点击保存']]});
  save('media/events.json', {schema:1, video:'test.mp4', cursor:'guide', events:[
    {ms:0,x:0,y:0}, {ms:500,x:.4,y:.6,zoom:1.4,click:true}, {ms:1600,x:1,y:1}
  ]});
}

const base = {
  handoff:'handoff.json', matte:'mask/%06d.png', preset:'blue',
  shots:[{type:'screen', capture:'media/events.json', start:6, end:45, sourceIn:9}],
  layers:[
    {type:'person', start:0, end:49, scale:.36, x:0, y:.55},
    {type:'callout', start:{word:'点',offset:-6}, end:52, text:'保存后查看结果'}
  ]
};

async function frame(job, index) {
  for await (const c of pictures(job, index, index+1)) return Buffer.from(c.data());
  assert.fail('缺少预览帧');
}

function invalidInputs() {
  const shot = base.shots[0];
  const bad = [
    [{layers:{}}, /layers/],
    [{shots:[{type:'behind',start:0,end:30,title:'测试',enterFrames:-1}]}, /时长/],
    [{layers:[shot]}, /类型不匹配/],
    [{shots:[base.layers[0]]}, /类型不匹配/],
    [{shots:[shot, shot]}, /重叠/],
    [{layers:[{...base.layers[1], end:61}]}, /越界/],
    [{layers:[{...base.layers[0], scale:1.1}]}, /比例越界/],
    [{layers:[{...base.layers[1], text:''}]}, /提示卡/],
    [{matte:undefined}, /遮罩/],
    [{preset:'../gold'}, /未找到主题/],
    [{theme:{heading:'red'}}, /颜色/],
    [{theme:{captionY:1921}}, /位置/],
    [{theme:{bad:true}}, /未知主题/],
    [{layers:[{type:'../probe',start:0,end:8}]}, /不支持/],
    [{shots:[{...shot,capture:'https://example.invalid'}]}, /本地/],
    [{shots:[{...shot,focus:[]}]}, /只能选一种/],
    [{shots:[{...shot,sourceIn:48}]}, /时长/]
  ];
  for (const [i, [change, expected]] of bad.entries()) {
    const file = 'invalid-'+i+'.json';
    save(file, {...base,...change});
    assert.throws(() => read(file), expected);
  }
  const point = {ms:500,x:.1,y:.2};
  const invalid = [
    [{schema:2},/清单/], [{video:'https://example.invalid/x'},/本地/],
    [{events:[{...point,x:-1}]},/坐标/], [{events:[{...point,ms:-1}]},/毫秒/],
    [{events:[point, {...point, ms:501}]},/递增/], [{events:[{...point,zoom:9}]}, /放大/]
  ];
  for (const [i,[change, expected]] of invalid.entries()) {
    const capture = 'event-'+i+'.json';
    save(capture, {schema:1,video:'media/test.mp4',events:[],...change});
    const file = 'bad-event-'+i+'.json';
    save(file, {...base,shots:[{...shot,capture}]});
    assert.throws(() => read(file), expected);
  }
  console.log('非法输入通过', bad.length + invalid.length);
}

function extensions() {
  const copy = path.resolve('sandbox');
  for (const dir of ['styles','scripts']) fs.cpSync(path.join(root, dir), path.join(copy, dir), {recursive:true});
  // 副本的子进程与当前进程共用本次安装的锁定依赖。
  fs.symlinkSync(path.join(root, 'node_modules'),path.join(copy, 'node_modules'),'dir');
  const registry = path.join(copy,'scripts/effects/registry.json');
  const ids = JSON.parse(fs.readFileSync(registry, 'utf8'));
  const file = name => path.join(copy, 'scripts/effects', name + '.cjs');
  const put = (name, text) => fs.writeFileSync(file(name), text, {flag:'wx'});
  save(path.join(copy,'styles/mint.json'), {
    name:'薄荷', theme:{accent:'#42FF77',captionY:1400},
    defaults:{person:{scale:.3,x:.66},behind:{enterFrames:4,exitFrames:8}}
  });
  put('marker', "module.exports={name:'标记',kind:'layer',prepare(s,{need}){need(s.size>0,'尺寸')},render({g,shot,theme}){g.fillStyle=theme.accent;g.fillRect(20,20,shot.size,shot.size)}}");
  put('inset', "module.exports={name:'小窗',kind:'layer',prepare(){return {video:true}},render({g,image}){g.drawImage(image,0,0,140,90)}}");
  put('unlisted', "throw Error('未登记脚本被意外加载')");
  fs.writeFileSync(registry, JSON.stringify([...ids,'marker','inset']));
  const catalog = JSON.parse(cli(copy,'library'));
  assert(catalog.styles.some(s=>s.id==='mint'));
  assert(catalog.effects.some(s=>s.id==='marker'));
  assert(!catalog.effects.some(s=>s.id==='unlisted'));
  const styled = {...base,preset:'mint',
    shots:[{type:'behind',start:0,end:30,title:'保存'}], layers:[{type:'person',start:0,end:30}]};
  save('styled.json',styled);
  const variant = require(path.join(copy,'scripts/plan.cjs')).plan(path.resolve('styled.json'));
  assert.equal(variant.layers[0].x,.66);
  assert.equal(variant.layers[0].scale,.3);
  assert.equal(variant.shots[0].enterFrames,4);
  assert.equal(variant.style.captionY,1400);
  styled.layers[0].x = 0;
  styled.shots[0].enterFrames = 10;
  save('override.json',styled);
  const override = require(path.join(copy,'scripts/plan.cjs')).plan(path.resolve('override.json'));
  assert.equal(override.layers[0].x,0);
  assert.equal(override.shots[0].enterFrames,10);
  cli(copy,'frame','styled.json','2','styled.png');
  cli(copy,'frame','override.json','2','override.png');
  assert.notEqual(hash('styled.png'),hash('override.png'));
  save(path.join(copy,'styles/bad.json'),{name:'非法参数',theme:{},defaults:{screen:{source:'x.mp4'}}});
  save('bad-style.json',{...base,preset:'bad'});
  assert.throws(()=>cli(copy,'check','bad-style.json'),e=>/风格不能设置/.test(e.stderr));
  const marker = {type:'marker',start:0,end:60,size:30};
  const inset = {type:'inset',start:4,end:56,source:'media/test.mp4',sourceIn:1};
  const pixel = file => media('-i',file,'-vf','crop=1:1:25:25,format=rgb24','-frames:v','1','-f','hash','-hash','sha256','-');
  const mint = 'SHA256=' + createHash('sha256').update(Buffer.from([66,255,119])).digest('hex');
  for (const [key,layers] of [['top',[inset,marker]], ['bottom',[marker,inset]]]) {
    save(key+'.json', {...base,preset:'mint',layers});
    cli(copy,'frame',key+'.json','16',key+'.png');
  }
  assert.equal(pixel('top.png'),mint);
  assert.notEqual(pixel('bottom.png'),mint);
  save('unknown.json',{...base,layers:[{...marker,type:'unlisted'}]});
  assert.throws(()=>cli(copy,'check','unknown.json'),e=>/不支持/.test(e.stderr));
  fs.writeFileSync(registry,JSON.stringify([...ids,ids[0]]));
  assert.throws(()=>cli(copy,'library'),e=>/重复登记/.test(e.stderr));
  fs.writeFileSync(registry,JSON.stringify([...ids,'../test']));
  assert.throws(()=>cli(copy,'library'),e=>/名称无效/.test(e.stderr));
  console.log('新风格、新绘制层、第二路视频、叠放顺序、登记表与未登记脚本隔离通过');
}

async function main() {
  fixtures();
  assert.equal(JSON.parse(cli(root,'library')).version, '2.6');
  cli(root,'init','handoff.json','init.json');
  assert.deepEqual(JSON.parse(fs.readFileSync('init.json','utf8')).layers,[]);
  save('plan.json',base);
  const check = JSON.parse(cli(root,'check','plan.json'));
  assert.deepEqual(check.layers.map(s=>[s.type,s.start,s.end]),[['person',0,49],['callout',9,52]]);
  assert.deepEqual(check.shots[0].details, {sourceIn:9,clickFrames:[12],trimmedClicks:0});
  save('trimmed.json',{...base,shots:[{...base.shots[0],sourceIn:18}]});
  const trimmed = JSON.parse(cli(root,'check','trimmed.json'));
  assert.deepEqual(trimmed.shots[0].details,{sourceIn:18,clickFrames:[],trimmedClicks:1});
  const job = read('plan.json');
  assert.deepEqual(job.shots[0].focus.map(p=>[p.at,p.click]),[[12,true]]);
  assert.equal(job.shots[0].cursor,'guide');
  save('manual.json',{...base,shots:[{type:'screen',source:'media/test.mp4',start:6,end:45,sourceIn:9,
    focus:[{at:12,x:.4,y:.6,zoom:1.4,click:true}],cursor:'guide'}]});
  const preview = await frame(job,16);
  assert(preview.equals(await frame(read('manual.json'),16)));
  const bare = {...job,layers:[]};
  const bg = await frame(bare,16);
  const rgb = (pixels,x,y) => Array.from(pixels.subarray((y*1080+x)*4,(y*1080+x)*4+3));
  assert.deepEqual(rgb(preview,194,1500).map(n=>n>200),[false,true,true]);
  assert.notDeepEqual(rgb(preview,194,1500),rgb(bg,194,1500));
  assert(!preview.equals(await frame({...job,layers:job.layers.slice(0,1)},16)));
  assert(!preview.equals(await frame({...job,captions:false},16)));
  assert((await frame(job,52)).equals(await frame(bare,52)));
  invalidInputs();
  extensions();
  cli(root,'render','plan.json','mix.mp4');
  const stream = JSON.parse(run('ffprobe','-v','error','-count_frames','-show_streams','-of','json','mix.mp4')).streams;
  assert.equal(stream.filter(s=>s.codec_type==='audio').length,1);
  const video = stream.find(s=>s.codec_type==='video');
  assert.deepEqual([video.width,video.height,video.avg_frame_rate,+video.nb_read_frames],[1080,1920,'30/1',60]);
  assert.equal(audio('mix.mp4'),audio('master.mp4'));
  assert.notEqual(audio('mix.mp4'),audio('media/test.mp4'));
  console.log('通过 60 帧录屏、时间换算、独立人像、提示卡、字幕与定稿原声');
}

main().catch(error => {console.error(error);process.exitCode=1});
