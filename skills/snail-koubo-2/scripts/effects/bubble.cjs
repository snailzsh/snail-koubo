'use strict';
const {ease}=require('../drawing.cjs');
function prepare(s,{need}){
  s.x??=.8;s.y??=.67;s.diameter??=.32;s.cropY??=.39;s.cropX??=.5;
  const r=s.diameter/2;
  need([s.x,s.y,s.diameter,s.cropX,s.cropY].every(Number.isFinite)&&r>=.07&&r<=.32&&s.x>=r&&s.x<=1-r&&
    s.y>=r*9/16&&s.y<=1-r*9/16&&s.cropX>=.4&&s.cropX<=.6&&s.cropY>=.23&&s.cropY<=.77,'真人小窗越界');
  return {baseFrame:true};
}
function render({g,shot:s,baseCanvas,width:w,height:h,theme,frame}){
  const r=s.diameter*w/2,p=ease((frame-s.start+1)/7);
  g.translate(s.x*w,s.y*h);g.scale(.9+.1*p,.9+.1*p);g.globalAlpha=p;
  g.beginPath();g.arc(0,0,r,0,2*Math.PI);
  g.shadowColor='#0006';g.shadowBlur=24;g.fillStyle=theme.accent;g.fill();
  g.shadowBlur=0;g.beginPath();g.arc(0,0,r-6,0,2*Math.PI);g.clip();
  g.drawImage(baseCanvas,w*s.cropX-432,h*s.cropY-432,864,864,-r,-r,2*r,2*r);
}
module.exports={name:'真人小窗',kind:'layer',styleKeys:['x','y','diameter','cropX','cropY'],prepare,render};
