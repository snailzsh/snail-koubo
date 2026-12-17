'use strict';
const fs = require('node:fs');
const http = require('node:http');
const {once} = require('node:events');
const {join,resolve} = require('node:path');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const source = resolve(process.argv[2]);
const test = fs.mkdtempSync(join(source, 'review-local-'));
console.log('Local mock only', test);
const skill = resolve(__dirname,'../skills/snail-koubo');
const engine = join(skill,'engine/review');
const lib = join(engine,'scripts');
const base = join(test,'剪口播');
const video = join(test,'模拟 口播.mp4');
const words = join(base,'1_转录/subtitles_words.json');
const dir = join(base,'2_分析');
const review = join(base,'3_审核');
const map = join(dir,'sentence_map.json'), errors = join(dir,'speech_errors.json');
const selected = join(dir,'auto_selected.json');
const filtered = join(dir,'words_only.json');
const audio = join(test,'audio.mp3');
const json = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const raw = join(source, '剪口播/1_转录/volcengine_v3_result.json');
assert.equal(json(raw)._test_only,true);
fs.mkdirSync(review,{recursive:true});
fs.copyFileSync(join(source,'模拟 口播.mp4'),video,fs.constants.COPYFILE_EXCL);
fs.cpSync(join(source,'剪口播/1_转录'),join(base,'1_转录'),{recursive:true,force:false,errorOnExist:true});
process.chdir(test);
process.env.HOME=test;
process.env.SNAIL_KOUBO_GLOBAL_DICT=join(test,'mock-only.json');
process.env.KOUBO_FENJING_SCRIPTS=join(lib,'captions');
const run=(bin,...args)=>execFileSync(bin,args,{encoding:'utf8',timeout:12000});
const stage=(file,...args)=>console.log(file,run(process.execPath,join(lib,file+'.js'),...args).trim().slice(0,170));
stage('gen_analysis',words,dir);
const gap=json(words).findIndex(w=>w.isGap);
assert.ok(gap>=0 && json(selected).includes(gap));
fs.writeFileSync(errors,JSON.stringify({delete_sentences:[],delete_idx:[1]}),{flag:'wx'});
stage('auto_filler',map,words,errors);
stage('merge_selections',map,errors,selected);
console.log(run('python3','-B',join(skill,'scripts/koubo.py'),'filter',base));
assert.deepEqual(json(filtered),[1]);
run('ffmpeg','-nostdin','-v','error','-n','-i',video,'-map','0:a:0','-ac','1','-ar','44100','-codec:a','libmp3lame',audio);
stage('generate_review',words,filtered,audio,review);
assert.deepEqual(json(join(review,'data.json')).autoSelected, json(filtered));
assert.ok(json(join(review,'peaks.json')).peaks.length>0);
const host='127.0.0.1';
const request=(port,path,payload)=>new Promise((resolve,reject)=>{
  const method=payload?'POST':'GET';
  const req=http.request({hostname:host,port,method,path,agent:false,
    headers:{'Content-Type':'application/json',Origin:'http://'+host+':'+port}},res=>{
    let body=''; res.setEncoding('utf8');
    res.on('data',x=>body+=x);
    res.on('end',()=>resolve({status:res.statusCode,body}));
  });
  req.on('error',reject);req.setTimeout(6000,()=>req.destroy(new Error('local request timed out')));
  req.end(payload?JSON.stringify(payload):undefined);
});
async function main(){
  const temp = http.createServer();
  temp.listen(0,host);await once(temp,'listening');
  const port = temp.address().port;
  await new Promise(done=>temp.close(done));
  process.chdir(review);
  process.argv=[process.execPath,join(lib,'review_server.js'),String(port),video];
  // 仅保留本进程中新建的审核服务引用，测试结束时关闭。
  const create=http.createServer;
  let server;
  http.createServer=(...args)=>(server=create(...args));
  try{
    require(process.argv[1]);
    http.createServer=create;
    await once(server,'listening');
    assert.equal(server.address().address,host);
    const page=await request(port,'/');
    assert.equal(page.status,200);
    assert.match(page.body,/FCPXML/);
    assert.deepEqual(JSON.parse((await request(port,'/data.json')).body).words,json(words));
    const submit=selection=>request(port,'/api/fcpxml',{finalSelected:selection,deleteList:[],opts:{preserveNaturalPauses:true}});
    const blocked=await submit([gap]); console.log('gap rejection',blocked);
    assert.ok(blocked.status>=400 && JSON.parse(blocked.body).success===false && /静音/.test(blocked.body));
    assert.ok(!fs.existsSync('review_log.json')&&!fs.existsSync('rough-cut-export.receipt.json')&&!fs.readdirSync('.').some(f=>f.endsWith('fcpxml')));
    const kept=await submit([]);console.log('keep all',kept);
    assert.equal(kept.status,200);assert.equal(JSON.parse(kept.body).success,true);
    assert.equal(JSON.parse(kept.body).segments,1);
    assert.deepEqual(json('review_log.json').finalSelected,[]);
    assert.ok(fs.existsSync('rough-cut-export.receipt.json'));
    const result=JSON.parse(run(process.execPath,join(skill,'scripts/review.cjs'),'read',engine,base,video));
    assert.deepEqual(result.items.map(w=>w.t),json(words).filter(w=>!w.isGap).map(w=>w.text));
    assert.ok(result.items.every(w=>w.keep));
    console.log('PASS review.cjs read',result.items.length,'kept, gap',gap,'rejected');
  }finally{
    http.createServer=create;
    if(server?.listening) await new Promise(done=>server.close(done));
    console.log('local server closed',!server?.listening);
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
