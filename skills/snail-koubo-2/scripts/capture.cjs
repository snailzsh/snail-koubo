'use strict';

const {local, read} = require('./common.cjs');
const path = require('node:path');

// 采集工具输出本地清单。时间以源视频首帧为零，与口播分镜和原始帧率无关。
function readCapture(file, fps, need) {
  const data = read(file);
  need(data?.schema === 1 && typeof data.video === 'string' && data.video.trim() &&
    Array.isArray(data.events), '录屏清单需 schema 1、本地 video 和 events 数组');
  const focus = data.events.map(event => {
    need(Number.isFinite(event?.ms) && event.ms >= 0, '录屏事件需要非负毫秒 ms');
    const {ms, x, y, zoom = 1, center, click} = event;
    return {at: Math.round(ms * fps / 1000), x, y, zoom, center, click, drag:event.drag};
  });
  return {source: local(path.dirname(file), data.video), cursor: data.cursor, focus};
}

module.exports = {readCapture};
