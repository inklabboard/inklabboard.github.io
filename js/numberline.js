// Number lines: a long straight line with tick marks in your notes becomes a clean number line
// in the playground. Numbers written under the ticks set the scale (otherwise it counts 0, 1, 2…),
// arcs drawn between ticks are hops that a little frog acts out while the equation builds up
// (2 + 3 − 1 = 4), and dots on the line are marked values. Tap the line on the left and the frog
// hops there.

import { bbox, dist, rdp, pointSegDist, easeOut } from './util.js';

const chordDev = (pts) => {
  const a = pts[0], z = pts[pts.length - 1];
  return Math.max(...pts.map((p) => pointSegDist(p, a, z)));
};

// read(ptsArrays) → recognised string (handwriting); returns null or { roles, v0, step }
export function recognizeNumberLine(strokes, viewScale = 1, read = null) {
  const I = strokes.map((s, i) => ({ s, i, pts: s.pts, b: bbox(s.pts) })).filter((f) => !f.s.hl && f.pts.length >= 2);
  if (I.length < 4) return null;
  // the axis: the widest stroke, whose main straight run is level
  const ax = I.slice().sort((a, b) => b.b.w - a.b.w)[0];
  const simp = rdp(ax.pts, Math.max(2, ax.b.w * 0.03));
  let seg = null;
  for (let k = 1; k < simp.length; k++) {
    const L = dist(simp[k - 1], simp[k]);
    if (!seg || L > seg.L) seg = { a: simp[k - 1], z: simp[k], L };
  }
  if (!seg || seg.L * viewScale < 150 || seg.L < 0.7 * ax.b.w) return null;
  if (Math.abs(seg.z[1] - seg.a[1]) > 0.12 * Math.abs(seg.z[0] - seg.a[0])) return null;
  const x0 = Math.min(seg.a[0], seg.z[0]), x1 = Math.max(seg.a[0], seg.z[0]);
  const yAt = (x) => seg.a[1] + ((seg.z[1] - seg.a[1]) * (x - seg.a[0])) / ((seg.z[0] - seg.a[0]) || 1);
  const AL = x1 - x0;
  const reach = 14 / viewScale;
  // ticks: short upright strokes across the axis
  const ticks = [];
  for (const f of I) {
    if (f === ax) continue;
    const a = f.pts[0], z = f.pts[f.pts.length - 1], len = dist(a, z);
    if (len < Math.max(0.015 * AL, 4 / viewScale) || len > 0.25 * AL) continue;
    if (chordDev(f.pts) > 0.25 * len + 1) continue;
    if (Math.abs(z[0] - a[0]) > 0.6 * Math.abs(z[1] - a[1])) continue;
    const cx = f.b.cx, y = yAt(cx), tol = Math.max(reach * 0.4, 0.12 * len);
    if (f.b.minY > y + tol || f.b.maxY < y - tol) continue;
    if (cx < x0 - reach || cx > x1 + reach) continue;
    ticks.push({ f, x: cx, len });
  }
  if (ticks.length < 3) return null;
  ticks.sort((a, b) => a.x - b.x);
  const gaps = ticks.slice(1).map((t, k) => t.x - ticks[k].x);
  const mg = gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  if (mg * viewScale < 10) return null;
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const cv = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length) / (mean || 1);
  if (cv > 0.45) return null;
  const n = ticks.length, tx0 = ticks[0].x, txN = ticks[n - 1].x;
  const g = (txN - tx0) / (n - 1);
  const idx = (x) => ((x - tx0) / (txN - tx0)) * (n - 1);
  const tickH = ticks.reduce((a, t) => a + t.len, 0) / n;
  const roles = strokes.map(() => null);
  roles[ax.i] = { role: 'axis' };
  ticks.forEach((t, k) => { roles[t.f.i] = { role: 'tick', k }; });
  // hops: arcs that start and end near the axis
  const rest = I.filter((f) => !roles[f.i]);
  const hops = [];
  for (const f of rest) {
    const a = f.pts[0], z = f.pts[f.pts.length - 1];
    if (f.b.w < 0.6 * g || f.b.w > AL * 1.05) continue;
    if (chordDev(f.pts) < 0.2 * dist(a, z)) continue; // a hop is curved
    const ya = Math.abs(a[1] - yAt(a[0])), yz = Math.abs(z[1] - yAt(z[0]));
    if (ya > Math.max(0.9 * g, tickH * 1.5) || yz > Math.max(0.9 * g, tickH * 1.5)) continue;
    const ys = f.pts.map((p) => p[1] - yAt(p[0]));
    const apex = Math.max(...ys.map(Math.abs));
    if (apex < 0.25 * g) continue;
    const from = Math.round(idx(a[0])), to = Math.round(idx(z[0]));
    if (from === to) continue;
    const r = { role: 'hop', from, to, above: Math.min(...ys) < -Math.max(...ys) ? 1 : 0 };
    roles[f.i] = r;
    hops.push({ f, r, a, z });
  }
  // dots: small blobs sitting on the line
  for (const f of I) if (!roles[f.i]) {
    const w = f.b.w, h = f.b.h;
    if (Math.max(w, h) > 0.5 * g || Math.max(w, h) * viewScale < 3) continue;
    if (w < 0.35 * h) continue; // thin: not a dot
    if (Math.abs(f.b.cy - yAt(f.b.cx)) > 0.3 * g + reach * 0.3) continue;
    roles[f.i] = { role: 'dot', at: idx(f.b.cx) };
  }
  // arrowheads (on the axis ends or on hops) and other small marks are decoration
  for (const f of I) if (!roles[f.i]) {
    const size = Math.max(f.b.w, f.b.h);
    const nearEnd = Math.min(dist([f.b.cx, f.b.cy], [x0, yAt(x0)]), dist([f.b.cx, f.b.cy], [x1, yAt(x1)])) < Math.max(0.1 * AL, g)
      && Math.abs(f.b.cy - yAt(f.b.cx)) < 0.5 * g && (f.b.cx < tx0 - 0.25 * g || f.b.cx > txN + 0.25 * g);
    if (nearEnd && size < 0.6 * g + reach) { roles[f.i] = { role: 'deco' }; continue; }
    const hop = hops.find((h) => size < 0.6 * g + reach && Math.min(dist([f.b.cx, f.b.cy], h.a), dist([f.b.cx, f.b.cy], h.z)) < 0.5 * g + reach);
    if (hop) {
      // a separate arrowhead at the start end means the hop goes the other way
      if (dist([f.b.cx, f.b.cy], hop.a) < dist([f.b.cx, f.b.cy], hop.z) && !hop.flipped) { [hop.r.from, hop.r.to] = [hop.r.to, hop.r.from]; hop.flipped = true; }
      roles[f.i] = { role: 'deco' };
    }
  }
  // numbers written under (or over) the ticks
  const labelStrokes = I.filter((f) => !roles[f.i] && Math.max(f.b.w, f.b.h) < 1.4 * g + reach && Math.abs(f.b.cy - yAt(f.b.cx)) < 2.2 * g + tickH);
  const byTick = new Map();
  for (const f of labelStrokes) {
    const k = Math.round(idx(f.b.cx));
    if (k < -1 || k > n) continue;
    if (!byTick.has(k)) byTick.set(k, []);
    byTick.get(k).push(f);
    roles[f.i] = { role: 'label' };
  }
  // anything else big means this is a bigger drawing, not a number line
  if (I.some((f) => !roles[f.i] && Math.max(f.b.w, f.b.h) > 0.8 * g)) return null;
  for (const f of I) if (!roles[f.i]) roles[f.i] = { role: 'deco' };
  let v0 = 0, step = 1;
  const known = [];
  if (read) for (const [k, list] of byTick) {
    let str = '';
    try { str = String(read(list.sort((p, q) => p.b.minX - q.b.minX).map((f) => f.pts)) || ''); } catch { str = ''; }
    str = str.replace(/\s/g, '').replace(/[oO]/g, '0').replace(/[lI|i]/g, '1').replace(/[−–]/g, '-');
    if (/^-?\d+(\.\d+)?$/.test(str)) known.push({ k, v: parseFloat(str) });
  }
  if (known.length >= 2) {
    known.sort((a, b) => a.k - b.k);
    const A = known[0], Z = known[known.length - 1];
    if (Z.k !== A.k && Z.v !== A.v) { step = (Z.v - A.v) / (Z.k - A.k); v0 = A.v - A.k * step; }
    else { v0 = A.v - A.k; }
  } else if (known.length === 1) v0 = known[0].v - known[0].k;
  roles[ax.i] = { role: 'axis', v0, step, n };
  return { roles, v0, step, n };
}

// ---------- the living number line (playground coordinates) ----------
export function buildNumberLine(items) {
  const axis = items.find((it) => it.nl.role === 'axis');
  if (!axis) return null;
  const ticks = items.filter((it) => it.nl.role === 'tick').map((it) => ({ k: it.nl.k, x: bbox(it.pts).cx })).sort((a, b) => a.k - b.k);
  if (ticks.length < 3) return null;
  const ab = bbox(axis.pts);
  const simp = rdp(axis.pts, Math.max(2, ab.w * 0.03));
  let seg = null;
  for (let k = 1; k < simp.length; k++) { const L = dist(simp[k - 1], simp[k]); if (!seg || L > seg.L) seg = { a: simp[k - 1], z: simp[k], L }; }
  const y = (seg.a[1] + seg.z[1]) / 2;
  const n = ticks.length, tx0 = ticks[0].x, txN = ticks[n - 1].x, g = (txN - tx0) / (n - 1);
  const x0 = Math.min(seg.a[0], seg.z[0], tx0 - g * 0.6), x1 = Math.max(seg.a[0], seg.z[0], txN + g * 0.6);
  const { v0 = 0, step = 1 } = axis.nl;
  const hops = items.filter((it) => it.nl.role === 'hop').map((it) => ({ from: it.nl.from, to: it.nl.to, above: it.nl.above }));
  const dots = items.filter((it) => it.nl.role === 'dot').map((it) => it.nl.at);
  return { y, x0, x1, tx0, g, n, v0, step, hops, dots, xOf: (f) => tx0 + f * g, val: (f) => v0 + f * step };
}

const fmt = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return (r < 0 ? '−' : '') + String(Math.abs(r));
};

// tap on the line: index the frog should hop to, or null
export function numberLineHit(m, p, tol) {
  if (Math.abs(p[1] - m.y) > Math.max(tol, m.g * 0.8)) return null;
  if (p[0] < m.x0 - tol || p[0] > m.x1 + tol) return null;
  const f = Math.round((p[0] - m.tx0) / m.g);
  return Math.max(0, Math.min(m.n - 1, f));
}

// the frog's script: the drawn hops in order, looping; a tap plays one hop and then rests
function frogState(m, st, t) {
  if (st.tap) {
    const e = t - st.tap.t0;
    if (e < 0.9) return { at: null, hop: { ...st.tap, p: e / 0.9 }, eq: tapEq(m, st.tap, false) };
    if (e < 6) return { at: st.tap.to, eq: tapEq(m, st.tap, true) };
    st.tap = null;
    st.t0 = t;
  }
  const hops = m.hops;
  const rest = m.dots.length ? Math.round(m.dots[0]) : Math.max(0, Math.min(m.n - 1, Math.round(-m.v0 / (m.step || 1))));
  if (!hops.length) return { at: st.at ?? rest, eq: null };
  const D = 0.9, PAUSE = 0.35, HOLD = 2.4;
  const cycle = hops.length * (D + PAUSE) + HOLD;
  const e = (t - (st.t0 || 0)) % cycle;
  const k = Math.min(hops.length - 1, Math.floor(e / (D + PAUSE)));
  const inHop = e - k * (D + PAUSE);
  const done = e >= hops.length * (D + PAUSE) ? hops.length : inHop >= D ? k + 1 : k;
  // equation for the chain the frog is on
  let start = 0;
  for (let j = 1; j <= Math.min(k, hops.length - 1); j++) if (hops[j].from !== hops[j - 1].to) start = j;
  let eq = fmt(m.val(hops[start].from));
  for (let j = start; j < done; j++) {
    const d = (hops[j].to - hops[j].from) * m.step;
    eq += (d >= 0 ? ' + ' : ' − ') + fmt(Math.abs(d));
  }
  if (done === hops.length || (done > start && hops[done] && hops[done].from !== hops[done - 1].to)) eq += ' = ' + fmt(m.val(hops[done - 1].to));
  if (e >= hops.length * (D + PAUSE)) return { at: hops[hops.length - 1].to, eq };
  if (inHop < D) return { at: null, hop: { ...hops[k], p: inHop / D }, eq };
  return { at: hops[k].to, eq };
}
function tapEq(m, h, end) {
  const d = (h.to - h.from) * m.step;
  return fmt(m.val(h.from)) + (d >= 0 ? ' + ' : ' − ') + fmt(Math.abs(d)) + (end ? ' = ' + fmt(m.val(h.to)) : '');
}
export function frogAt(m, st, t) {
  const s = frogState(m, st, t);
  return s.at != null ? s.at : s.hop.to;
}

function drawFrog(ctx, x, y, r, t, squash, faceDir) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(faceDir, 1);
  const sy = 1 - squash * 0.25, sx = 1 + squash * 0.2;
  ctx.scale(sx, sy);
  // body
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r * 1.1);
  g.addColorStop(0, '#7ff0b8'); g.addColorStop(1, '#22b874');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, -r * 0.8, r * 1.05, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
  // feet
  ctx.fillStyle = '#1d9e63';
  ctx.beginPath(); ctx.ellipse(-r * 0.6, -r * 0.08, r * 0.35, r * 0.16, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.6, -r * 0.08, r * 0.35, r * 0.16, 0, 0, 7); ctx.fill();
  // eyes
  const blink = (t % 3.7) < 0.12 ? 0.15 : 1;
  for (const ex of [-0.42, 0.42]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex * r, -r * 1.55, r * 0.3, 0, 7); ctx.fill();
    ctx.fillStyle = '#1c2230';
    ctx.beginPath(); ctx.ellipse(ex * r + r * 0.08, -r * 1.55, r * 0.13, r * 0.13 * blink, 0, 0, 7); ctx.fill();
  }
  // smile + cheeks
  ctx.strokeStyle = '#145c3b'; ctx.lineWidth = Math.max(1.2, r * 0.09); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -r * 0.95, r * 0.4, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  ctx.fillStyle = 'rgba(255,130,150,0.55)';
  ctx.beginPath(); ctx.arc(-r * 0.68, -r * 0.82, r * 0.13, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.68, -r * 0.82, r * 0.13, 0, 7); ctx.fill();
  ctx.restore();
}

export function drawNumberLine(ctx, m, toScreen, s, now, born, st) {
  const t = now / 1000;
  const grow = easeOut((now - born) / 500);
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * grow;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const [X0, Y] = toScreen(m.x0, m.y), [X1] = toScreen(m.x1, m.y);
  const G = m.g * s;
  const lw = Math.max(2, 3 * s);
  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(X0 + 6, Y); ctx.lineTo(X1 - 6, Y); ctx.stroke();
  const ah = Math.max(9, Math.min(16, G * 0.3));
  for (const [x, d] of [[X0, -1], [X1, 1]]) {
    ctx.beginPath(); ctx.moveTo(x, Y); ctx.lineTo(x - d * ah, Y - ah * 0.6); ctx.lineTo(x - d * ah, Y + ah * 0.6); ctx.closePath(); ctx.fill();
  }
  // ticks and numbers
  const th = Math.max(7, Math.min(14, G * 0.22));
  const fs = Math.max(11, Math.min(20, G * 0.36));
  const every = G < 22 ? Math.ceil(22 / G) : 1;
  ctx.font = `600 ${fs}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let k = 0; k < m.n; k++) {
    const [x] = toScreen(m.xOf(k), m.y);
    const zero = Math.abs(m.val(k)) < 1e-9;
    ctx.lineWidth = zero ? lw * 1.3 : lw * 0.8;
    ctx.beginPath(); ctx.moveTo(x, Y - th * (zero ? 1.3 : 1)); ctx.lineTo(x, Y + th * (zero ? 1.3 : 1)); ctx.stroke();
    if (k % every === 0) { ctx.fillStyle = zero ? '#ffd23f' : 'rgba(255,255,255,0.9)'; ctx.fillText(fmt(m.val(k)), x, Y + th * 1.4 + 3); }
  }
  // marked values
  for (const f of m.dots) {
    const [x] = toScreen(m.xOf(f), m.y);
    const pulse = 1 + 0.12 * Math.sin(t * 3 + f);
    const gl = ctx.createRadialGradient(x, Y, 1, x, Y, th * 2.4 * pulse);
    gl.addColorStop(0, 'rgba(255,90,95,0.55)'); gl.addColorStop(1, 'rgba(255,90,95,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, Y, th * 2.4 * pulse, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff5a5f'; ctx.beginPath(); ctx.arc(x, Y, Math.max(4, th * 0.6), 0, 7); ctx.fill();
    const v = m.val(f);
    if (Math.abs(f - Math.round(f)) > 0.08) { ctx.fillStyle = '#ff8a8d'; ctx.textBaseline = 'bottom'; ctx.fillText(fmt(Math.round(v * 10) / 10), x, Y - th * 1.5); ctx.textBaseline = 'top'; }
  }
  // drawn hops: dashed arcs with their size
  const arc = (from, to, above, p) => {
    const [xa] = toScreen(m.xOf(from), m.y), [xb] = toScreen(m.xOf(to), m.y);
    const hgt = Math.min(G * 2.2, Math.abs(xb - xa) * 0.45 + G * 0.3) * (above ? -1 : 1);
    const base = above ? Y - th * 0.3 : Y + th * 1.6 + fs + 4; // backward hops run under the numbers
    const x = xa + (xb - xa) * p, y = base + 4 * hgt * p * (1 - p);
    return [x, y, hgt];
  };
  ctx.setLineDash([5, 5]); ctx.lineWidth = Math.max(1.5, 2 * s);
  for (const h0 of m.hops) {
    const h = { ...h0, above: h0.to > h0.from ? 1 : 0 };
    ctx.strokeStyle = h.above ? 'rgba(255,210,63,0.75)' : 'rgba(255,138,122,0.8)';
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) { const [x, y] = arc(h.from, h.to, h.above, i / 24); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    const [xe, ye] = arc(h.from, h.to, h.above, 1), [xp, yp] = arc(h.from, h.to, h.above, 0.93);
    const ang = Math.atan2(ye - yp, xe - xp);
    ctx.setLineDash([]); ctx.fillStyle = h.above ? 'rgba(255,210,63,0.9)' : 'rgba(255,138,122,0.95)';
    ctx.beginPath(); ctx.moveTo(xe, ye); ctx.lineTo(xe - Math.cos(ang - 0.5) * 9, ye - Math.sin(ang - 0.5) * 9); ctx.lineTo(xe - Math.cos(ang + 0.5) * 9, ye - Math.sin(ang + 0.5) * 9); ctx.closePath(); ctx.fill();
    ctx.setLineDash([5, 5]);
    const [xm, ym] = arc(h.from, h.to, h.above, 0.5);
    const d = (h.to - h.from) * m.step;
    ctx.fillStyle = h.above ? '#ffd23f' : '#ff8a7a'; ctx.font = `700 ${fs}px Inter, system-ui, sans-serif`; ctx.textBaseline = h.above ? 'bottom' : 'top';
    ctx.fillText((d >= 0 ? '+' : '−') + fmt(Math.abs(d)), xm, ym + (h.above ? -4 : 4));
  }
  ctx.setLineDash([]);
  // the frog
  const S = frogState(m, st, t);
  const r = Math.max(9, Math.min(20, G * 0.32));
  let fx, fy, squash = 0, face = 1;
  if (S.at != null) {
    [fx] = toScreen(m.xOf(S.at), m.y); fy = Y - th * 0.2;
    squash = 0.15 * Math.max(0, Math.sin(t * 2.2)) ** 8; // a little breathing bounce
  } else {
    const h = S.hop, p = easeInOut(h.p);
    const [xa] = toScreen(m.xOf(h.from), m.y), [xb] = toScreen(m.xOf(h.to), m.y);
    const hgt = Math.min(G * 2.6, Math.abs(xb - xa) * 0.5 + G * 0.5);
    fx = xa + (xb - xa) * p; fy = Y - th * 0.2 - 4 * hgt * p * (1 - p);
    face = xb >= xa ? 1 : -1;
    squash = h.p < 0.12 ? (0.12 - h.p) * 6 : h.p > 0.9 ? (h.p - 0.9) * 8 : -0.15;
    // where it lands
    ctx.fillStyle = 'rgba(61,220,151,0.25)'; ctx.beginPath(); ctx.ellipse(xb, Y, r * 1.2, r * 0.3, 0, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(fx, Y + 1, r * 0.9, r * 0.22, 0, 0, 7); ctx.fill();
  drawFrog(ctx, fx, fy, r, t, squash, st.face = (S.at == null ? face : st.face || 1));
  // equation
  if (S.eq) {
    const ef = Math.max(15, Math.min(28, G * 0.5));
    ctx.font = `800 ${ef}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    // under the line, below the numbers and any backward hops (above is where the frog jumps)
    const back = m.hops.some((h) => h.to < h.from) ? Math.min(G * 2.2, G * 1.4) + 6 : 0;
    const topY = Y + th * 1.6 + fs + 10 + back;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillText(S.eq, (X0 + X1) / 2 + 1, topY + 1);
    ctx.fillStyle = '#ffffff'; ctx.fillText(S.eq, (X0 + X1) / 2, topY);
  }
  ctx.restore();
}
const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
