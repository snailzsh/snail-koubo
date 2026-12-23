'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {execFile,execFileSync}=require('node:child_process');
const {catalog}=require('../library.cjs');
const {read,need}=require('../common.cjs');
const {produce,json,feishu}=require('./export.cjs');
const board=require('./board.cjs');
const broll=require('./broll.cjs');
const page=path.resolve(__dirname,'../../studio');
const list=(dir,re)=>fs.readdirSync(dir).filter(x=>re.test(x)).sort();
const version=n=>'v'+String(n).padStart(6,'0')+'.json';
const key=()=>Date.now()+'-'+crypto.randomBytes(4).toString('hex');
const open=p=>execFile('/usr/bin/open',[p],()=>{});
function launch(work,file,preview) {
  const root=path.resolve(work);
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const ids=()=>list(root,/^\d{13}-[\da-f]{8}$/).filter(d=>fs.existsSync(path.join(root,d,version(1))));
  function history(id,n){
    need(ids().includes(id),'找不到工程');
    const dir=path.join(root,id),versions=list(dir,/^v\d{6}\.json$/);
    const latest=Number(versions.at(-1).slice(1,-5));
    need(n==null||Number.isInteger(n)&&n>0&&n<=latest,'版本不存在');
    return {id,dir,latest,rev:n||latest,p:read(path.join(dir,version(n||latest)))};
  }
  function add(data){
    const p=board.create(data),id=key(),dir=path.join(root,id);
    fs.mkdirSync(dir);json(path.join(dir,version(1)),p);
    return id;
  }
  let first=ids().at(-1);
  if(file)first=add({file,preview,name:process.env.SNAIL_NAME});
  const waves=new Map(),jobs=new Map(),urls=new Map();
  function media(file){
    if(!file)return '';
    const id=crypto.createHash('sha256').update(file).digest('hex').slice(0,24);
    urls.set(id,file);return '/asset/'+id;
  }
  function images(){
    return list(root,/^ref-\d{13}-[\da-f]{8}\.jpg$/).map(name=>({name,url:media(path.join(root,name))}));
  }
  function view(id,n){
    const h=history(id,n);
    const renders=list(h.dir,/^out-\d{13}-[\da-f]{8}$/).reverse().flatMap(d=>{
      const report=path.join(h.dir,d,'完成.json');
      if(!fs.existsSync(report))return [];
      const info=read(report);
      return [{...info,url:media(info.media)}];
    });
    if(h.p.video&&!waves.has(h.p.video))waves.set(h.p.video,board.waveform(h.p.video));
    return {...h,staging:require('./staging.cjs').review(h.p),wave:waves.get(h.p.video),video:media(h.p.video),origin:media(h.p.origin),missing:board.missing(h.p),renders,images:images()};
  }
  function current(data){
    const h=history(data.id);
    need(data.rev===h.latest,'版本已变化，请重新打开工程以免覆盖当前修改');
    return h;
  }
  function save(h,p){
    board.validate(p);
    if(JSON.stringify(h.p)!==JSON.stringify(p))json(path.join(h.dir,version(h.latest+1)),p);
    return view(h.id);
  }
  async function action(op,data){
    if(op==='boot'){
      const projects=ids().reverse().map(id=>({id,name:history(id).p.name}));
      return {projects,library:catalog(),kinds:board.kinds,active:first?view(first):null};
    }
    if(op==='revision')return {rev:history(data.id).latest};
    if(op==='angles')return require('../article.cjs').angles(data.text);
    if(op==='new'){first=add(data);return view(first)}
    if(op==='load'){const v=view(data.id,data.version);first=data.id;return v}
    if(op==='feishu')return {body:await feishu(data.url)};
    if(op==='status'){need(jobs.has(data.job),'任务不存在');return jobs.get(data.job)}
    if(op==='reference'){
      need(typeof data.jpeg==='string'&&data.jpeg.startsWith('data:image/jpeg;base64,'),'无效参考图');
      const buf=Buffer.from(data.jpeg.split(',')[1],'base64');
      need(buf.readUInt16BE(0)===0xffd8&&buf.length<=2e6,'请用较小的 JPEG');
      fs.writeFileSync(path.join(root,'ref-'+key()+'.jpg'),buf,{flag:'wx'});
      return images();
    }
    if(op==='choose'){
      const file=execFileSync('/usr/bin/osascript',['-e','POSIX path of (choose file with prompt "选择要在蜗牛导演台引用的本机文件")'],{encoding:'utf8',timeout:120000}).trim();
      return {file};
    }
    const h=current(data);
    if(['pool','register','match','place'].includes(op)){
      if(op==='register')broll.register(root,[data.entry]);
      const assets=broll.library(root);
      if(op==='place'){
        const p=broll.apply(h.p,assets,data.items);
        return save(h,p);
      }
      return {kinds:broll.kinds,roles:broll.roles,wants:broll.wants,
        assets:assets.map(a=>({...a,url:a.issue&&a.issue!=='待核对'?'':media(a.file)})),
        rows:broll.picks(h.p,assets)};
    }
    if(op==='stage'){
      need(typeof data.first==='string'&&data.first,'请选择起镜');
      return save(h,require('./staging.cjs').compose(h.p,data.route,data.first));
    }
    if(op==='validateLayer'){
      const at=require('../plan.cjs').resolver(h.p.plan.handoff?read(h.p.plan.handoff).words:[]);
      const l=data.layer;
      need(['story','clip-window'].includes(l.type)&&at(l.start)>=0&&at(l.end)<=h.p.frames&&at(l.start)<at(l.end),'动效时间越界');
      const fx=require('../library.cjs').effects[l.type];
      return fx.prepare({...l,start:at(l.start),end:at(l.end)},{at,need});
    }
    if(op==='save'){
      const p=data.p;
      need(['video','origin','frames','test'].every(k=>p[k]===h.p[k])&&p.plan.handoff===h.p.plan.handoff,'不可更换已绑定的定稿');
      for(const s of h.p.plan.shots)if(s.proof)need(p.plan.shots.some(r=>r.id===s.id&&r.proof),'不能取消已标记的实测要求');
      return save(h,p);
    }
    if(op==='bind')return save(h,board.bind(h.p,data.file));
    if(op==='restore')return save(h,history(h.id,data.version).p);
    if(op==='reveal'){
      const dir=data.out||h.dir;
      need(dir===h.dir||view(h.id).renders.some(r=>r.folder===dir),'导出目录无效');
      open(dir);return {ok:true};
    }
    if(op==='render'){
      need(![...jobs.values()].some(j=>j.busy),'已有任务渲染中，请稍后再试');
      const job=key(),folder=path.join(h.dir,'out-'+job);
      fs.mkdirSync(folder);
      jobs.set(job,{busy:true});
      produce(h.p,folder,data).then(info=>{
        const report={...info,folder,mode:data.mode,rev:h.rev};
        json(path.join(folder,'完成.json'),report);
        jobs.set(job,{busy:false,result:{...report,url:media(info.media)}});
      }).catch(e=>jobs.set(job,{busy:false,error:String(e.stderr||e.message).slice(-600)}));
      return {job};
    }
    throw Error('未知操作');
  }
  function serveMedia(req,res,id) {
    const file=urls.get(id);
    need(file&&/\.(mp4|mov|m4v|png|jpe?g)$/i.test(file),'媒体不可用');
    const size=fs.statSync(file).size;
    const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
    const a=m?Number(m[1]):0,b=m&&m[2]?Math.min(size-1,+m[2]):size-1;
    if(a>b){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return}
    const type=/\.png$/i.test(file)?'image/png':/\.jpe?g$/i.test(file)?'image/jpeg':'video/mp4';
    res.writeHead(m?206:200,{'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':b-a+1,
      ...(m?{'Content-Range':'bytes '+a+'-'+b+'/'+size}:{})});
    const stream=fs.createReadStream(file,{start:a,end:b});
    res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res);
  }
  const server=http.createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
    res.setHeader('Content-Type','application/json; charset=utf-8');
    try{
      need(req.headers.host===host&&(!req.headers.origin||req.headers.origin==='http://'+host),'仅限本机');
      if(req.method==='GET'){
        if(req.url==='/identity')return res.end(JSON.stringify({app:'snail-koubo-2.6',root}));
        if(req.url.startsWith('/asset/'))return serveMedia(req,res,req.url.slice(7));
        const type=({'/':'text/html','/app.js':'text/javascript','/style.css':'text/css','/review.js':'text/javascript','/broll.js':'text/javascript','/extras.js':'text/javascript'})[req.url];
        need(type,'无此页面');
        res.setHeader('Content-Type',type+'; charset=utf-8');
        return res.end(fs.readFileSync(path.join(page,req.url==='/'?'index.html':req.url.slice(1))));
      }
      need(req.method==='POST'&&req.headers['x-snail']==='2.6'&&req.headers.origin==='http://'+host,'请求来源无效');
      let size=0,parts=[];
      for await(const piece of req){size+=piece.length;need(size<20e6,'请求过大');parts.push(piece)}
      const out=await action(req.url.slice(1),JSON.parse(Buffer.concat(parts).toString()));
      res.end(JSON.stringify(out));
    }catch(e){
      if(res.headersSent)return res.destroy();
      res.statusCode=400;res.end(JSON.stringify({error:e.message}));
    }
  });
  const port=Number(process.env.SNAIL_PORT??17626);
  const show=url=>{console.log('蜗牛导演台 2.6  '+url);if(process.env.SNAIL_OPEN==='1')open(url)};
  server.on('error',async e=>{
    if(e.code==='EADDRINUSE'&&!file){
      const url='http://127.0.0.1:'+port;
      try{const r=await(await fetch(url+'/identity',{signal:AbortSignal.timeout(1500)})).json();
        if(r.root===root&&r.app==='snail-koubo-2.6')return show(url);
      }catch{}
    }
    console.error('启动失败，请更换 SNAIL_PORT。'+e.message);process.exitCode=1;
  });
  server.listen(port,'127.0.0.1',()=>show('http://127.0.0.1:'+server.address().port));
  return server;
}
module.exports={launch};
