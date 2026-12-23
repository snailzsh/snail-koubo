'use strict';
// 先判镜头承担的任务，完全不读库。返回的理由供导演复核，标签仅在下一步用于排序。
function decision(s,kind){
  const text=s.line||'',brief=s.purpose||'',request=s.request||'';
  const keep=why=>({want:'保留',why});
  if(s.proof)return {want:'真实结果',why:'实测镜头需要经核对的实录'};
  if(s.want==='保留')return keep(brief||'已指定保留原画面');
  if(s.want&&s.want!=='自动')return {want:s.want,why:request||brief||'已指定需求'};
  if(/实录|真实结果|实际结果|真实操作/.test(request)||/实测|测试结果|生成的成品|前后对比|实际结果/.test(text))
    return {want:'真实结果',why:'观众需要核对真实输入、输出或变化'};
  if(s.type==='screen')return {want:'录屏',why:'展示操作位置和变化'};
  if(s.type==='insert')return {want:'自动',why:request||'已指定插入素材'};
  if(s.type!=='host')return keep(brief||'保留已编排的动效');
  if(/笑点|包袱|回到真人|看表情|保留真人表情/.test(brief)||/[?？]\s*$/.test(text))
    return keep('表情和停顿承接这句，留在真人');
  if(/比喻|类比|情景|场景反应|实拍/.test(brief+request))
    return {want:'实拍',why:'用能解释这个处境的动作或反应，避免无关空镜'};
  if(/选(?:择)?(?:文件|目标目录|菜单|路径|选项卡)|点(?:一下)?(?:确定|确认|保存|提交|右上角|左下角)|点击|按下|拖拽|鼠标|保存到|打开.{0,6}(设置|文件夹|菜单|目录|窗口|页面)|登录.{0,5}(账号|网站|后台)/.test(text)||
      (kind==='实操教程'&&/打开|按钮|菜单|进入|登录|输入/.test(text)))
    return {want:'录屏',why:'观众要跟着做，展示界面与操作落点'};
  if(kind==='故事叙事'&&/突然|走进|离开|转身|推门|赶到|冲出|摔倒|拿起|放下/.test(text))
    return {want:'实拍',why:'有能交代转折的具体动作'};
  if(/原理|分为|步骤|因为|原因|先.+再.+|关系/.test(text)&&kind==='科普讲解')
    return {want:'保留',visual:'diagram',why:'先讲清关系，有多个步骤再用图解'};
  return keep(({纯口播:'观点、闲聊和情绪留给本人',科普讲解:'这句无需额外画面解释',实操教程:'口述提醒，尚无具体操作',工具测评:'本句为讲述，尚无可核对结果',故事叙事:'没有要补充的动作或转折'})[kind]||'保留当前画面');
}
module.exports={decision};
