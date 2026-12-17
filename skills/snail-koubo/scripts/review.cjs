#!/usr/bin/env node
'use strict';

// 只读增强版审核记录。保留逐字稿原始下标（包含静音占位），不使用剪后的时间码。
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function local(file) {
  check(!fs.lstatSync(file).isSymbolicLink(), '不接受工程内的符号链接：' + file);
  return file;
}

function json(file) {
  const raw = fs.readFileSync(local(file), 'utf8');
  try { return JSON.parse(raw); }
  catch { throw new Error('无法解析 JSON：' + file); }
}

function checkIndices(indices, words) {
  check(Array.isArray(indices) && indices.every(i => Number.isInteger(i) && i >= 0 && i < words.length),
    '选区必须是逐字稿中的有效下标');
  check(new Set(indices).size === indices.length, '选区含重复下标');
}

function filter(root, words) {
  const dir = local(path.join(root, '2_分析'));
  const selected = json(path.join(dir, 'auto_selected.json'));
  checkIndices(selected, words);
  const only = selected.filter(i => !words[i].isGap);
  const output = path.join(dir, 'words_only.json');
  fs.writeFileSync(output, JSON.stringify(only) + '\n', { flag: 'wx' });
  return { output, words: only.length, gapsRemoved: selected.length - only.length };
}

function checkSource(video, source) {
  const full = fs.realpathSync(local(video));
  const stat = fs.statSync(full);
  // 与增强版导出时的文件标识一致。该标识只绑定路径、大小和修改时间。
  const fingerprint = createHash('sha256').update([full, stat.size, stat.mtimeMs].join('\0')).digest('hex');
  check(stat.isFile() && source?.path === full && source.fingerprint === fingerprint &&
    (source.size === undefined || source.size === stat.size) &&
    (source.mtimeMs === undefined || source.mtimeMs === stat.mtimeMs),
    '原视频与审核时的文件不一致，请检查路径和版本');
  return fingerprint;
}

// 只将替换后的字分配给命中区间内的原词。不等长纠错也不移动后面的字幕。
function replaceSpan(chars, replacement) {
  return Array.from(replacement).map((ch, j, out) => ({
    ch, owner: chars[Math.floor(j * chars.length / out.length)].owner,
  }));
}

function projectText(group, dictionary, byStart, correctKeptText, authority) {
  if (!group.length) return;
  const expected = correctKeptText(group.map(w => ({ sourceIndex: w.i, text: w.t })),
    authority.corrections, authority.occurrences);

  // 单处修正覆盖词典。只在同一停顿区间内匹配，不能跨过已单独修正的词。
  for (let start = 0; start < group.length;) {
    const fix = byStart.get(group[start].i);
    let end = start + 1;
    if (fix) end += fix.endIdx - fix.startIdx;
    else while (end < group.length && !byStart.has(group[end].i)) end++;
    let chars = group.slice(start, end).flatMap(owner => Array.from(owner.t, ch => ({ ch, owner })));
    if (fix) {
      chars = replaceSpan(chars, fix.to);
    } else {
      for (const [needle, replacement] of dictionary) {
        const next = [];
        for (let p = 0; p < chars.length;) {
          if (needle.every((ch, j) => chars[p + j]?.ch === ch)) {
            next.push(...replaceSpan(chars.slice(p, p + needle.length), replacement));
            p += needle.length;
          } else next.push(chars[p++]);
        }
        chars = next;
      }
    }
    for (const { ch, owner } of chars) owner.show += ch;
    start = end;
  }
  check(group.map(w => w.show).join('') === expected, '纠错结果与增强版不一致，起始词号 ' + group[0].i);
}

function read(root, video, scriptDir, wordsFile, words) {
  const dir = local(path.join(root, '3_审核'));
  const files = fs.readdirSync(dir).filter(name => name.endsWith('_cut.fcpxml'));
  check(files.length === 1, '3_审核 中必须有且只有一份 *_cut.fcpxml，请核对本次导出');
  const fcpxml = local(path.join(dir, files[0]));
  const logFile = local(path.join(dir, 'review_log.json'));
  local(path.join(dir, 'rough-cut-export.receipt.json'));
  const { loadReviewAuthority } = require(path.join(scriptDir, 'captions/build_cut_timeline.js'));
  const { validateOccurrences, correctKeptText } = require(path.join(scriptDir, 'lib/occurrence_corrections.js'));
  const authority = loadReviewAuthority({ fcpxml, words: wordsFile, 'review-log': logFile });
  const log = json(logFile);
  const fingerprint = checkSource(video, log.source);
  check(log.mode === 'explicit-selection-safe' && log.opts?.preserveNaturalPauses === true,
    '请用增强版保留自然停顿的安全模式重新审核');
  check(log.integrity?.unselectedWordCutRiskCount === 0 &&
    (log.integrity.unselectedWordCutRisks === undefined || log.integrity.unselectedWordCutRisks?.length === 0),
    '切口保护检查未通过，请检查是否切掉了未选中的字');
  checkIndices(log.finalSelected, words);
  checkIndices(log.textAuthority.deletedWordIndices, words);
  check(!log.finalSelected.some(i => words[i].isGap), '审核中选中了静音，请撤销静音选区后重新导出，气口由喂鱼统一处理');
  const deleted = authority.deletedWordIndices;
  check(deleted.size === log.finalSelected.length && log.finalSelected.every(i => deleted.has(i)),
    '最终选区与冻结的删词记录不一致');
  check(authority.corrections && Object.values(authority.corrections).every(v => typeof v === 'string'),
    '审核记录缺少有效的纠错快照');
  const dictionary = Object.entries(authority.corrections).filter(([key]) => key.length)
    .sort(([a], [b]) => b.length - a.length).map(([key, value]) => [Array.from(key), value]);
  const byStart = new Map(validateOccurrences(words, authority.occurrences).map(fix => [fix.startIdx, fix]));
  const items = [];
  let group = [];
  for (const [i, w] of words.entries()) {
    if (w.isGap) {
      projectText(group, dictionary, byStart, correctKeptText, authority);
      group = [];
      continue;
    }
    const item = { i, t: w.text, s: w.start, e: w.end, keep: !deleted.has(i), show: '' };
    items.push(item);
    if (item.keep) group.push(item);
  }
  projectText(group, dictionary, byStart, correctKeptText, authority);
  check(items.some(w => w.keep), '审核结果没有保留任何词，无法交给喂鱼');
  return { items, fingerprint, wordsSha256: log.textAuthority.wordsSha256 };
}

function main(args) {
  const [action, skill, base, video] = args;
  check((action === 'filter' && args.length === 3) || (action === 'read' && args.length === 4),
    '用法：node review.cjs filter <增强版目录> <剪口播目录> 或 read <增强版目录> <剪口播目录> <原视频>');
  const scriptDir = path.resolve(skill, 'scripts');
  const root = local(path.resolve(base));
  const wordsFile = local(path.join(local(path.join(root, '1_转录')), 'subtitles_words.json'));
  require(path.join(scriptDir, 'lib/assert_asr_source.js')).assertAsrSource(wordsFile, 'review.cjs');
  const words = json(wordsFile);
  check(Array.isArray(words) && words.length, '逐字稿为空或格式错误');
  for (const [i, w] of words.entries()) {
    check(w && (w.isGap === undefined || typeof w.isGap === 'boolean') &&
      (w.isGap || (typeof w.text === 'string' && w.text.trim())) &&
      Number.isFinite(w.start) && w.start >= 0 && Number.isFinite(w.end) && w.end > w.start &&
      (i === 0 || w.start >= words[i - 1].start), '逐字稿文字或原片时间异常，词号 ' + i);
  }
  return action === 'filter' ? filter(root, words) : read(root, video, scriptDir, wordsFile, words);
}

try {
  console.log(JSON.stringify(main(process.argv.slice(2))));
} catch (error) {
  const message = error.code === 'EEXIST' ? '目标已存在，拒绝覆盖：' + error.path
    : error.code === 'ENOENT' ? '缺少文件或目录：' + error.path : error.message;
  console.error('审核交接失败：' + message);
  process.exitCode = 1;
}
