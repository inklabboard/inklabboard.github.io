// Fractions, divisions and decimals typed in the notes ("1/4", "2÷8", "=.25", "1/4 = 2/8 = 0.25")
// become bars on one shared panel, lined up so equal amounts end at the same place.

const NUM = String.raw`\d+(?:\.\d+)?|\.\d+`;
const PART = new RegExp(String.raw`^\s*(?:(${NUM})\s*[\/÷]\s*(${NUM})|(${NUM})\s*(%)?)\s*$`);

// a line made only of fractions / divisions / decimals joined by "=": one row for each part
export function findFractions(line) {
  const s = line.replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
  if (!/[\/÷.%]/.test(s) || /[a-z]/i.test(s)) return null;
  const parts = s.split('=').map((p) => p.trim()).filter(Boolean);
  if (!parts.length || parts.length > 6) return null;
  const rows = [];
  for (const p of parts) {
    const m = p.match(PART);
    if (!m) return null;
    if (m[1] !== undefined) {
      const n = +m[1], d = +m[2];
      if (!(d > 0) || n < 0 || n / d > 4) return null;
      rows.push({ n, d, src: p.replace(/\s+/g, ''), div: /÷/.test(p) });
    } else {
      const v = m[4] ? +m[3] / 100 : +m[3];
      // a whole number alone is not a fraction ("= 5" under a sum belongs to the buddy)
      if (!m[4] && !/\./.test(m[3])) return null;
      if (!(v >= 0) || v > 4) return null;
      rows.push({ n: v, d: 1, dec: true, src: p.replace(/\s+/g, '') });
    }
  }
  return rows;
}

export function newFractionPanel(uid) {
  return { type: 'fraction', id: uid(), rows: [], x: 0, y: 0, w: 560, h: 320, _born: performance.now() };
}

const fmt = (v) => (Math.round(v * 10000) / 10000).toString().replace(/^0\./, '0.');
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const isInt = (v) => Math.abs(v - Math.round(v)) < 1e-9;

export function drawFractions(ctx, o, x, y, w, h, now) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, (now - (o._born || 0)) / 400);
  ctx.fillStyle = 'rgba(12,17,22,0.92)'; ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
  const font = (s, wgt = '') => `${wgt} ${s}px "Segoe UI", system-ui, sans-serif`;
  const rows = [...o.rows].sort((a, b) => (a.ny ?? 0) - (b.ny ?? 0) || (a.k ?? 0) - (b.k ?? 0));
  ctx.fillStyle = '#e9eef2'; ctx.font = font(15, '700'); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('Fraction bars', x + 16, y + 26);
  if (!rows.length) { ctx.restore(); return; }
  const vals = rows.map((r) => r.n / r.d);
  const same = vals.every((v) => Math.abs(v - vals[0]) < 1e-9);
  const maxV = Math.max(1, ...vals.map((v) => Math.ceil(v - 1e-9)));
  const labW = Math.min(110, w * 0.22), valW = Math.min(90, w * 0.17);
  const bx = x + 16 + labW, bw = w - 32 - labW - valW;
  const top = y + 44, foot = same && rows.length > 1 ? 34 : 14;
  const rowH = Math.min(46, (h - (top - y) - foot) / rows.length);
  const barH = Math.max(8, rowH * 0.62);
  const unit = bw / maxV;
  rows.forEach((r, i) => {
    const t = Math.min(1, (now - (r._born || 0)) / 650), ease = 1 - (1 - t) ** 3;
    const v = r.n / r.d, ry = top + i * rowH + (rowH - barH) / 2;
    // label
    ctx.fillStyle = r.color || '#ffd23f'; ctx.font = font(Math.min(18, barH * 0.8), '700'); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(r.dec ? r.src : `${fmt(r.n)}${r.div ? '÷' : '/'}${fmt(r.d)}`, bx - 12, ry + barH / 2);
    // empty wholes
    for (let k = 0; k < maxV; k++) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(bx + k * unit, ry, unit - 2, barH, 4); ctx.fill(); ctx.stroke();
    }
    // the shaded amount grows in
    ctx.fillStyle = r.color || '#ffd23f'; ctx.globalAlpha *= 0.85;
    ctx.beginPath(); ctx.roundRect(bx, ry, Math.max(0, v * unit * ease - 2), barH, 4); ctx.fill();
    ctx.globalAlpha /= 0.85;
    // the cuts: one piece per part of a whole (decimals cut in tenths)
    const pieces = r.dec ? 10 : r.d;
    if (isInt(pieces) && pieces > 1 && unit / pieces >= 3) {
      ctx.strokeStyle = 'rgba(12,17,22,0.75)'; ctx.lineWidth = unit / pieces > 10 ? 1.5 : 1;
      ctx.beginPath();
      for (let k = 0; k < maxV; k++) for (let j = 1; j < pieces; j++) { const px = bx + k * unit + (unit - 2) * j / pieces; ctx.moveTo(px, ry + 1); ctx.lineTo(px, ry + barH - 1); }
      ctx.stroke();
    }
    // value on the right
    ctx.fillStyle = '#cfd8df'; ctx.font = font(Math.min(15, barH * 0.7)); ctx.textAlign = 'left';
    ctx.fillText('= ' + fmt(v), bx + bw + 10, ry + barH / 2);
  });
  // equal amounts end on one line
  if (same && rows.length > 1) {
    const ex = bx + vals[0] * unit - 1;
    ctx.strokeStyle = '#3ddc97'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(ex, top - 6); ctx.lineTo(ex, top + rows.length * rowH + 4); ctx.stroke(); ctx.setLineDash([]);
    const f = rows.find((r) => !r.dec && isInt(r.n) && isInt(r.d)), g = f ? gcd(f.n, f.d) : 0;
    const simple = f ? `${f.n / g}/${f.d / g}` : '';
    ctx.fillStyle = '#3ddc97'; ctx.font = font(14, '700'); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`All the same amount${simple ? ' = ' + simple : ''} = ${fmt(vals[0])}`, x + w / 2, y + h - 12);
  }
  ctx.restore();
}
