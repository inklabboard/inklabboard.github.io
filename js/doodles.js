// Doodles: childish drawings (stick figure, smiley, sun, house, tree, flower, heart, star,
// cloud) are recognised from their strokes and redrawn on the playground as polished,
// living versions. Pure geometry heuristics, no ML, works offline.

import { bbox, dist, rdp, pathLength } from './util.js';
import { snapShape } from './shapes.js';

// ---------- stroke features ----------
function info(s) {
  const pts = s.pts;
  const b = bbox(pts);
  const size = Math.max(b.w, b.h) || 1;
  const L = pathLength(pts);
  const gap = dist(pts[0], pts[pts.length - 1]);
  const closed = gap < 0.32 * size && L > 2.2 * size;
  const straight = gap / (L || 1) > 0.9;
  // roundness: spread of distance from the centre
  let mean = 0;
  const rs = pts.map((p) => Math.hypot(p[0] - b.cx, p[1] - b.cy));
  rs.forEach((r) => (mean += r));
  mean /= rs.length || 1;
  let v = 0;
  rs.forEach((r) => (v += (r - mean) ** 2));
  const cv = Math.sqrt(v / (rs.length || 1)) / (mean || 1);
  const ar = b.w / (b.h || 1);
  const round = closed && ar > 0.5 && ar < 2 && cv < 0.24;
  let snap = null;
  try { snap = snapShape(pts); } catch { snap = null; }
  return { s, pts, b, size, L, closed, straight, round, cv, kind: snap ? snap.kind : null };
}
const inside = (b, x, y, pad = 0) => x > b.minX - pad && x < b.maxX + pad && y > b.minY - pad && y < b.maxY + pad;
const within = (inner, outer, pad = 0) => inner.minX > outer.minX - pad && inner.maxX < outer.maxX + pad && inner.minY > outer.minY - pad && inner.maxY < outer.maxY + pad;

// bumps along a closed outline (clouds, petal rings)
function bumps(pts, b) {
  const n = 72, prof = new Array(n).fill(0);
  for (const p of pts) {
    const a = Math.atan2(p[1] - b.cy, p[0] - b.cx);
    const k = Math.floor(((a + Math.PI) / (2 * Math.PI)) * n) % n;
    prof[k] = Math.max(prof[k], Math.hypot((p[0] - b.cx) / (b.w || 1), (p[1] - b.cy) / (b.h || 1)));
  }
  for (let i = 0; i < n; i++) if (!prof[i]) prof[i] = prof[(i + n - 1) % n];
  const sm = prof.map((_, i) => (prof[(i + n - 2) % n] + prof[(i + n - 1) % n] + prof[i] + prof[(i + 1) % n] + prof[(i + 2) % n]) / 5);
  let peaks = 0;
  for (let i = 0; i < n; i++) {
    const v = sm[i];
    if (v < sm[(i + n - 1) % n] || v < sm[(i + 1) % n]) continue;
    let lo = Infinity;
    for (let d = 1; d <= 6; d++) lo = Math.min(lo, sm[(i + d) % n], sm[(i + n - d) % n]);
    if (v - lo > 0.035) { peaks++; i += 3; }
  }
  return peaks;
}

// ---------- recognisers ----------
const R = {
  smiley(I, B) {
    const main = I.filter((x) => x.round).sort((a, b) => b.size - a.size)[0];
    if (!main || main.size < 0.85 * Math.max(B.w, B.h)) return null;
    const rest = I.filter((x) => x !== main);
    if (rest.length < 2) return null;
    if (!rest.every((x) => inside(main.b, x.b.cx, x.b.cy) && x.size < 0.65 * main.size)) return null;
    return { kind: 'smiley' };
  },
  sun(I, B) {
    const main = I.filter((x) => x.round && x.size > 0.25 * Math.max(B.w, B.h)).sort((a, b) => b.size - a.size)[0];
    if (!main) return null;
    const c = [main.b.cx, main.b.cy], r = main.size / 2;
    let rays = 0;
    for (const x of I) {
      if (x === main || inside(main.b, x.b.cx, x.b.cy, -r * 0.15)) continue;
      if (x.closed || x.size > 1.6 * r) return null;
      const a = x.pts[0], z = x.pts[x.pts.length - 1];
      const dir = [z[0] - a[0], z[1] - a[1]], rad = [x.b.cx - c[0], x.b.cy - c[1]];
      const cos = Math.abs(dir[0] * rad[0] + dir[1] * rad[1]) / ((Math.hypot(...dir) * Math.hypot(...rad)) || 1);
      const d = Math.hypot(...rad);
      if (cos > 0.6 && d > r * 0.9 && d < r * 2.6) rays++;
    }
    return rays >= 4 ? { kind: 'sun' } : null;
  },
  flower(I, B) {
    const cands = I.filter((x) => x.round);
    for (const c of cands) {
      const r = c.size / 2;
      const petals = I.filter((x) => x !== c && x.closed && x.size < 3.2 * r && x.size > 0.3 * r && Math.hypot(x.b.cx - c.b.cx, x.b.cy - c.b.cy) > 0.5 * r && Math.hypot(x.b.cx - c.b.cx, x.b.cy - c.b.cy) < 3.2 * r);
      const ring = I.find((x) => x !== c && x.closed && within(c.b, x.b, 2) && x.size > 1.6 * c.size && bumps(x.pts, x.b) >= 4);
      if (petals.length >= 3 || ring) return { kind: 'flower' };
    }
    return null;
  },
  house(I, B) {
    for (const body of I.filter((x) => ['rectangle', 'square', 'quadrilateral'].includes(x.kind) && x.size > 0.35 * Math.max(B.w, B.h))) {
      const bb = body.b;
      const roof = I.find((x) => {
        if (x === body) return false;
        const v = rdp(x.pts, x.size * 0.12);
        const apexUp = v.length >= 3 && v.length <= 5 && (() => {
          const top = v.reduce((m, p) => (p[1] < m[1] ? p : m), v[0]);
          return top[0] > x.b.minX + x.b.w * 0.2 && top[0] < x.b.maxX - x.b.w * 0.2;
        })();
        return (x.kind === 'triangle' || apexUp) && x.b.maxY < bb.minY + bb.h * 0.35 && x.b.maxY > bb.minY - bb.h * 0.3 && x.b.w > 0.6 * bb.w && x.b.cx > bb.minX && x.b.cx < bb.maxX;
      });
      if (roof) return { kind: 'house' };
    }
    // one-stroke house outline: five corners with the apex on top
    if (I.length <= 3) {
      const big = I.sort((a, b) => b.size - a.size)[0];
      if (big.closed) {
        const v = rdp(big.pts, big.size * 0.08);
        const vv = dist(v[0], v[v.length - 1]) < big.size * 0.15 ? v.slice(0, -1) : v;
        // a pentagram crosses itself; a house outline does not
        const per = vv.reduce((acc, p, i) => acc + dist(p, vv[(i + 1) % vv.length]), 0);
        const cx0 = big.b.cx, cy0 = big.b.cy;
        const ring = vv.slice().sort((p, q) => Math.atan2(p[1] - cy0, p[0] - cx0) - Math.atan2(q[1] - cy0, q[0] - cx0));
        const outl = ring.reduce((acc, p, i) => acc + dist(p, ring[(i + 1) % ring.length]), 0);
        if (vv.length === 5 && per / outl < 1.15) {
          const top = vv.reduce((m, p) => (p[1] < m[1] ? p : m), vv[0]);
          const others = vv.filter((p) => p !== top);
          // a house has upright walls under its roof; a pentagon's lower sides slant in
          const byY = others.slice().sort((p, q) => p[1] - q[1]);
          const eaves = byY.slice(0, 2).sort((p, q) => p[0] - q[0]), feet = byY.slice(2).sort((p, q) => p[0] - q[0]);
          const upright = [0, 1].every((k) => Math.abs(feet[k][0] - eaves[k][0]) < 0.2 * Math.abs(feet[k][1] - eaves[k][1]));
          if (upright && top[0] > big.b.minX + big.b.w * 0.3 && top[0] < big.b.maxX - big.b.w * 0.3 && others.every((p) => p[1] > top[1] + big.b.h * 0.2)) return { kind: 'house' };
        }
      }
    }
    return null;
  },
  tree(I, B) {
    const crown = I.filter((x) => x.closed && x.size > 0.35 * Math.max(B.w, B.h) && x.b.cy < B.cy).sort((a, b) => b.size - a.size)[0];
    if (!crown) return null;
    const cb = crown.b;
    if (cb.w < 0.55 * B.w || cb.h > 0.8 * B.h) return null;
    const below = I.filter((x) => x !== crown && x.b.maxY > cb.maxY + cb.h * 0.2 && Math.abs(x.b.cx - cb.cx) < cb.w * 0.35);
    const trunkRect = below.find((x) => ['rectangle', 'quadrilateral'].includes(x.kind) && x.b.h > x.b.w && x.b.w < 0.6 * cb.w && x.b.minY < cb.maxY + cb.h * 0.25);
    const vert = below.filter((x) => x.straight && Math.abs(x.pts[x.pts.length - 1][0] - x.pts[0][0]) < 0.4 * Math.abs(x.pts[x.pts.length - 1][1] - x.pts[0][1]) && x.b.minY < cb.maxY + cb.h * 0.25);
    if (trunkRect || vert.length >= 2) {
      // a stick figure's legs splay out; tree trunks don't
      if (!trunkRect) {
        const [a, b] = vert;
        if (Math.abs(a.b.cx - b.b.cx) > 0.6 * cb.w) return null;
      }
      return { kind: 'tree' };
    }
    return null;
  },
  person(I, B) {
    if (B.h < 0.9 * B.w || I.length < 2) return null;
    const heads = I.filter((x) => (x.round || (x.closed && x.cv < 0.32)) && x.b.cy < B.minY + B.h * 0.45 && x.b.h < 0.45 * B.h && x.b.h > 0.08 * B.h);
    const head = heads.sort((a, b) => b.size - a.size)[0];
    if (!head) return null;
    const H = head.b;
    const hs = Math.max(H.w, H.h);
    // everything inside the head is face / hair
    const rest = I.filter((x) => x !== head && !within(x.b, H, hs * 0.15));
    if (!rest.length) return null;
    const low = Math.max(...rest.map((x) => x.b.maxY));
    if (low < H.maxY + 1.0 * H.h) return null;
    // the body starts at the head
    const neck = [H.cx, H.maxY];
    const touches = rest.some((x) => x.pts.some((p) => dist(p, neck) < hs * 0.6));
    if (!touches) return null;
    // two feet: points near the bottom spread apart
    const feet = rest.flatMap((x) => x.pts).filter((p) => p[1] > B.minY + B.h * 0.85);
    if (!feet.length) return null;
    const spread = Math.max(...feet.map((p) => p[0])) - Math.min(...feet.map((p) => p[0]));
    if (spread < 0.3 * H.w) return null;
    return { kind: 'person' };
  },
  heart(I, B) {
    const big = I.sort((a, b) => b.size - a.size)[0];
    if (!big.closed || big.size < 0.85 * Math.max(B.w, B.h) || I.length > 2) return null;
    const b = big.b, ar = b.w / (b.h || 1);
    if (ar < 0.7 || ar > 1.6) return null;
    const bottom = big.pts.reduce((m, p) => (p[1] > m[1] ? p : m), big.pts[0]);
    if (Math.abs(bottom[0] - b.cx) > 0.2 * b.w) return null;
    const mid = big.pts.filter((p) => Math.abs(p[0] - b.cx) < 0.1 * b.w && p[1] < b.cy);
    const dip = mid.length ? (Math.min(...mid.map((p) => p[1])) - b.minY) / b.h : 0.3;
    if (dip < 0.05) return null;
    const left = big.pts.filter((p) => p[0] < b.cx - 0.15 * b.w), right = big.pts.filter((p) => p[0] > b.cx + 0.15 * b.w);
    if (!left.length || !right.length) return null;
    const lt = Math.min(...left.map((p) => p[1])), rt = Math.min(...right.map((p) => p[1]));
    if (lt > b.minY + 0.2 * b.h || rt > b.minY + 0.2 * b.h) return null;
    // the bottom comes to a point, not a round curve
    const nearBottom = big.pts.filter((p) => p[1] > b.maxY - 0.12 * b.h);
    const bw = Math.max(...nearBottom.map((p) => p[0])) - Math.min(...nearBottom.map((p) => p[0]));
    if (bw > 0.35 * b.w) return null;
    return { kind: 'heart' };
  },
  star(I, B) {
    const big = I.sort((a, b) => b.size - a.size)[0];
    if (I.length > 2 || big.size < 0.85 * Math.max(B.w, B.h)) return null;
    const b = big.b, ar = b.w / (b.h || 1);
    if (ar < 0.7 || ar > 1.45) return null;
    let v = rdp(big.pts, big.size * 0.07);
    if (dist(v[0], v[v.length - 1]) < big.size * 0.15) v = v.slice(0, -1);
    const c = [b.cx, b.cy];
    if (v.length >= 9 && v.length <= 11) {
      const r = v.map((p) => dist(p, c));
      const outer = r.filter((_, i) => i % 2 === 0), inner = r.filter((_, i) => i % 2 === 1);
      const mo = Math.max(outer.reduce((a, x) => a + x, 0) / outer.length, inner.reduce((a, x) => a + x, 0) / inner.length);
      const mi = Math.min(outer.reduce((a, x) => a + x, 0) / outer.length, inner.reduce((a, x) => a + x, 0) / inner.length);
      if (mi / mo < 0.72) return { kind: 'star' };
    }
    if (v.length >= 5 && v.length <= 6) {
      // a pentagram crosses itself: the path is much longer than its outline
      const hullPer = v.reduce((a, p, i) => a + dist(p, v[(i + 1) % v.length]), 0);
      const sorted = v.slice().sort((p, q) => Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(q[1] - c[1], q[0] - c[0]));
      const outline = sorted.reduce((a, p, i) => a + dist(p, sorted[(i + 1) % sorted.length]), 0);
      if (hullPer / outline > 1.35) return { kind: 'star' };
    }
    return null;
  },
  cloud(I, B) {
    const big = I.sort((a, b) => b.size - a.size)[0];
    if (I.length > 2 || !big.closed || big.size < 0.85 * Math.max(B.w, B.h)) return null;
    const ar = big.b.w / (big.b.h || 1);
    if (ar < 1.2 || ar > 4) return null;
    // a box's corners look like bumps too: straight-sided outlines are not clouds
    if (rdp(big.pts, big.size * 0.035).length <= 7) return null;
    return bumps(big.pts, big.b) >= 4 ? { kind: 'cloud' } : null;
  },
};
const ORDER = ['smiley', 'sun', 'flower', 'house', 'tree', 'person', 'heart', 'star', 'cloud'];

export function recognizeDoodle(strokes, viewScale = 1) {
  const I = strokes.filter((s) => !s.hl && s.pts && s.pts.length > 2).map(info);
  if (!I.length) return null;
  const B = bbox(I.flatMap((x) => [[x.b.minX, x.b.minY], [x.b.maxX, x.b.maxY]]));
  if (Math.max(B.w, B.h) * viewScale < 60) return null; // too small: probably writing
  for (const k of ORDER) {
    const r = R[k](I.slice(), B);
    if (r) return { ...r, box: B };
  }
  return null;
}

export const DOODLE_NAMES = {
  person: 'a person', smiley: 'a smiley', sun: 'the sun', house: 'a house', tree: 'a tree',
  flower: 'a flower', heart: 'a heart', star: 'a star', cloud: 'a cloud',
};
// how each doodle lives in the playground
export const DOODLE_BODY = {
  person: 'walker', smiley: 'ball', house: 'block', tree: 'block', flower: 'block',
  sun: null, cloud: null, heart: null, star: null,
};

// ---------- the polished, animated versions ----------
const INK = '#ffffff';
export function drawDoodle(ctx, kind, cx, cy, w, h, t, st = {}) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const f = ART[kind];
  if (f) f(ctx, w, h, t, st);
  ctx.restore();
}
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); }
function outline(ctx, lw) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke(); }

const ART = {
  person(ctx, w, h, t, st) {
    const dir = st.dir || 1, ph = st.phase || 0, walking = st.walking, grabbed = st.grabbed;
    const hr = h * 0.12, top = -h / 2;
    const headY = top + hr + h * 0.01, neckY = headY + hr, hipY = top + h * 0.6, footY = h / 2;
    const lw = Math.max(2, h * 0.055), ol = Math.max(1, h * 0.008);
    // legs
    const swing = grabbed ? Math.sin(t * 12) * 0.5 : walking ? Math.sin(ph) * 0.45 : 0;
    const legL = footY - hipY;
    ctx.strokeStyle = '#33415c'; ctx.lineWidth = lw;
    for (const s of [1, -1]) {
      const a = swing * s;
      const fx = Math.sin(a) * legL, fy = hipY + Math.cos(a) * legL;
      ctx.beginPath(); ctx.moveTo(s * h * 0.025, hipY); ctx.lineTo(fx + s * h * 0.02, fy); ctx.stroke();
      ctx.fillStyle = '#1d2125';
      ctx.beginPath(); ctx.ellipse(fx + s * h * 0.02 + dir * h * 0.02, fy, h * 0.045, h * 0.022, 0, 0, Math.PI * 2); ctx.fill();
    }
    // arms (one waves when idle)
    const shY = neckY + h * 0.05, armL = h * 0.26;
    ctx.strokeStyle = '#ffd7b0'; ctx.lineWidth = lw * 0.8;
    for (const s of [1, -1]) {
      let a = grabbed ? 2.6 + Math.sin(t * 9 + s) * 0.3 : walking ? -swing * s * 0.9 : 0.25;
      if (st.waving && s === dir) a = 2.5 + Math.sin(t * 10) * 0.35;
      const ex = s * (h * 0.07 + Math.sin(a) * armL), ey = shY + Math.cos(a) * armL;
      ctx.beginPath(); ctx.moveTo(s * h * 0.07, shY); ctx.lineTo(ex, ey); ctx.stroke();
    }
    // body
    const tw = h * 0.2;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, neckY + h * 0.01, tw, hipY - neckY + h * 0.02, h * 0.05);
    ctx.fillStyle = '#4aa3ff'; ctx.fill(); outline(ctx, ol);
    // head
    circle(ctx, 0, headY, hr);
    ctx.fillStyle = '#ffd7b0'; ctx.fill(); outline(ctx, ol);
    // hair
    ctx.beginPath(); ctx.arc(0, headY, hr * 1.02, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = hr * 0.35; ctx.strokeStyle = '#6b4226'; ctx.stroke();
    // face looks where it walks
    const blink = (t % 3.4) < 0.12;
    ctx.fillStyle = '#1d2125';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(dir * hr * 0.25 + s * hr * 0.35, headY - hr * 0.05, hr * 0.11, blink ? hr * 0.02 : hr * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(dir * hr * 0.22, headY + hr * 0.25, hr * 0.35, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = '#1d2125'; ctx.lineWidth = Math.max(1, hr * 0.12); ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,140,0.45)';
    for (const s of [-1, 1]) { circle(ctx, dir * hr * 0.25 + s * hr * 0.55, headY + hr * 0.25, hr * 0.13); ctx.fill(); }
  },
  smiley(ctx, w, h, t) {
    const r = Math.min(w, h) / 2;
    circle(ctx, 0, 0, r);
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#fff3a6'); g.addColorStop(1, '#ffc928');
    ctx.fillStyle = g; ctx.fill(); outline(ctx, Math.max(1.5, r * 0.04));
    const blink = (t % 3.1) < 0.13;
    ctx.fillStyle = '#3a2a12';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * r * 0.33, -r * 0.2, r * 0.09, blink ? r * 0.015 : r * 0.15, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.arc(0, r * 0.05, r * 0.52, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.strokeStyle = '#3a2a12'; ctx.lineWidth = Math.max(1.5, r * 0.08); ctx.stroke();
    ctx.fillStyle = 'rgba(255,110,120,0.45)';
    for (const s of [-1, 1]) { circle(ctx, s * r * 0.6, r * 0.22, r * 0.12); ctx.fill(); }
  },
  sun(ctx, w, h, t) {
    const R = Math.min(w, h) * 0.3;
    const glow = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 2.4);
    glow.addColorStop(0, 'rgba(255,214,80,0.45)'); glow.addColorStop(1, 'rgba(255,214,80,0)');
    ctx.fillStyle = glow; circle(ctx, 0, 0, R * 2.4); ctx.fill();
    ctx.save(); ctx.rotate(t * 0.25);
    ctx.strokeStyle = '#ffb92e'; ctx.lineWidth = Math.max(2, R * 0.12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, L = i % 2 ? 1.45 : 1.7 + 0.08 * Math.sin(t * 3 + i);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * R * 1.2, Math.sin(a) * R * 1.2); ctx.lineTo(Math.cos(a) * R * L, Math.sin(a) * R * L); ctx.stroke();
    }
    ctx.restore();
    circle(ctx, 0, 0, R);
    const g = ctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R);
    g.addColorStop(0, '#fff2a0'); g.addColorStop(1, '#ffc23a');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = Math.max(1.2, R * 0.07);
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * R * 0.32, -R * 0.1, R * 0.14, 1.1 * Math.PI, 1.9 * Math.PI); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, R * 0.12, R * 0.35, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  },
  house(ctx, w, h, t) {
    const W = w * 0.8, wallTop = -h * 0.08, ol = Math.max(1.2, h * 0.012);
    // chimney + smoke
    const chx = W * 0.22, chTop = -h * 0.38;
    for (let i = 0; i < 3; i++) {
      const k = ((t * 0.35 + i / 3) % 1);
      ctx.fillStyle = `rgba(230,235,240,${0.55 * (1 - k)})`;
      circle(ctx, chx + Math.sin(k * 6 + i) * h * 0.03, chTop - k * h * 0.35, h * (0.035 + k * 0.05)); ctx.fill();
    }
    ctx.beginPath(); ctx.rect(chx - h * 0.04, chTop, h * 0.08, h * 0.2);
    ctx.fillStyle = '#b0574f'; ctx.fill(); outline(ctx, ol);
    // walls
    ctx.beginPath(); ctx.rect(-W / 2, wallTop, W, h / 2 - wallTop);
    ctx.fillStyle = '#ffe3b3'; ctx.fill(); outline(ctx, ol);
    // roof
    ctx.beginPath(); ctx.moveTo(-w / 2, wallTop + 2); ctx.lineTo(0, -h / 2); ctx.lineTo(w / 2, wallTop + 2); ctx.closePath();
    ctx.fillStyle = '#ff6b6b'; ctx.fill(); outline(ctx, ol);
    // door
    const dw = W * 0.22, dh = (h / 2 - wallTop) * 0.55;
    ctx.beginPath(); ctx.roundRect(-dw / 2, h / 2 - dh, dw, dh, [dw * 0.4, dw * 0.4, 0, 0]);
    ctx.fillStyle = '#8d5a3b'; ctx.fill(); outline(ctx, ol);
    ctx.fillStyle = '#ffd23f'; circle(ctx, dw * 0.25, h / 2 - dh * 0.45, Math.max(1.5, dw * 0.08)); ctx.fill();
    // windows with a warm glow
    const ws = W * 0.2, wy = wallTop + (h / 2 - wallTop) * 0.18;
    for (const s of [-1, 1]) {
      const x = s * W * 0.3 - ws / 2;
      ctx.beginPath(); ctx.rect(x, wy, ws, ws);
      ctx.fillStyle = `rgba(255,${200 + 20 * Math.sin(t * 2 + s)},120,0.95)`; ctx.fill(); outline(ctx, ol);
      ctx.beginPath(); ctx.moveTo(x + ws / 2, wy); ctx.lineTo(x + ws / 2, wy + ws); ctx.moveTo(x, wy + ws / 2); ctx.lineTo(x + ws, wy + ws / 2);
      ctx.strokeStyle = INK; ctx.lineWidth = ol; ctx.stroke();
    }
  },
  tree(ctx, w, h, t) {
    const ol = Math.max(1.2, h * 0.01);
    const tw = Math.max(6, w * 0.16), trunkTop = -h * 0.05;
    ctx.beginPath(); ctx.moveTo(-tw / 2, h / 2); ctx.lineTo(-tw * 0.35, trunkTop); ctx.lineTo(tw * 0.35, trunkTop); ctx.lineTo(tw / 2, h / 2); ctx.closePath();
    ctx.fillStyle = '#8b5a2b'; ctx.fill(); outline(ctx, ol);
    ctx.save();
    ctx.translate(0, trunkTop);
    ctx.rotate(Math.sin(t * 1.3) * 0.035);
    const cr = Math.min(w * 0.3, h * 0.24), cy = -h * 0.18;
    const blobs = [[0, cy - cr * 0.5, 1], [-cr * 0.85, cy, 0.85], [cr * 0.85, cy, 0.85], [-cr * 0.4, cy + cr * 0.45, 0.8], [cr * 0.45, cy + cr * 0.45, 0.8]];
    ctx.beginPath();
    for (const [x, y, k] of blobs) { ctx.moveTo(x + cr * k, y); ctx.arc(x, y, cr * k, 0, Math.PI * 2); }
    ctx.fillStyle = '#2fb37a'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = ol; ctx.stroke();
    ctx.beginPath();
    for (const [x, y, k] of blobs) { ctx.moveTo(x - cr * k * 0.15 + cr * k * 0.6, y - cr * k * 0.2); ctx.arc(x - cr * k * 0.15, y - cr * k * 0.2, cr * k * 0.6, 0, Math.PI * 2); }
    ctx.fillStyle = 'rgba(61,220,151,0.75)'; ctx.fill();
    ctx.fillStyle = '#ff4f63';
    for (const [x, y] of [[-cr * 0.6, cy - cr * 0.1], [cr * 0.5, cy - cr * 0.4], [cr * 0.15, cy + cr * 0.5]]) { circle(ctx, x, y, Math.max(2, cr * 0.1)); ctx.fill(); }
    ctx.restore();
  },
  flower(ctx, w, h, t) {
    const s = Math.min(w, h * 0.7);
    ctx.save();
    ctx.translate(0, h / 2);
    ctx.rotate(Math.sin(t * 1.6) * 0.06);
    const headY = -h * 0.7;
    ctx.strokeStyle = '#2fb37a'; ctx.lineWidth = Math.max(2, s * 0.05);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(s * 0.06, headY * 0.5, 0, headY); ctx.stroke();
    ctx.fillStyle = '#3ddc97';
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * s * 0.13, headY * 0.4, s * 0.14, s * 0.06, k * -0.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.translate(0, headY);
    ctx.rotate(t * 0.2);
    const pr = s * 0.2, pulse = 1 + 0.05 * Math.sin(t * 2.2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.ellipse(Math.cos(a) * pr * pulse, Math.sin(a) * pr * pulse, pr * 0.75, pr * 0.45, a, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? '#ff7ac6' : '#ff9fd6'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, s * 0.012); ctx.stroke();
    }
    circle(ctx, 0, 0, pr * 0.55); ctx.fillStyle = '#ffd23f'; ctx.fill(); outline(ctx, Math.max(1, s * 0.012));
    ctx.restore();
  },
  heart(ctx, w, h, t) {
    const s = Math.min(w, h) / 2;
    const ph = (t * 1.2) % 1, beat = 1 + 0.1 * Math.max(Math.sin(ph * Math.PI * 2), 0) ** 3;
    ctx.scale(beat, beat);
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.15, s * 0.05, -s * 0.7, -s * 0.95, 0, -s * 0.45);
    ctx.bezierCurveTo(s * 0.7, -s * 0.95, s * 1.15, s * 0.05, 0, s * 0.85);
    const g = ctx.createRadialGradient(-s * 0.35, -s * 0.35, s * 0.05, 0, 0, s);
    g.addColorStop(0, '#ff8a9a'); g.addColorStop(1, '#ff2e4f');
    ctx.fillStyle = g; ctx.fill(); outline(ctx, Math.max(1.5, s * 0.04));
    ctx.beginPath(); ctx.ellipse(-s * 0.42, -s * 0.38, s * 0.12, s * 0.07, -0.7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
  },
  star(ctx, w, h, t) {
    const R = Math.min(w, h) / 2, r = R * 0.45;
    ctx.save();
    ctx.rotate(Math.sin(t * 0.8) * 0.12);
    const k = 1 + 0.06 * Math.sin(t * 3);
    ctx.scale(k, k);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2, rr = i % 2 ? r : R;
      i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(0, -R * 0.2, R * 0.05, 0, 0, R);
    g.addColorStop(0, '#fff3a6'); g.addColorStop(1, '#ffc928');
    ctx.fillStyle = g; ctx.fill(); outline(ctx, Math.max(1.5, R * 0.04));
    ctx.restore();
    // sparkles
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.6, d = R * 1.25, al = Math.max(0, Math.sin(t * 2.5 + i * 1.9));
      const x = Math.cos(a) * d, y = Math.sin(a) * d, s = R * 0.12 * al;
      ctx.fillStyle = `rgba(255,255,255,${al})`;
      ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.lineTo(x + s * 0.5, y); ctx.lineTo(x, y + s * 2); ctx.lineTo(x - s * 0.5, y); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - s * 2, y); ctx.lineTo(x, y + s * 0.5); ctx.lineTo(x + s * 2, y); ctx.lineTo(x, y - s * 0.5); ctx.closePath(); ctx.fill();
    }
  },
  cloud(ctx, w, h, t) {
    const W = w / 2, H = h / 2;
    const puffs = [[-W * 0.55, H * 0.2, H * 0.55], [-W * 0.15, -H * 0.15, H * 0.8], [W * 0.3, -H * 0.05, H * 0.7], [W * 0.62, H * 0.25, H * 0.5], [0, H * 0.35, H * 0.55]];
    ctx.beginPath();
    for (const [x, y, r] of puffs) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.fillStyle = 'rgba(244,247,251,0.95)'; ctx.fill();
    ctx.beginPath();
    for (const [x, y, r] of puffs) { ctx.moveTo(x - r * 0.2 + r * 0.6, y - r * 0.25); ctx.arc(x - r * 0.2, y - r * 0.25, r * 0.6, 0, Math.PI * 2); }
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.fillStyle = 'rgba(120,140,160,0.18)';
    ctx.beginPath(); ctx.ellipse(0, H * 0.7, W * 0.85, H * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  },
};
