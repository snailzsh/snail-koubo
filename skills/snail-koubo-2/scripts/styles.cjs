'use strict';

const {GlobalFonts} = require('@napi-rs/canvas');
const {hash, local, isObject, need} = require('./common.cjs');
const {styles, styleDir} = require('./library.cjs');

const fontFields = ['font', 'headingFont', 'subtitleFont'];
const colorFields = ['heading', 'accent', 'text', 'background', 'secondary', 'success',
  'subtitle', 'folderTitle', 'outline'];
const fontFile = /\.(otf|ttf|ttc|woff2?)$/i;
const ranges = {size:[32,420], subSize:[32,112], captionY:[100,1820]};

// 风格文件和分镜各自解析相对字体路径。只注册最终使用的字体。
function presetFields(id) {
  const fields = {...styles[id].theme};
  for (const key of fontFields) {
    if (typeof fields[key] === 'string' && fontFile.test(fields[key])) {
      fields[key] = local(styleDir, fields[key]);
    }
  }
  return fields;
}
const presets = Object.fromEntries(Object.keys(styles).map(id => [
  id, {...presetFields('gold'), ...presetFields(id)}
]));

function theme(base, opts, dir) {
  need(opts === undefined || isObject(opts), 'theme 需要对象');
  const result = {...base, ...opts};
  for (const [key, value] of Object.entries(result)) {
    if (fontFields.includes(key)) {
      need(typeof value === 'string' && value.trim(), '请指定字体');
      if (fontFile.test(value)) {
        const file = local(dir, value);
        const alias = 'font' + hash(file).slice(0, 14);
        if (!GlobalFonts.has(alias)) need(GlobalFonts.registerFromPath(file, alias), '无法注册字体 ' + value);
        result[key] = alias;
      } else {
        need(GlobalFonts.has(value), '字体不可用：' + value + '，请指定本地字体文件或已安装的字体名');
      }
    } else if (Object.hasOwn(ranges, key)) {
      const [min, max] = ranges[key];
      need(Number.isInteger(value) && value >= min && value <= max, '字号或位置超出范围 ' + key);
    } else {
      need(colorFields.includes(key), '未知主题字段 ' + key);
      need(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value), '颜色需要 #RRGGBB：' + key);
    }
  }
  for (const key of ['font','heading','accent','text','background','secondary','success','subtitle','size','subSize']) {
    need(Object.hasOwn(result, key), '缺少主题字段 ' + key);
  }
  return result;
}

module.exports = {presets, theme};
