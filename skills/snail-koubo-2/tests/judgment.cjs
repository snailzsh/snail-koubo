'use strict';
const assert=require('node:assert/strict');
const {picks}=require('../scripts/studio/broll.cjs');
function choose(line,kind,props={}){
  const plan={shots:[{type:'host',line,start:0,end:70,id:'S01',...props}]};
  return picks({kind,plan},[
    ['同事','实拍',['同事','上班','开会']],['纸张','实拍',['一页纸','翻我的资料','翻资料']],['键盘','实拍',['输入指令','写一段口播','打字']],
    ['表情','实拍',['头疼','犯难','写一个方案']],['截图','录屏',['文件夹','保存','打开目录']]
  ].map(([id,kind,tags])=>({id,kind,tags,file:id,checked:true,start:0,end:105,role:kind==='录屏'?'演示':'情景'})))[0];
}
assert.equal(choose('今天上班遇到一个同事，聊得挺开心','纯口播').pick,undefined);
assert.equal(choose('是不是只要输入指令就行了？','纯口播').pick,undefined);
assert.equal(choose('它就去翻我的资料，存在文件夹里','科普讲解').pick,undefined);
assert.equal(choose('问完以后写成一页纸存进去','实操教程').pick,undefined);
assert.equal(choose('先打开目录，再点击保存','实操教程').pick,'截图');
assert.equal(choose('你什么都没有交代，让人家写一个方案','科普讲解',{purpose:'用同事犯难的反应说明比喻'}).pick,'表情');
assert.equal(choose('先打开目录，看看实测结果','工具测评').want,'真实结果');
assert.equal(choose('开会时，同事突然推门进来','故事叙事').pick,'同事');
assert.equal(choose('同事上班的时候','故事叙事',{want:'保留'}).pick,undefined);
const proof=picks({kind:'工具测评',plan:{shots:[{id:'S12',type:'host',want:'真实结果',line:'我说一律用中文',start:0,end:160}]}},
  [{id:'sample',kind:'录屏',tags:['一律用中文'],file:'example',start:0,end:100,checked:true,role:'演示'}]);
assert.equal(proof[0].gap,'缺少匹配的真实结果');
console.log('通过聊天、科普、教程、实测、故事、反问、比喻与保留指定画面');
