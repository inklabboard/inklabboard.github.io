import { anim, easeOut } from './util.js';
// Function graph panel: grid + axes, explicit / vertical / implicit curves,
// parameters (A, B, k, ...) with sliders, key points (roots, extrema, intercepts),
// intersections and hover tracing.

import { parseEquation, fmtNum } from './mathparse.js';

export const CURVE_COLORS = ['#ff4f63', '#5fb6ff', '#ffd23f', '#3ddc97', '#c08bff', '#ff9f43', '#5ee7ff', '#ff7ac6'];

const cache = new Map(); // src -> parsed equation
export function getEq(src) {
  if (!cache.has(src)) cache.set(src, parseEquation(src));
  return cache.get(src);
}

export function newGraph(x, y, w, h) {
  return {
    type: 'graph', x, y, w, h,
    view: { cx: 0, cy: 0, ppu: 0 }, // ppu 0 = auto
    curves: [], params: {}, keyPoints: false, grid: true,
  };
}

export function addCurve(g, src, color) {
  const eq = getEq(src);
  if (!eq.ok) return null;
  const used = new Set(g.curves.map((c) => c.color));
  const col = color || CURVE_COLORS.find((c) => !used.has(c)) || CURVE_COLORS[g.curves.length % CURVE_COLORS.length];
  const c = { id: Math.random().toString(36).slice(2, 9), src: eq.text, color: col, visible: true, _born: performance.now() };
  if (!g._born) g._born = performance.now();
  anim.kick(1600);
  g.curves.push(c);
  syncParams(g);
  return c;
}
export function syncParams(g) {
  const need = new Set();
  for (const c of g.curves) { const eq = getEq(c.src); if (eq.ok) eq.params.forEach((p) => need.add(p)); }
  for (const p of need) if (!g.params[p]) g.params[p] = { v: 1, min: -5, max: 5, step: 0.1, play: false, dir: 1 };
  for (const p of Object.keys(g.params)) if (!need.has(p)) delete g.params[p];
}

function niceStep(raw) {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}
export function ppuOf(g, wPx) {
  return g.view.ppu || wPx / 14; // default ~14 units across
}

// Draw graph in screen rect (sx, sy, sw, sh); zoom = screen px per world px
export function drawGraph(ctx, g, sx, sy, sw, sh, zoom, hover) {
  const ppu = ppuOf(g, g.w) * zoom;
  const ox = sx + sw / 2 - g.view.cx * ppu;
  const oy = sy + sh / 2 + g.view.cy * ppu;
  const toX = (x) => ox + x * ppu, toY = (y) => oy - y * ppu;
  const fromX = (X) => (X - ox) / ppu, fromY = (Y) => (oy - Y) / ppu;
  ctx.save();
  const now = performance.now();
  const born = g._born ? easeOut((now - g._born) / 450) : 1;
  ctx.globalAlpha = born;
  // panel (the board shows through, like the video)
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.fillStyle = 'rgba(28, 36, 44, 0.42)';
  ctx.fill();
  ctx.clip();

  const env = { x: 0, y: 0 };
  for (const [k, p] of Object.entries(g.params)) env[k] = p.v;

  // grid
  const step = niceStep(60 / ppu);
  const x0 = fromX(sx), x1 = fromX(sx + sw), y0 = fromY(sy + sh), y1 = fromY(sy);
  if (g.grid) {
    ctx.lineWidth = 1;
    const minor = step / 5;
    if (minor * ppu > 22) {
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      for (let x = Math.ceil(x0 / minor) * minor; x <= x1; x += minor) { const X = Math.round(toX(x)) + 0.5; ctx.moveTo(X, sy); ctx.lineTo(X, sy + sh); }
      for (let y = Math.ceil(y0 / minor) * minor; y <= y1; y += minor) { const Y = Math.round(toY(y)) + 0.5; ctx.moveTo(sx, Y); ctx.lineTo(sx + sw, Y); }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) { const X = Math.round(toX(x)) + 0.5; ctx.moveTo(X, sy); ctx.lineTo(X, sy + sh); }
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) { const Y = Math.round(toY(y)) + 0.5; ctx.moveTo(sx, Y); ctx.lineTo(sx + sw, Y); }
    ctx.stroke();
  }
  // axes
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.6;
  const AX = Math.min(Math.max(toY(0), sy + 2), sy + sh - 2), AY = Math.min(Math.max(toX(0), sx + 2), sx + sw - 2);
  ctx.beginPath();
  ctx.moveTo(sx, AX); ctx.lineTo(sx + sw, AX);
  ctx.moveTo(AY, sy + sh); ctx.lineTo(AY, sy);
  ctx.stroke();
  // arrows
  ctx.beginPath();
  ctx.moveTo(sx + sw - 2, AX); ctx.lineTo(sx + sw - 11, AX - 5); ctx.lineTo(sx + sw - 11, AX + 5);
  ctx.moveTo(AY, sy + 2); ctx.lineTo(AY - 5, sy + 11); ctx.lineTo(AY + 5, sy + 11);
  ctx.fill();
  const fs = Math.max(10, Math.min(14, 11 * zoom));
  ctx.font = `${fs}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) {
    if (Math.abs(x) < step / 2) continue;
    const X = toX(x);
    if (X < sx + 10 || X > sx + sw - 14) continue;
    ctx.fillText(fmtTick(x, step), X, Math.min(AX + 4, sy + sh - fs - 2));
  }
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) {
    if (Math.abs(y) < step / 2) continue;
    const Y = toY(y);
    if (Y < sy + 14 || Y > sy + sh - 8) continue;
    ctx.fillText(fmtTick(y, step), Math.max(AY - 5, sx + 28), Y);
  }
  ctx.font = `italic ${fs + 2}px "Times New Roman", serif`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'right'; ctx.textBaseline = 'top';
  ctx.fillText('x', sx + sw - 6, AX + 6);
  ctx.textAlign = 'left';
  ctx.fillText('y', AY + 8, sy + 4);
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('O', AY + 4 > sx + sw ? AY : AY - 14, AX + fs + 4);

  // curves (each one draws itself in from left to right when it is new)
  const lw = Math.max(1.8, 2.2 * zoom);
  const labels = [];
  const samples = {};
  for (const c of g.curves) {
    if (!c.visible) continue;
    const eq = getEq(c.src);
    if (!eq.ok) continue;
    ctx.strokeStyle = c.color;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    const prog = c._born ? easeOut((now - c._born - 250) / 1000) : 1;
    ctx.beginPath();
    if (eq.kind === 'y') {
      const pts = [];
      let pen = false, prevY = null;
      for (let X = sx - 1; X <= sx - 1 + (sw + 2) * prog; X += 1) {
        env.x = fromX(X);
        const y = eq.fn(env);
        if (!Number.isFinite(y)) { pen = false; prevY = null; pts.push(null); continue; }
        const Y = toY(y);
        if (prevY !== null && Math.abs(Y - prevY) > sh * 1.5) pen = false; // asymptote
        const Yc = Math.max(-1e5, Math.min(1e5, Y));
        if (pen) ctx.lineTo(X, Yc); else ctx.moveTo(X, Yc);
        pen = true; prevY = Y;
        pts.push([env.x, y]);
      }
      samples[c.id] = pts;
      // label near right edge where visible
      for (let i = pts.length - 30; i > pts.length / 2; i -= 4) {
        const p = pts[i];
        if (p && toY(p[1]) > sy + 16 && toY(p[1]) < sy + sh - 16) { labels.push({ c, eq, X: toX(p[0]), Y: toY(p[1]) }); break; }
      }
    } else if (eq.kind === 'x') {
      env.y = 0;
      // x = g(y) : sample along y
      let pen = false;
      for (let Y = sy - 1; Y <= sy + sh + 1; Y += 1) {
        env.y = fromY(Y);
        const x = eq.fn(env);
        if (!Number.isFinite(x)) { pen = false; continue; }
        const X = toX(x);
        if (pen) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
        pen = true;
      }
      // label near the top, just left of the line
      env.y = fromY(sy + 30);
      const lx = eq.fn(env);
      if (Number.isFinite(lx) && toX(lx) > sx + 40 && toX(lx) < sx + sw) labels.push({ c, eq, X: toX(lx) - 6, Y: sy + 30 });
    } else if (eq.kind === 'ineq') {
      // shade where the inequality holds (sweeps in like the curves), boundary dashed when strict
      const cell = 5, reach = sx + sw * prog;
      ctx.beginPath();
      for (let X = sx; X < reach; X += cell) for (let Y = sy; Y < sy + sh; Y += cell) {
        env.x = fromX(X + cell / 2); env.y = fromY(Y + cell / 2);
        const d = eq.fn(env);
        if (Number.isFinite(d) && eq.test(d)) ctx.rect(X, Y, cell, cell);
      }
      ctx.save(); ctx.globalAlpha *= 0.2; ctx.fillStyle = c.color; ctx.fill(); ctx.restore();
      ctx.beginPath();
      if (eq.strict) ctx.setLineDash([7, 6]);
      marching(ctx, eq.fn, env, sx, sy, sw, sh, fromX, fromY, true);
      // label bottom-right (top-right is where the sliders live)
      labels.push({ c, eq, X: sx + sw - 8, Y: sy + sh - 4 - 20 * labels.filter((l) => l.fixed).length, fixed: true });
    } else {
      marching(ctx, eq.fn, env, sx, sy, sw, sh, fromX, fromY);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // labels
  ctx.font = `italic ${Math.max(13, 15 * zoom)}px "Times New Roman", serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  for (const l of labels) {
    ctx.fillStyle = l.c.color;
    ctx.fillText(l.eq.label, Math.min(l.X, sx + sw - 6), l.Y - 6);
  }

  // plotted points: A(2, 3)
  if (g.points && g.points.length) {
    ctx.font = `italic ${Math.max(12, 14 * zoom)}px "Times New Roman", serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    for (const p of g.points) {
      const X = toX(p.x), Y = toY(p.y);
      if (X < sx - 6 || X > sx + sw + 6 || Y < sy - 6 || Y > sy + sh + 6) continue;
      const pop = p._born ? easeOut((now - p._born) / 400) : 1;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(X, Y, 5 * pop, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.globalAlpha = born * pop;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${p.label ? p.label : ''}(${fmt2(p.x)}, ${fmt2(p.y)})`, X + 7, Y - 5);
      ctx.globalAlpha = born;
    }
  }

  // key points
  if (g.keyPoints) {
    const pts = keyPoints(g, samples, env);
    ctx.font = `${Math.max(10, 11 * zoom)}px system-ui, sans-serif`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    for (const p of pts) {
      const X = toX(p.x), Y = toY(p.y);
      if (X < sx || X > sx + sw || Y < sy || Y > sy + sh) continue;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(X, Y, 4.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#0b1218'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(`(${fmt2(p.x)}, ${fmt2(p.y)})`, X + 6, Y - 4);
    }
  }

  // hover trace
  if (hover && hover.inside) {
    const xv = fromX(hover.X);
    let best = null;
    for (const c of g.curves) {
      const eq = getEq(c.src);
      if (!eq.ok || eq.kind !== 'y' || !c.visible) continue;
      env.x = xv;
      const y = eq.fn(env);
      if (!Number.isFinite(y)) continue;
      const d = Math.abs(toY(y) - hover.Y);
      if (!best || d < best.d) best = { d, y, c };
    }
    if (best && best.d < 40) {
      const X = toX(xv), Y = toY(best.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X, AX); ctx.lineTo(X, Y); ctx.lineTo(AY, Y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = best.c.color;
      ctx.beginPath(); ctx.arc(X, Y, 5, 0, 7); ctx.fill();
      const txt = `(${fmt2(xv)}, ${fmt2(best.y)})`;
      ctx.font = '12px system-ui, sans-serif';
      const tw = ctx.measureText(txt).width;
      ctx.fillStyle = 'rgba(10,16,22,0.85)';
      ctx.fillRect(X + 8, Y - 26, tw + 10, 20);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, X + 13, Y - 16);
    }
  }
  ctx.restore();
  // frame
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
}

function fmtTick(v, step) {
  const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return Number(v.toFixed(dec)).toString();
}
const fmt2 = (v) => fmtNum(Math.round(v * 100) / 100);

function marching(ctx, F, env, sx, sy, sw, sh, fromX, fromY, chain) {
  const cell = 4;
  const segs = [];
  const nx = Math.ceil(sw / cell) + 1, ny = Math.ceil(sh / cell) + 1;
  const vals = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    env.x = fromX(sx + i * cell); env.y = fromY(sy + j * cell);
    vals[j * nx + i] = F(env);
  }
  const lerpE = (a, b) => (Math.abs(a - b) < 1e-12 ? 0.5 : a / (a - b));
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = vals[j * nx + i], b = vals[j * nx + i + 1], c = vals[(j + 1) * nx + i + 1], d = vals[(j + 1) * nx + i];
    if (![a, b, c, d].every(Number.isFinite)) continue;
    const X = sx + i * cell, Y = sy + j * cell;
    const pts = [];
    if ((a > 0) !== (b > 0)) pts.push([X + lerpE(a, b) * cell, Y]);
    if ((b > 0) !== (c > 0)) pts.push([X + cell, Y + lerpE(b, c) * cell]);
    if ((d > 0) !== (c > 0)) pts.push([X + lerpE(d, c) * cell, Y + cell]);
    if ((a > 0) !== (d > 0)) pts.push([X, Y + lerpE(a, d) * cell]);
    // reject sign flips across poles (e.g. 1/x): values huge with opposite sign
    const m = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
    const mn = Math.min(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
    if (m > 1e3 * (mn + 1)) continue;
    if (pts.length >= 2) segs.push([pts[0], pts[1]]);
    if (pts.length === 4) segs.push([pts[2], pts[3]]);
  }
  if (!chain) { for (const [p, q] of segs) { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); } return; }
  // join the little cell segments into long polylines so dash patterns run continuously
  const key = (p) => p[0].toFixed(2) + ',' + p[1].toFixed(2);
  const at = new Map();
  segs.forEach((sg, k) => { for (const p of sg) { const K = key(p); if (!at.has(K)) at.set(K, []); at.get(K).push(k); } });
  const used = new Uint8Array(segs.length);
  const extend = (line, p) => {
    for (;;) {
      const next = (at.get(key(p)) || []).find((k) => !used[k]);
      if (next === undefined) return;
      used[next] = 1;
      const [u, v] = segs[next];
      p = key(u) === key(p) ? v : u;
      line.push(p);
    }
  };
  for (let k = 0; k < segs.length; k++) {
    if (used[k]) continue;
    used[k] = 1;
    const fwd = [segs[k][1]]; extend(fwd, segs[k][1]);
    const back = [segs[k][0]]; extend(back, segs[k][0]);
    const line = back.reverse().concat(fwd);
    ctx.moveTo(line[0][0], line[0][1]);
    for (let i = 1; i < line.length; i++) ctx.lineTo(line[i][0], line[i][1]);
  }
}

function keyPoints(g, samples, env) {
  const out = [];
  const explicit = g.curves.filter((c) => c.visible && getEq(c.src).ok && getEq(c.src).kind === 'y');
  for (const c of explicit) {
    const eq = getEq(c.src);
    const pts = samples[c.id] || [];
    const f = (x) => { env.x = x; return eq.fn(env); };
    // y-intercept
    const y0 = f(0);
    if (Number.isFinite(y0)) out.push({ x: 0, y: y0, color: c.color });
    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
      if (!p0 || !p1 || !p2) continue;
      // roots
      if ((p0[1] > 0) !== (p1[1] > 0) && Math.abs(p1[1] - p0[1]) < 1e3) {
        const r = bisect(f, p0[0], p1[0]);
        if (r !== null) out.push({ x: r, y: 0, color: c.color });
      }
      // extrema
      const d1 = p1[1] - p0[1], d2 = p2[1] - p1[1];
      if (d1 * d2 < 0 && Math.abs(d1) < 1e2) {
        const x = golden(f, p0[0], p2[0], d1 > 0);
        out.push({ x, y: f(x), color: c.color });
      }
    }
  }
  // pairwise intersections
  for (let a = 0; a < explicit.length; a++) for (let b = a + 1; b < explicit.length; b++) {
    const A = samples[explicit[a].id] || [], B = samples[explicit[b].id] || [];
    const ea = getEq(explicit[a].src), eb = getEq(explicit[b].src);
    const h = (x) => { env.x = x; const v = ea.fn(env) - eb.fn(env); return v; };
    for (let i = 1; i < Math.min(A.length, B.length); i++) {
      if (!A[i] || !B[i] || !A[i - 1] || !B[i - 1]) continue;
      const s0 = A[i - 1][1] - B[i - 1][1], s1 = A[i][1] - B[i][1];
      if ((s0 > 0) !== (s1 > 0)) {
        const r = bisect(h, A[i - 1][0], A[i][0]);
        if (r !== null) { env.x = r; out.push({ x: r, y: ea.fn(env), color: '#ffffff' }); }
      }
    }
  }
  // dedupe
  const res = [];
  for (const p of out) if (Number.isFinite(p.y) && !res.some((q) => Math.abs(q.x - p.x) < 1e-3 && Math.abs(q.y - p.y) < 1e-3)) res.push(p);
  return res.slice(0, 60);
}
function bisect(f, a, b) {
  let fa = f(a);
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2, fm = f(m);
    if (!Number.isFinite(fm)) return null;
    if ((fa > 0) === (fm > 0)) { a = m; fa = fm; } else b = m;
  }
  const r = (a + b) / 2;
  return Math.abs(f(r)) < 1e-6 ? r : null;
}
function golden(f, a, b, max) {
  const g = (Math.sqrt(5) - 1) / 2;
  const s = max ? -1 : 1;
  let c = b - g * (b - a), d = a + g * (b - a);
  for (let i = 0; i < 40; i++) {
    if (s * f(c) < s * f(d)) b = d; else a = c;
    c = b - g * (b - a); d = a + g * (b - a);
  }
  return (a + b) / 2;
}
