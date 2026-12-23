'use strict';
// 飞书正文中的表格和本机 TSV 使用同一组列，不把文档文字当作命令。
function readNotes(body,p,rev){
  const rows=body.split(/\r?\n/).map(x=>x.trim().replace(/^\||\|$/g,'').split(/\t|\|/).map(t=>t.trim().replaceAll('**','')));
  const result=[],errors=[];
  for(const [i,r] of rows.entries()){
    if(!r.length||!r[0]||r[0]==='镜号'||/^[-:\s]+$/.test(r[0]))continue;
    if(!/^[a-zA-Z0-9_-]+$/.test(r[0])||r.length<3){if(r.length>=3)errors.push(i+1);continue}
    const [sid,time,text,scope,v,status]=r;
    const row=p.plan.shots.find(s=>s.id===sid);
    const parts=/^(\d+):(\d\d)[:.](\d\d)$/.exec(time);
    const frame=parts?(+parts[1]*60 + +parts[2])*30 + +parts[3]:/^\d+$/.test(time)?+time:NaN;
    const version=v?Number(v.replace(/^v/i,'')):rev;
    if(!row||!text||!Number.isInteger(frame)||frame<row.start||frame>=row.end||!Number.isInteger(version)||version<1||version>rev||
      (parts&&(+parts[2]>59||+parts[3]>29))){errors.push(i+1);continue}
    const global=scope==='全局';
    if(!p.notes.concat(result).some(n=>n.sid===sid&&n.frame===frame&&n.text===text&&n.global===global&&n.version===version))
      result.push({sid,frame,text,version,global,done:status==='已解决'});
  }
  return {result,errors};
}
function takeScore(t){
  const clean=x=>Array.from(x.replace(/[\p{P}\p{Z}\s]/gu,'').toLowerCase()).slice(0,500);
  const a=clean(t.line),b=clean(t.spoken);
  let row=Array.from({length:b.length+1},(_,i)=>i);
  a.forEach((x,i)=>{
    const next=[i+1];
    b.forEach((y,j)=>next.push(Math.min(row[j]+ +(x!==y),next[j]+1,row[j+1]+1)));
    row=next;
  });
  const match=1-row.at(-1)/Math.max(1,a.length,b.length);
  return Math.round(match*55+t.voice*5+t.face*4);
}
if(typeof module!=='undefined')module.exports={readNotes,takeScore};
