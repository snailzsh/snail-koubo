'use strict';
const {ease} = require('../drawing.cjs');
function prepare(s,{need}){
  s.box ??= [.14,.33,.72,.21];
  need(Array.isArray(s.box)&&s.box.length===4&&s.box.every(Number.isFinite),'聚光需要左、上、宽、高');
  const [x,y,w,h]=s.box;
  need(x>=0&&y>=0&&w>=.04&&h>=.025&&x+w<=1&&y+h<=1,'聚光框越界');
}
function render({g,shot,theme,frame,width:w,height:h}){
  const [x,y,a,b]=shot.box.map((n,i)=>n*(i%2?h:w));
  g.globalAlpha=ease(Math.min(frame-shot.start+1,shot.end-frame)/6);
  g.beginPath();g.rect(0,0,w,h);g.roundRect(x,y,a,b,20);
  g.fillStyle='#050812ae';g.fill('evenodd');
  g.beginPath();g.roundRect(x+3,y+3,a-6,b-6,18);
  g.strokeStyle=theme.accent;g.lineWidth=6;g.stroke();
}
module.exports={name:'区域聚光',kind:'layer',prepare,render};
