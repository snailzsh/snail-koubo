'use strict';

const ease=n=>{const t=Math.max(0,Math.min(n,1));return t*t*(3-2*t)};
function fit(g,font,size,text,maxWidth){
  const set=s=>{g.font=s+'px "'+font+'"';return g.measureText(text)};
  const initial=set(size);
  const actual=Math.floor(Math.min(size,size*maxWidth/Math.max(1,initial.width)));
  return [actual,set(actual)];
}

module.exports = {ease, fit};
