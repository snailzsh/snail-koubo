'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const isObject = value => value && typeof value === 'object' && !Array.isArray(value);

function need(ok, message) {
  if (!ok) throw Error(message);
}

const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function hash(p){
  const h=crypto.createHash('sha256'),fd=fs.openSync(p,'r'),b=Buffer.alloc(1024*1024);
  try{let n;while((n=fs.readSync(fd,b,0,b.length,null)))h.update(b.subarray(0,n))}
  finally{fs.closeSync(fd)}
  return h.digest('hex');
}
const local=(dir,file)=>{
  need(typeof file==='string'&&file.trim()&&!/^[a-z]+:/i.test(file)&&!file.includes('\0'),'只允许本地文件');
  return path.resolve(dir,file);
};

function evidence(s){
  if(s.proof)need(['screen','insert'].includes(s.type)&&(s.asset?.role??s.role)==='实录'&&
    !/\.(png|jpe?g)$/i.test(s.source),'此镜头需要经核对的实录视频');
}
module.exports = {evidence,read, local, hash, need, isObject};
