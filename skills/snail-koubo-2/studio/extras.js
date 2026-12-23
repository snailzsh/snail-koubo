'use strict';
// 仅在点开文章或采集时加载。用户只选择标签页或窗口，媒体不经工作台服务器。
let choices=[];
async function articleAction(cmd,i){
  if(cmd==='article'){
    pop('文章选题',area('articleText','粘贴正文 · 只在本机分段，不打开文中链接','','rows="8"')+
      button('angles','提取切入点','primary')+button('new','返回新建')+'<div id="angles"></div>');
  }else if(cmd==='angles'){
    choices=await api('angles',{text:$('#articleText').value});
    $('#angles').innerHTML='<p class="caption">先选一段，再改写成自己的开场、步骤和结尾。</p>'+
      choices.map((c,k)=>button('pickAngle','<span><small>'+esc(c.angle)+' · 第 '+c.line+' 行</small><br>'+esc(c.quote)+'</span>','tile',k)).join('');
    $('#articleText').oninput=()=>{$('#angles').textContent='';choices=[]};
  }else if(cmd==='pickAngle'){
    const q=choices[i];
    popNew();
    articleQuote=q;$('#script').value=q.quote;
    $('#pname').value=q.quote.slice(0,18);
    $('#pkind').value=q.angle==='跟着操作'?'实操教程':'科普讲解';
    $('#script').focus();
  }
}
function captureDialog(){
  pop('录制已有窗口',txt('duration','目标时长 · 1 至 120 秒',20,'type="number" min="1" max="120"')+
    '<p class="caption">先检查通知、账号和隐私。只选一个窗口或标签页。静音，结束后下载到本机。可提前停止。后台可能延时，请核对实际时长。</p>'+
    '<button id="begin" class="primary">选择窗口并录制</button><button id="finish" disabled>停止</button><p id="elapsed"></p>');
  const begin=$('#begin'),finish=$('#finish'),elapsed=$('#elapsed');
  let stream,rec,timer,started;
  const stop=()=>{
    clearInterval(timer);
    if(rec?.state==='recording')rec.stop();
    stream?.getTracks().forEach(t=>t.stop());
    finish.disabled=true;
  };
  modal.addEventListener('close',stop,{once:true});
  begin.onclick=async()=>{
    begin.disabled=true;
    try{
      const seconds=Number(value('duration'));
      if(!Number.isInteger(seconds)||seconds<1||seconds>120)throw Error('时长需为 1 至 120 秒');
      const mimeType=['video/mp4;codecs=avc1.42001f','video/mp4'].find(x=>MediaRecorder.isTypeSupported(x));
      if(!mimeType||!navigator.mediaDevices?.getDisplayMedia)throw Error('此浏览器不支持 MP4 录制，请导入已有录屏');
      stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:30},audio:false,monitorTypeSurfaces:'exclude',surfaceSwitching:'exclude'});
      if(!modal.open||!begin.isConnected){stop();return}
      const track=stream.getVideoTracks()[0];
      if(!['browser','window'].includes(track.getSettings().displaySurface))throw Error('仅支持录制单个窗口或标签页');
      rec=new MediaRecorder(stream,{mimeType});track.onended=stop;
      const chunks=[];
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      rec.onstop=()=>{
        stop();
        if(!chunks.length){elapsed.textContent='没有录到画面';return}
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob(chunks,{type:'video/mp4'}));
        a.download='教程录屏-'+Date.now()+'.mp4';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),5000);
        elapsed.textContent='已请求本机下载，请检查录制范围和结果，再导入素材库。';
      };
      finish.onclick=stop;finish.disabled=false;rec.start(1000);started=performance.now();
      timer=setInterval(()=>{
        const left=seconds-(performance.now()-started)/1000;
        elapsed.textContent='录制中 · 剩余 '+Math.max(0,Math.ceil(left))+' 秒';
        if(left<=0)stop();
      },150);
    }catch(e){stop();begin.disabled=false;error(e)}
  };
}

// 用加载的原始视频确定坐标，避免靠缩略图猜测。生成同目录可用的事件清单。
function markersDialog(){
  pop('标记录屏动作','<label>打开本地录屏<input type="file" id="recorded" accept="video/mp4,video/quicktime"></label>'+
    '<video id="eventFilm" muted playsinline></video><input type="range" id="eventFrame" min="0" value="0" max="0">'+
    '<div class="row"><span id="eventTime">0 帧</span>'+button('backFrame','−1')+button('nextFrame','+1')+'</div>'+
    '<div class="two">'+sel('eventType','停在操作帧，点画面中的目标',[['click','点击'],['start','按住'],['move','拖动经过'],['end','松开']])+
    txt('zoom','放大倍数',1.5,'type="number" step=".1" min="1" max="6"')+'</div><p id="eventList"></p>'+
    sel('eventCursor','光标',[['recorded','画面已有鼠标'],['guide','添加指针']])+
    button('undoMark','撤销上一点')+button('saveMarks','下载事件清单','primary'));
  const v=$('#eventFilm'),bar=$('#eventFrame'),events=[];
  let file,url;
  function refresh(){
    $('#eventList').textContent=events.map((e,i)=>(i+1)+' · '+Math.round(e.ms*.03)+' 帧 '+(e.drag||'点击')).join('　');
    $('#err').textContent='';
  }
  const drag=()=>['start','move'].includes(events.at(-1)?.drag);
  const tip=s=>{$('#err').textContent=s};
  const on=(key,fn)=>modal.querySelector('[data-cmd="'+key+'"]').onclick=fn;
  $('#recorded').onchange=e=>{
    file=e.target.files[0];if(url)URL.revokeObjectURL(url);events.length=0;refresh();
    if(file)v.src=url=URL.createObjectURL(file);
  };
  v.onloadedmetadata=()=>{bar.max=Math.max(0,Math.round(v.duration*30)-1);bar.value=0;bar.oninput()};
  bar.oninput=()=>{if(file){v.currentTime=(+bar.value+.1)/30;$('#eventTime').textContent=bar.value+' 帧'}};
  on('backFrame',()=>{bar.stepDown();bar.oninput()});on('nextFrame',()=>{bar.stepUp();bar.oninput()});
  v.onclick=e=>{
    if(!file||v.seeking||!v.videoWidth)return;
    const rect=v.getBoundingClientRect(),kind=value('eventType'),zoom=+value('zoom'),ms=Math.round(+bar.value*1000/30);
    if(ms<=(events.at(-1)?.ms??-1)||zoom<1||zoom>6)return tip('按时间先后标点，倍率 1 至 6');
    if(drag()!==['move','end'].includes(kind))return tip('拖动要按住后再松开');
    events.push({ms,x:e.offsetX/rect.width,y:e.offsetY/rect.height,zoom,...(kind==='click'?{click:true}:{drag:kind})});
    refresh();
  };
  on('undoMark',()=>{events.pop();refresh()});
  on('saveMarks',()=>{
    if(!events.length||drag())return tip('至少标记一次完整操作');
    const a=document.createElement('a'),data={schema:1,video:file.name,cursor:value('eventCursor'),events};
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.download=file.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    tip('请将清单放在原录屏旁，按录屏清单导入。');
  });
  modal.addEventListener('close',()=>{if(url)URL.revokeObjectURL(url)},{once:true});
}
