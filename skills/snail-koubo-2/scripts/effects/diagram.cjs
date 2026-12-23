'use strict';
// 竖屏图解按词锚点逐项推进，四种构图均由本机 Canvas 绘制。
const seq=require('./sequence.cjs');
const {box,label,ease,index}=seq;
function prepare(s,api){
  seq.prepare(s,api);
  // 为全镜预留叠层空间，避免它们出现时图解突然跳位。
  const layers=api.overlays(s);
  const header=layers.some(l=>l.type==='progress')?144:0;
  const lines=Math.max(0,...layers.filter(l=>l.type==='readalong').map(l=>l.items?.length||0));
  const bottom=lines?1440-52-lines*107-26:1430;
  api.need((bottom-header-428)/s.items.length>=136,'图解和高亮内容重叠，请拆镜或减少同屏条目');
  s.layout={header,bottom};
  s.mode??='orbit';
  api.need(['ink','flow','orbit','pop'].includes(s.mode),'未知图解风格');
  api.need(typeof s.title==='string'&&s.title.trim()&&Array.from(s.title).length<=16,'图解需要 1 至 16 字标题');
}
function render({g,shot:s,theme:t,frame:f}){
  const ink=s.mode==='ink',flow=s.mode==='flow',pop=s.mode==='pop',dark=!ink&&!flow;
  const k=index(s,f),time=f-s.start,n=s.items.length;
  const [bg,fg,accent]=({ink:['#fbf5e6','#17314e','#ef793b'],flow:['#fff8e8','#272119','#ffb319'],
    orbit:['#0b111e','#ffeac3','#f0c473'],pop:['#10141f','#ffffff','#86f4c4']})[s.mode];
  const face=t.headingFont??t.font;
  box(g,0,0,1080,1920,0,bg);
  function line(a,b,c,d,color,w=4){
    g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.strokeStyle=color;g.lineWidth=w;g.stroke();
  }
  function dot(x,y,r,fill){
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=fill;g.fill();
  }
  const {header,bottom}=s.layout;
  g.save();g.translate(0,header);
  if(ink){
    for(let y=20-header;y<1920;y+=46)line(0,y,1080,y,'#25466719',2);
    line(88,-header,88,1920,'#ed702e45',3);
    g.setLineDash([15,12]);g.strokeStyle=fg;g.lineWidth=4;g.strokeRect(137,174,835,199);g.setLineDash([]);
  }else if(flow){
    box(g,0,90,1080,296,0,accent);line(0,386,1080,386,fg,6);
  }else{
    const aura=g.createRadialGradient(705,831,0,705,831,794);
    aura.addColorStop(0,pop?'#2453c6':'#71502d88');aura.addColorStop(1,bg);
    box(g,0,0,1080,1920,0,aura);
    for(let i=1;i<=140;i++)dot((i*537.16)%1080,(i*221.7+time*.85)%1920,i%4+1,accent+'47');
    line(85,112,995,112,accent+'88',2);line(85,408,995,408,accent+'88',2);
  }
  const rise=ease((time+1)/12);
  g.save();g.globalAlpha=rise;
  label(g,face,104,s.title,790,540,268+22*(1-rise),fg,'center');g.restore();
  g.restore();
  const topEdge=432+header,pitch=Math.min(260,(bottom-topEdge)/n);
  const top=(topEdge+bottom)/2-(n-1)*pitch/2;
  s.items.forEach(({at,text},i)=>{
    const p=ease((f-at+1)/10);
    if(!p)return;
    const y=top+i*pitch,x=ink?211:184+(flow?i%2*68:0),on=i===k;
    g.save();g.globalAlpha=p*(on?1:.74);g.translate(0,(1-p)*22);
    if(i){
      const prev=x+(flow?(i%2?-68:68):0);
      line(prev,y-pitch+66,x,y-64,accent,flow?12:5);
      if(flow){line(x-15,y-89,x,y-63,accent,9);line(x+17,y-90,x,y-63,accent,9)}
    }
    if(ink){
      g.beginPath();g.ellipse(x,y,53,47,-.24,0,6.28*p);g.strokeStyle=accent;g.lineWidth=7;g.stroke();
      line(x+86,y+48,x+86+585*p,y+43,accent+'c0',6);
      line(x+99,y+57,x+99+482*p,y+51,accent+'80',3);
    }else if(flow){
      box(g,x-65,y-61,804,142,26,'#44341229');box(g,x-72,y-71,804,142,26,on?'#ffdf95':'#fff');
      dot(x,y,54,accent);
    }else if(pop){
      const grad=g.createRadialGradient(x-21,y-30,3,x,y,75);
      grad.addColorStop(0,'#fff');grad.addColorStop(.39,accent);grad.addColorStop(.85,'#107565');grad.addColorStop(1,'#60bffe');
      dot(x,y,67+Math.sin((f-at)*.16)*3,grad);
      box(g,x+97,y-62,682,124,62,'#10152dc0');
    }else{
      for(const r of [50,65]){
        g.beginPath();g.arc(x,y,r,time*.02,time*.02+p*6.22);g.strokeStyle=accent;g.lineWidth=r===50?4:2;g.stroke();
      }
      line(x+88,y+56,944,y+56,accent+'77',2);
    }
    label(g,face,45,String(i+1).padStart(2,'0'),86,x,y,pop?'#082621':fg,'center');
    label(g,t.font,65,text,flow?586:620,x+(pop?136:104),y,fg);g.restore();
  });
  return {captionY:1615,readalongBottom:1440};
}
module.exports={name:'分步图解',kind:'shot',styleKeys:['mode'],prepare,render};
