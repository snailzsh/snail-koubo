'use strict';

const fs = require('node:fs');
const path = require('node:path');

const styleDir = path.join(__dirname, '..', 'styles');
const effectsDir = path.join(__dirname, 'effects');
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const {need, isObject} = require('./common.cjs');

function libraryFile(dir, id, extension) {
  need(typeof id === 'string' && idPattern.test(id), '库名称无效 ' + id);
  const file = path.join(dir, id + extension);
  need(fs.lstatSync(file).isFile(), '库文件必须是普通文件 ' + file);
  return file;
}

const styles = Object.create(null);
for (const file of fs.readdirSync(styleDir).sort()) {
  if (!file.endsWith('.json')) continue;
  const id = path.basename(file, '.json');
  const src = libraryFile(styleDir, id, '.json');
  const style = JSON.parse(fs.readFileSync(src, 'utf8'));
  need(isObject(style) && typeof style.name === 'string' && style.name.trim() &&
    isObject(style.theme) && (style.direction === undefined || typeof style.direction === 'string'),
    '风格文件需要名称和主题 ' + file);
  styles[id] = style;
}
need(styles.gold, '缺少基础风格 gold');

// 只有随 Skill 安装并显式登记的代码可以执行。项目 JSON 只能引用短名。
const effects = Object.create(null);
const ids = JSON.parse(fs.readFileSync(path.join(effectsDir, 'registry.json'), 'utf8'));
need(Array.isArray(ids), '动效登记表需要短名列表');
for (const id of ids) {
  const file = libraryFile(effectsDir, id, '.cjs');
  need(!Object.hasOwn(effects, id), '重复登记动效 ' + id);
  const fx = require(file);
  need(typeof fx.name === 'string' && fx.name.trim() && ['shot', 'layer'].includes(fx.kind) &&
    typeof fx.prepare === 'function' && typeof fx.render === 'function', '动效接口不完整 ' + id);
  need(fx.styleKeys === undefined || Array.isArray(fx.styleKeys) &&
    fx.styleKeys.every(key => typeof key === 'string'), '动效风格字段需要名称列表 ' + id);
  effects[id] = fx;
}

function defaultsFor(id) {
  const defaults = styles[id].defaults;
  if (defaults === undefined) return {};
  need(isObject(defaults), '风格 defaults 需要对象 ' + id);
  for (const [type, options] of Object.entries(defaults)) {
    const fx = effects[type];
    need(fx && isObject(options), '风格中的动效无效 ' + type);
    for (const key of Object.keys(options)) {
      need(fx.styleKeys?.includes(key), '风格不能设置 ' + type + '.' + key);
    }
  }
  return defaults;
}

function catalog() {
  return {
    version: '2.6', actions: effects.story?.names,
    styles: Object.entries(styles).map(([id, {name, direction}]) => ({id, name, direction})),
    effects: Object.entries(effects).map(([id, {name, kind, styleKeys}]) => ({id, name, kind, styleKeys}))
  };
}

module.exports = {styles, styleDir, effects, catalog, defaultsFor};
