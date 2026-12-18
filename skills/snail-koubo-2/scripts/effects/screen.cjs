'use strict';

// 剪后帧采用 [start, end)。焦点相对纠正旋转后的完整源画面，at 对准操作发生帧。
function validate(shot) {
  if (!shot || shot.type !== 'screen') throw Error('录屏镜头类型应为 screen');
  const {start, end, source, sourceIn = 0, title = '', cursor = 'recorded', focus = []} = shot;
  if (![start, end, sourceIn].every(Number.isSafeInteger) || start < 0 || end <= start || sourceIn < 0)
    throw Error('录屏起止帧与素材入点必须是非负整数，结束帧需大于起始帧');
  if (typeof source !== 'string' || !source.trim()) throw Error('缺少录屏素材路径');
  if (typeof title !== 'string' || /[\r\n]/.test(title)) throw Error('录屏标题需为单行文字');
  if (!['recorded', 'guide', 'off'].includes(cursor)) throw Error('录屏光标仅支持 recorded、guide 或 off');
  if (!Array.isArray(focus)) throw Error('录屏焦点应为数组');
  let last = start - 1;
  for (const point of focus) {
    if (!point || !Number.isSafeInteger(point.at) || point.at <= last || point.at >= end)
      throw Error('录屏焦点帧必须位于本镜头内并严格递增');
    if (![point.x, point.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1))
      throw Error('录屏焦点 x/y 应是 0 至 1 的素材相对坐标');
    if (!Number.isFinite(point.zoom) || point.zoom < 1 || point.zoom > 6)
      throw Error('录屏放大倍数应为 1 至 6');
    if (point.center!==undefined) {
      const c=point.center;
      if (!Array.isArray(c)||c.length!==2||!c.every(n=>Number.isFinite(n)&&n>=0&&n<=1))
        throw Error('取景中心需要一对 0 到 1 的相对坐标');
      const half=.5/point.zoom;
      if ([point.x,point.y].some((n,i)=>Math.abs(n-Math.max(half,Math.min(1-half,c[i])))>half+.00001))
        throw Error('取景范围会裁掉目标，请缩小倍率或调整中心');
    }
    if (point.click !== undefined && typeof point.click !== 'boolean')
      throw Error('录屏焦点 click 应为布尔值');
    last = point.at;
  }
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const mix = (a, b, t) => a + (b - a) * t;
function ease(t) {
  const v = clamp(t, 0, 1);
  return v * v * (3 - 2 * v);
}

function camera(f, shot) {
  const points = shot.focus || [];
  const overview = {x: .5, y: .5, zoom: 1};
  const next = points.findIndex(p => p.at > f);
  const prior = points[(next < 0 ? points.length : next) - 1];
  const target = points[next];
  if (!target) {
    if (!prior) return {...overview, alpha: 0};
    // 留时间观察结果。片尾来不及完成自然拉远时保持最后焦点。
    const left = shot.end - 1 - prior.at;
    const t = left < 24 ? 0 : ease(1 - (shot.end - 1 - f) / Math.min(18, left - 13));
    return {...prior, zoom: mix(prior.zoom, 1, t), alpha: 1 - t, prior};
  }
  const prev = prior || overview;
  const gap = target.at - (prior ? prior.at : shot.start);
  const settle = gap >= 9 ? 2 : 0;
  const hold = prior ? Math.min(12, Math.floor(gap * .42)) : 0;
  const length = Math.max(1, Math.min(18, gap - hold - settle));
  const t = ease(1 - (target.at - settle - f) / length);
  return {
    x: mix(prev.x, target.x, t), y: mix(prev.y, target.y, t),
    cx: mix(prev.center?.[0]??prev.x, target.center?.[0]??target.x, t),
    cy: mix(prev.center?.[1]??prev.y, target.center?.[1]??target.y, t),
    zoom: mix(prev.zoom, target.zoom, t), alpha: prior ? 1 : t, prior
  };
}

function draw(g, f, shot, theme, img) {
  if (!(img?.width > 0 && img?.height > 0)) throw Error('录屏画面未解码或尺寸无效');
  const {title, cursor = 'recorded'} = shot;
  const cam = camera(f, shot);
  const top = title ? 264 : 92, bottom = 1472, width = 1016, height = bottom - top;
  const scale = Math.min(width / img.width, height / img.height) * cam.zoom;
  const w = img.width * scale, h = img.height * scale;
  const vw = Math.min(width, w), vh = Math.min(height, h);
  const x = (1080 - vw) / 2, y = top + (height - vh) / 2;
  // 用同一处投影映射内容、点击环和光标。取景框靠边时锁住边沿，点击位置仍跟着素材走。
  const ox = x - clamp((cam.cx??cam.center?.[0]??cam.x) * w - vw / 2, 0, w - vw);
  const oy = y - clamp((cam.cy??cam.center?.[1]??cam.y) * h - vh / 2, 0, h - vh);
  g.save();
  g.fillStyle = theme.background;
  g.fillRect(0, 0, 1080, 1920);
  if (title) {
    g.font = '72px "' + theme.font + '"';
    const size = Math.min(72, 72 * 944 / Math.max(1, g.measureText(title).width));
    g.font = size + 'px "' + theme.font + '"';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = theme.text;
    g.fillText(title, 540, 146);
    g.fillStyle = theme.accent;
    g.beginPath();
    g.roundRect(490, 211, 100, 8, 4);
    g.fill();
  }

  // 保留完整矩形，尤其是菜单、标签及边角按钮。缩放时只裁切超出可视区的部分。
  g.save();
  g.fillStyle = '#ffffff22';
  g.fillRect(x - 2, y - 2, vw + 4, vh + 4);
  g.beginPath();
  g.rect(x, y, vw, vh);
  g.clip();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'medium';
  g.drawImage(img, ox, oy, w, h);
  g.restore();

  // 标记可以超出源画面边缘少许，始终避开标题、字幕和画布外缘。
  const p = cam.prior;
  if (cursor !== 'off' && p?.click && f - p.at < 12) {
    // 即使下一个目标很近，前一次点击环仍留在原位置。
    const t = (f - p.at) / 12;
    g.save();
    g.globalAlpha *= (1 - t) ** 1.4;
    g.beginPath();
    const px = ox + p.x * w, py = oy + p.y * h;
    const maxRadius = Math.max(0, Math.min(62, px - 6, 1074 - px, 1522 - py, py - (title ? 228 : 6)));
    g.arc(px, py, maxRadius * (1 - .74 * (1 - t) ** 2), 0, 2 * Math.PI);
    g.strokeStyle = '#101114aa';
    g.lineWidth = 11;
    g.stroke();
    g.strokeStyle = theme.accent;
    g.lineWidth = 7;
    g.stroke();
    g.restore();
  }
  if (cursor === 'guide' && cam.alpha > 0) {
    g.save();
    const px = ox + cam.x * w, py = oy + cam.y * h;
    g.globalAlpha *= cam.alpha;
    g.translate(px, py);
    const size = Math.min(1, (1078 - px) / 50, (1528 - py) / 64);
    g.scale(size, size);
    g.beginPath();
    g.moveTo(0, 0);
    for (const [cx, cy] of [[4, 51], [17, 37], [29, 60], [40, 54], [28, 32], [47, 30]])
      g.lineTo(cx, cy);
    g.closePath();
    g.lineJoin = 'round';
    g.fillStyle = '#151619';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.stroke();
    g.fill();
    g.restore();
  }
  g.restore();
}

module.exports = {validate, draw};
