'use strict';

// 离线验收 2.0。用色块模拟前景，用测试图和另一条音轨模拟录屏。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'skills', 'snail-koubo-2', 'scripts', 'koubo2.cjs');
const base = path.join(root, 'local-tests');
fs.mkdirSync(base, {recursive:true});
const dir = fs.mkdtempSync(path.join(base, 'packaging-'));
process.chdir(dir);
console.log('合成测试目录', dir);

const run = (cmd, ...args) => execFileSync(cmd, args, {encoding:'utf8', stdio:'pipe'}).trim();
const koubo = (...args) => run(process.execPath, cli, ...args);
const media = (...args) => run('ffmpeg', '-nostdin', '-n', '-v', 'error', ...args);
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const audio = file => media('-i', file, '-map', '0:a:0', '-c:a', 'copy', '-f', 'hash', '-hash', 'sha256', '-');
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2), {flag:'wx'});

function video(file, filter, hz) {
  media('-f', 'lavfi', '-i', filter, '-f', 'lavfi', '-i', 'sine=frequency='+hz+':sample_rate=48000',
    '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-c:a', 'aac', file);
}
video('master.mp4', 'color=c=navy:s=1080x1920:r=30,drawbox=x=360:y=840:w=360:h=1080:c=cyan:t=fill', 440);
video('screen.mp4', 'testsrc2=s=640x360:r=15', 880);
fs.mkdirSync('mask');
media('-f', 'lavfi', '-i', 'color=c=black:s=180x320:r=30,drawbox=x=60:y=140:w=60:h=180:c=white:t=fill',
  '-frames:v', '120', '-pix_fmt', 'gray', '-start_number', '0', 'mask/%06d.png');
save('handoff.json', {
  _test_only:true, schema:1, video:'master.mp4', videoSha256:hash('master.mp4'), fps:30, frames:120,
  segments:[{at:0,from:0,to:120}],
  subtitles:[[0,0.7,'看资料'],[0.7,3.2,'再看资料清单'],[3.2,4,'打开']],
  words:[['看',0],['资料',0.2],['再',0.8],['看',0.9],['资料',1.1],['清单',1.6],['打开',3.2]]
});

koubo('init', 'handoff.json', 'empty.json');
const plan = JSON.parse(fs.readFileSync('empty.json', 'utf8'));
assert.deepEqual(plan.shots, []);
if (process.env.TEST_FONT) plan.theme.font = process.env.TEST_FONT;
plan.matte = 'mask/%06d.png';
plan.shots = [
  {type:'behind', start:0, end:20, title:'看资料', theme:{heading:'#FFE070'}},
  {type:'folder', start:20, end:96, title:'资料', items:[
    {text:'简介', at:{word:'资料', occurrence:2, offset:-3}},
    {text:'清单', at:{word:'清单', offset:-5}}
  ], collect:56, read:71},
  {type:'screen', start:{word:'打开'}, end:120, source:'screen.mp4', sourceIn:9,
    cursor:'guide', focus:[{at:110, x:0.7, y:0.3, zoom:1.8, click:true}]}
];
save('plan.json', plan);
const check = JSON.parse(koubo('check', 'plan.json'));
assert.deepEqual(check.shots.map(s=>[s.type,s.start,s.end]), [
  ['behind',0,20], ['folder',20,96], ['screen',96,120]
]);

function reject(pattern, ...args) {
  assert.throws(() => koubo(...args), e => e.status === 1 && pattern.test(e.stderr));
}
const ambiguous = structuredClone(plan);
delete ambiguous.shots[1].items[0].at.occurrence;
save('ambiguous.json', ambiguous);
reject(/occurrence/, 'check', 'ambiguous.json');
const invalid = structuredClone(plan);
invalid.shots[2].focus[0].x = 1.1;
save('invalid.json', invalid);
reject(/坐标/, 'check', 'invalid.json');

koubo('frame', 'plan.json', '110', 'focus.png');
const before = hash('focus.png');
reject(/已存在/, 'frame', 'plan.json', '10', 'focus.png');
assert.equal(hash('focus.png'), before);
koubo('render', 'plan.json', 'out.mp4');
reject(/已存在/, 'render', 'plan.json', 'out.mp4');
const {streams} = JSON.parse(run('ffprobe', '-v', 'error', '-count_frames', '-show_streams', '-of', 'json', 'out.mp4'));
assert.equal(streams.filter(s=>s.codec_type==='audio').length, 1);
const v = streams.find(s=>s.codec_type==='video');
assert.deepEqual([v.width,v.height,v.avg_frame_rate,Number(v.nb_read_frames)], [1080,1920,'30/1',120]);
// 单独渲染的焦点帧应与成片相同位置一致，还要能与未包装的底片区分开。
const thumb = (input, frame) => execFileSync('ffmpeg', ['-v','error','-i',input,
  '-vf','select=eq(n\\,'+frame+'),scale=108:192:flags=area,format=gray','-frames:v','1','-f','rawvideo','-']);
const preview = thumb('focus.png', 0);
assert.equal(preview.length, 108*192);
const distance = image => preview.reduce((s,x,i)=>s+Math.abs(image[i]-x),0)/preview.length;
assert.ok(distance(thumb('out.mp4',110)) < 5);
assert.ok(distance(thumb('master.mp4',110)) > 30);
assert.notEqual(audio('master.mp4'), audio('screen.mp4'));
assert.equal(audio('out.mp4'), audio('master.mp4'));
console.log('通过 120 帧混合包装、词时间、坐标校验、原声音轨和重名保护。');
