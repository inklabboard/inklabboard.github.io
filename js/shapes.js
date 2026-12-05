// Sketch understanding: 2D shape snapping (single strokes) and
// 3D solid recognition from multi-stroke sketches (cube, cuboid, prism, pyramid,
// tetrahedron, cylinder, cone, sphere).

import { bbox, unionBox, pathLength, rdp, dist } from './util.js';

function closedness(s) {
  const b = bbox(s);
  const diag = Math.hypot(b.w, b.h) || 1;
  return dist(s[0], s[s.length - 1]) / diag;
}
function ellipseFit(s) {
  const b = bbox(s);
  const a = b.w / 2 || 1, c = b.h / 2 || 1;
  let sum = 0, sum2 = 0;
  for (const p of s) {
    const r = Math.hypot((p[0] - b.cx) / a, (p[1] - b.cy) / c);
    sum += r; sum2 += r * r;
  }
  const m = sum / s.length;
  const dev = Math.sqrt(Math.max(0, sum2 / s.length - m * m));
  return { dev, box: b, mean: m };
}
// angular coverage of points around the bbox centre (how much of an ellipse is drawn)
function coverage(s, b) {
  const bins = new Uint8Array(24);
  for (const p of s) {
    const ang = Math.atan2((p[1] - b.cy) / (b.h || 1), (p[0] - b.cx) / (b.w || 1));
    bins[Math.floor(((ang + Math.PI) / (2 * Math.PI)) * 24) % 24] = 1;
  }
  return bins.reduce((a, c) => a + c, 0) / 24;
}
function maxTurn(poly) {
  let m = 0;
  for (let i = 1; i < poly.length - 1; i++) {
    const a = poly[i - 1], b = poly[i], c = poly[i + 1];
    const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let d = Math.abs(a2 - a1);
    if (d > Math.PI) d = 2 * Math.PI - d;
    m = Math.max(m, d);
  }
  return m;
}

// resample to n points equally spaced along the path
function resampleN(s, n) {
  const L = pathLength(s);
  if (L === 0) return s.slice(0, 1);
  const I = L / (n - 1), out = [s[0]];
  let D = 0;
  for (let i = 1; i < s.length; i++) {
    let a = s[i - 1];
    const b = s[i];
    let d = dist(a, b);
    while (D + d >= I && out.length < n) {
      const t = (I - D) / d;
      a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      out.push(a);
      d = dist(a, b);
      D = 0;
    }
    D += d;
  }
  while (out.length < n) out.push(s[s.length - 1]);
  return out;
}
// largest single-step turning angle at fixed arc-length resolution: corners spike, curves spread out
function cornerTurn(s) {
  return maxTurn(resampleN(s, 48));
}
function sag(s) {
  const a = s[0], b = s[s.length - 1];
  const c = dist(a, b) || 1;
  let m = 0;
  for (const p of s) m = Math.max(m, Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / c);
  return m / c;
}
function sampleEllipse(cx, cy, rx, ry, n = 64) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    out.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return out;
}
function densify(poly, step = 6) {
  const out = [poly[0]];
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i];
    const n = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}

// ---------- 2D snapping ----------
// a circle drawn quickly often isn't closed: an arc that goes at least ¾ of the way round
// and stays on one circle is a circle (callers opt in; small ones are the letter c)
export function arcCircle(pts) {
  if (pts.length < 8) return null;
  // least-squares circle fit (Kåsa)
  let sx = 0, sy = 0;
  for (const [x, y] of pts) { sx += x; sy += y; }
  const mx = sx / pts.length, my = sy / pts.length;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const [x, y] of pts) {
    const u = x - mx, v = y - my;
    suu += u * u; svv += v * v; suv += u * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-9) return null;
  const A = (suuu + suvv) / 2, B = (svvv + svuu) / 2;
  const uc = (A * svv - B * suv) / det, vc = (B * suu - A * suv) / det;
  const cx = mx + uc, cy = my + vc, r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / pts.length);
  if (!isFinite(r) || r <= 0) return null;
  let dev = 0;
  for (const [x, y] of pts) dev += (Math.hypot(x - cx, y - cy) - r) ** 2;
  dev = Math.sqrt(dev / pts.length) / r;
  if (dev > 0.13) return null;
  // how far round it goes: the biggest gap between point angles
  const angs = pts.map(([x, y]) => Math.atan2(y - cy, x - cx)).sort((a, b) => a - b);
  let gap = angs[0] + Math.PI * 2 - angs[angs.length - 1];
  for (let i = 1; i < angs.length; i++) gap = Math.max(gap, angs[i] - angs[i - 1]);
  if (gap > Math.PI * (dev < 0.08 ? 0.72 : 0.6)) return null; // a clean arc needs ~230°, a wobbly one ~250°
  // a spiral or a doubled-back scribble isn't a circle: the path is about one turn long
  const L = pathLength(pts);
  if (L > Math.PI * 2 * r * 1.35) return null;
  return { kind: 'circle', open: true, r, pts: sampleEllipse(cx, cy, r, r, 72) };
}
// a hand-drawn circle: a lumpy, roundish loop, often with a tail past where it started.
// Cut the tails at the closest pass, then the loop must be smooth (no corners) and fill its hull.
export function roundLoop(pts) {
  if (pts.length < 10) return null;
  const b0 = bbox(pts), diag = Math.hypot(b0.w, b0.h) || 1;
  const n = pts.length, k = Math.max(3, Math.floor(n * 0.35));
  let best = Infinity, bi = 0, bj = n - 1;
  for (let i = 0; i < k; i++) for (let j = n - k; j < n; j++) {
    if (j - i < n * 0.5) continue;
    const d = dist(pts[i], pts[j]);
    if (d < best) { best = d; bi = i; bj = j; }
  }
  if (best > diag * 0.26) return null;
  const loop = pts.slice(bi, bj + 1);
  const b = bbox(loop), ar = b.w / (b.h || 1);
  if (ar < 0.45 || ar > 2.2) return null;
  // smooth: at most a kink or two (where the loop closes), never the 3+ sharp corners of a polygon.
  // Turning is measured over short, even steps: a circle turns a little everywhere, a polygon a lot at its corners.
  const R = resampleN(loop, 64), turn = [];
  for (let i = 0; i < 64; i++) {
    const a = R[(i + 62) % 64], c0 = R[i], c = R[(i + 2) % 64];
    let d = Math.abs(Math.atan2(c[1] - c0[1], c[0] - c0[0]) - Math.atan2(c0[1] - a[1], c0[0] - a[0]));
    if (d > Math.PI) d = 2 * Math.PI - d;
    turn.push(d);
  }
  let corners = 0;
  for (let i = 0; i < 64; i++) {
    const t = turn[i];
    if (t > 0.8 && t >= turn[(i + 63) % 64] && t >= turn[(i + 1) % 64] && t >= turn[(i + 62) % 64] && t >= turn[(i + 2) % 64]) corners++;
  }
  if (corners > 2) return null;
  // a sharp corner that turns against the loop (the dip at a heart's top) is a dent, never an oval
  {
    const sg = [];
    for (let i = 0; i < 64; i++) { const a = R[(i + 62) % 64], c0 = R[i], c = R[(i + 2) % 64]; sg.push((c0[0] - a[0]) * (c[1] - c0[1]) - (c0[1] - a[1]) * (c[0] - c0[0])); }
    const tot = sg.reduce((x, y) => x + y, 0);
    if (turn.some((t, i) => t > 0.8 && sg[i] * tot < 0)) return null;
  }
  // round, not dented: the loop fills most of its convex hull
  const area = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
  const hull = (P) => {
    const q = P.slice().sort((u, v) => u[0] - v[0] || u[1] - v[1]);
    const cr = (o, a, c) => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]);
    const lo = [], up = [];
    for (const p of q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of q.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  };
  const ha = area(hull(loop));
  if (!ha || area(loop) / ha < 0.82) return null;
  // it fills its box like an ellipse does (π/4 ≈ 0.785), not like a box
  const fill = area(loop) / (b.w * b.h || 1);
  if (fill < 0.6 || fill > 0.9) return null;
  if (ar > 0.8 && ar < 1.25) { const r = (b.w + b.h) / 4; return { kind: 'circle', loose: true, pts: sampleEllipse(b.cx, b.cy, r, r, 72) }; }
  return { kind: 'ellipse', loose: true, pts: sampleEllipse(b.cx, b.cy, b.w / 2, b.h / 2, 72) };
}
// a sloppy triangle or box: overshooting tails, a gap where it should close, wobbly sides,
// rounded corners. Cut the tails, find the 3 or 4 real corners, check the sides are straight.
export function roughPolygon(pts) {
  if (pts.length < 10) return null;
  const b0 = bbox(pts), diag = Math.hypot(b0.w, b0.h) || 1;
  const n = pts.length, k = Math.max(3, Math.floor(n * 0.3));
  let best = Infinity, bi = 0, bj = n - 1;
  for (let i = 0; i < k; i++) for (let j = n - k; j < n; j++) {
    if (j - i < n * 0.5) continue;
    const d = dist(pts[i], pts[j]);
    if (d < best) { best = d; bi = i; bj = j; }
  }
  // the stroke crosses itself near the start: cut the tails there; otherwise it has a gap,
  // so keep all of it and let the gap close straight
  let loop;
  if (best <= diag * 0.07) loop = pts.slice(bi, bj + 1);
  else if (dist(pts[0], pts[n - 1]) <= diag * 0.3) loop = pts;
  else return null;
  if (pathLength(loop) < diag * 1.8) return null;
  const M = 96, R = resampleN(loop, M), w = 3;
  // turning over a short window, so a rounded corner still counts as one corner (signed: stars turn both ways)
  const turn = [], sgn = [];
  for (let i = 0; i < M; i++) {
    const a = R[(i - w + M) % M], c0 = R[i], c = R[(i + w) % M];
    let d = Math.atan2(c[1] - c0[1], c[0] - c0[0]) - Math.atan2(c0[1] - a[1], c0[0] - a[0]);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    turn.push(Math.abs(d)); sgn.push(Math.sign(d));
  }
  const cand = [];
  for (let i = 0; i < M; i++) {
    if (turn[i] < 0.62) continue;
    let peak = true;
    for (let o = 1; o <= 4 && peak; o++) if (turn[(i + o) % M] > turn[i] || turn[(i - o + M) % M] > turn[i]) peak = false;
    if (peak && !cand.some((j) => Math.min(Math.abs(j - i), M - Math.abs(j - i)) <= 4)) cand.push(i);
  }
  cand.sort((a, b) => a - b);
  // two corners a short side apart are one corner drawn with a bevel: keep the sharper
  for (let again = cand.length > 3 && cand.length !== 10; again;) {
    again = false;
    for (let c = 0; c < cand.length && cand.length > 3; c++) {
      const i = cand[c], j = cand[(c + 1) % cand.length];
      if (dist(R[i], R[j]) < diag * 0.12) { cand.splice(turn[i] >= turn[j] ? (c + 1) % cand.length : c, 1); again = true; break; }
    }
  }
  // a star: ten corners, turning out and in by turns
  if (cand.length === 10) {
    const s0 = sgn[cand[0]];
    if (cand.every((i, k) => sgn[i] === (k % 2 ? -s0 : s0))) {
      const P = cand.map((i) => R[i]);
      const cx = P.reduce((a, p) => a + p[0], 0) / 10, cy = P.reduce((a, p) => a + p[1], 0) / 10;
      const rs = P.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
      const outerFirst = rs[0] > rs[1];
      const out = P.filter((_, k) => (k % 2 === 0) === outerFirst), inn = P.filter((_, k) => (k % 2 === 0) !== outerFirst);
      const ro = out.reduce((a, p) => a + Math.hypot(p[0] - cx, p[1] - cy), 0) / 5, ri = inn.reduce((a, p) => a + Math.hypot(p[0] - cx, p[1] - cy), 0) / 5;
      if (ri < ro * 0.75) {
        const a0 = Math.atan2(out[0][1] - cy, out[0][0] - cx);
        const st = Array.from({ length: 10 }, (_, k) => { const rr = k % 2 ? ri : ro, a = a0 + k * Math.PI / 5; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; });
        return { kind: 'star', rough: true, pts: densify([...st, st[0]]) };
      }
    }
    return null;
  }
  if (cand.length < 3 || cand.length > 6) return null;
  // every corner turns the same way: a convex outline
  if (!cand.every((i) => sgn[i] === sgn[cand[0]])) return null;
  const V = cand.map((i) => R[i]);
  // every side is about straight
  for (let c = 0; c < cand.length; c++) {
    const i0 = cand[c], i1 = cand[(c + 1) % cand.length], A = V[c], B = V[(c + 1) % V.length];
    const len = dist(A, B);
    if (len < diag * 0.12) return null;
    for (let i = i0; i !== i1; i = (i + 1) % M) {
      const P = R[i];
      const dev = Math.abs((B[0] - A[0]) * (A[1] - P[1]) - (A[0] - P[0]) * (B[1] - A[1])) / (len || 1);
      if (dev > Math.max(len * 0.15, diag * 0.065)) return null; // (a hand-drawn side bows a little)
    }
  }
  if (V.length >= 5) {
    // nearly equal sides: a true regular pentagon / hexagon, turned the way it was drawn
    const n = V.length, cx = V.reduce((a, p) => a + p[0], 0) / n, cy = V.reduce((a, p) => a + p[1], 0) / n;
    const sides = V.map((p, i) => dist(p, V[(i + 1) % n])), ms = sides.reduce((a, b) => a + b, 0) / n;
    if (sides.every((x) => Math.abs(x - ms) < ms * 0.25)) {
      const r = V.reduce((a, p) => a + Math.hypot(p[0] - cx, p[1] - cy), 0) / n;
      const a0 = Math.atan2(V[0][1] - cy, V[0][0] - cx);
      const reg = Array.from({ length: n }, (_, k) => { const a = a0 + (sgn[cand[0]] || 1) * k * 2 * Math.PI / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
      return { kind: 'polygon', sides: n, rough: true, pts: densify([...reg, reg[0]]) };
    }
    return { kind: 'polygon', sides: n, rough: true, pts: densify([...V, V[0]]) };
  }
  if (V.length === 3) return { kind: 'triangle', rough: true, pts: densify([...V, V[0]]) };
  const axis = V.every((p, i) => {
    const q = V[(i + 1) % 4];
    const dx = Math.abs(q[0] - p[0]), dy = Math.abs(q[1] - p[1]);
    return Math.min(dx, dy) < 0.3 * Math.max(dx, dy);
  });
  if (axis) {
    const xs = V.map((p) => p[0]).sort((a, b) => a - b), ys = V.map((p) => p[1]).sort((a, b) => a - b);
    const x0 = (xs[0] + xs[1]) / 2, x1 = (xs[2] + xs[3]) / 2, y0 = (ys[0] + ys[1]) / 2, y1 = (ys[2] + ys[3]) / 2;
    const bw = x1 - x0, bh = y1 - y0;
    const sq = Math.abs(bw - bh) < 0.15 * Math.max(bw, bh);
    const r = sq ? (() => { const s2 = (bw + bh) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; return [[cx - s2 / 2, cy - s2 / 2], [cx + s2 / 2, cy - s2 / 2], [cx + s2 / 2, cy + s2 / 2], [cx - s2 / 2, cy + s2 / 2]]; })()
      : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    return { kind: sq ? 'square' : 'rectangle', rough: true, pts: densify([...r, r[0]]) };
  }
  // a tilted box: four near-right angles make a true rectangle at that tilt
  const ang = (a, o, c) => { const u = [a[0] - o[0], a[1] - o[1]], v = [c[0] - o[0], c[1] - o[1]]; return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))); };
  if (V.every((p, i) => Math.abs(ang(V[(i + 3) % 4], p, V[(i + 1) % 4]) - Math.PI / 2) < 0.28)) {
    const cx = V.reduce((a, p) => a + p[0], 0) / 4, cy = V.reduce((a, p) => a + p[1], 0) / 4;
    const e1 = [V[1][0] - V[0][0] + V[2][0] - V[3][0], V[1][1] - V[0][1] + V[2][1] - V[3][1]];
    const th = Math.atan2(e1[1], e1[0]);
    let bw = (dist(V[0], V[1]) + dist(V[3], V[2])) / 2, bh = (dist(V[1], V[2]) + dist(V[0], V[3])) / 2;
    const sq = Math.abs(bw - bh) < 0.15 * Math.max(bw, bh);
    if (sq) bw = bh = (bw + bh) / 2;
    const c = Math.cos(th), sn = Math.sin(th);
    const r = [[-bw / 2, -bh / 2], [bw / 2, -bh / 2], [bw / 2, bh / 2], [-bw / 2, bh / 2]].map(([x, y]) => [cx + x * c - y * sn, cy + x * sn + y * c]);
    return { kind: sq ? 'square' : 'rectangle', rough: true, pts: densify([...r, r[0]]) };
  }
  return { kind: 'quadrilateral', rough: true, pts: densify([...V, V[0]]) };
}
export function snapShape(pts, opt) {
  if (pts.length < 4) return null;
  const b = bbox(pts);
  const diag = Math.hypot(b.w, b.h);
  const L = pathLength(pts);
  if (dist(pts[0], pts[pts.length - 1]) / L > 0.94) {
    let a = pts[0], c = pts[pts.length - 1];
    // snap near-horizontal / vertical
    const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const deg = ((ang * 180) / Math.PI + 360) % 180;
    if (deg < 5 || deg > 175) c = [c[0], a[1]];
    else if (Math.abs(deg - 90) < 5) c = [a[0], c[1]];
    return { kind: 'line', pts: densify([a, c]) };
  }
  if (closedness(pts) > 0.22 || L < diag * 2.2) return opt && opt.open ? roughPolygon(pts) || arcCircle(pts) || roundLoop(pts) : null;
  // clear corners win over a loose oval fit (a tilted square is not a circle)
  if (opt && opt.open) { const rp = roughPolygon(pts); if (rp) return rp; }
  const ef = ellipseFit(pts);
  const poly = rdp(pts, diag * 0.06);
  // drop duplicate closing vertex
  const verts = poly.slice(0, -1);
  if (dist(poly[0], poly[poly.length - 1]) > diag * 0.15) verts.push(poly[poly.length - 1]);
  if (ef.dev < 0.09 && (verts.length >= 6 || maxTurn(rdp(pts, diag * 0.02)) < 1.0)) {
    const ar = b.w / (b.h || 1);
    if (ar > 0.85 && ar < 1.18) {
      const r = (b.w + b.h) / 4;
      return { kind: 'circle', pts: sampleEllipse(b.cx, b.cy, r, r, 72) };
    }
    return { kind: 'ellipse', pts: sampleEllipse(b.cx, b.cy, b.w / 2, b.h / 2, 72) };
  }
  if (opt && opt.open) { const rl = roundLoop(pts); if (rl) return rl; }
  // merge vertices that are too close
  const v = [];
  for (const p of verts) if (!v.length || dist(v[v.length - 1], p) > diag * 0.12) v.push(p);
  if (v.length > 2 && dist(v[0], v[v.length - 1]) < diag * 0.12) v.pop();
  if (v.length === 3) return { kind: 'triangle', pts: densify([...v, v[0]]) };
  if (v.length === 4) {
    // rectangle if roughly axis-aligned right angles
    const axis = v.every((p, i) => {
      const q = v[(i + 1) % 4];
      const dx = Math.abs(q[0] - p[0]), dy = Math.abs(q[1] - p[1]);
      return Math.min(dx, dy) < 0.22 * Math.max(dx, dy);
    });
    if (axis) {
      const r = [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY], [b.minX, b.minY]];
      return { kind: Math.abs(b.w - b.h) < 0.12 * Math.max(b.w, b.h) ? 'square' : 'rectangle', pts: densify(r) };
    }
    return { kind: 'quadrilateral', pts: densify([...v, v[0]]) };
  }
  if (v.length >= 5 && v.length <= 8) return { kind: 'polygon', pts: densify([...v, v[0]]) };
  return null;
}

// ---------- 3D sketch recognition ----------
export function analyzeStroke(s, diag) {
  const b = bbox(s);
  const L = pathLength(s);
  const sd = Math.hypot(b.w, b.h);
  const cl = closedness(s);
  if (L < diag * 0.06) return { type: 'tiny' };
  const ef = ellipseFit(s);
  const smooth = cornerTurn(s) < 1.2; // no sharp corners
  if (cl < 0.25 && L > sd * 1.8 && (ef.dev < 0.085 || (ef.dev < 0.13 && smooth))) return { type: 'ellipse', box: b, flat: b.h / (b.w || 1) };
  // open arc (e.g. front half of a cylinder base / sphere equator)
  if (smooth && cl > 0.25 && sag(s) > 0.1 && b.w > b.h * 1.3 && rdp(s, sd * 0.018).length >= 5) return { type: 'arc', box: b, flat: b.h / (b.w || 1) };
  // polyline -> straight segments
  const poly = rdp(s, Math.max(diag * 0.045, 2));
  const segs = [];
  for (let i = 1; i < poly.length; i++) if (dist(poly[i - 1], poly[i]) > diag * 0.07) segs.push([poly[i - 1], poly[i]]);
  return { type: 'segs', segs };
}

function clusterPoints(points, tol) {
  const clusters = [];
  for (const p of points) {
    let best = null, bd = Infinity;
    for (const c of clusters) {
      const d = dist(c.p, p);
      if (d < bd) { bd = d; best = c; }
    }
    if (best && bd < tol) {
      best.n++;
      best.p = [best.p[0] + (p[0] - best.p[0]) / best.n, best.p[1] + (p[1] - best.p[1]) / best.n];
      p.c = best;
    } else {
      const c = { p: [p[0], p[1]], n: 1, id: clusters.length };
      clusters.push(c);
      p.c = c;
    }
  }
  return clusters;
}

// Returns {kind, dims, confidence, box} or null.
export function recognizeSolid(strokes) {
  if (!strokes.length) return null;
  const B = unionBox(strokes.map(bbox));
  const diag = Math.hypot(B.w, B.h);
  if (diag < 60) return null;
  // handwriting guard: sketch strokes are long relative to the figure; text strokes are short and the line is wide
  const lens = strokes.map(pathLength).sort((a, b) => a - b);
  const medLen = lens[lens.length >> 1];
  if (medLen / diag < 0.2 || B.w / (B.h || 1) > 3.2) return null;
  const parts = strokes.map((s) => analyzeStroke(s, diag)).filter((p) => p.type !== 'tiny');
  const curves = parts.filter((p) => p.type === 'ellipse' || p.type === 'arc');
  const segs = parts.filter((p) => p.type === 'segs').flatMap((p) => p.segs);
  const total = strokes.length;
  const ar = B.w / (B.h || 1);
  const res = (kind, confidence, dims) => ({ kind, confidence, dims: dims || {}, box: B });

  if (curves.length) {
    curves.sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h);
    const big = curves[0];
    const roundBig = big.type === 'ellipse' && big.flat > 0.75 && big.flat < 1.33;
    // sphere: round outline + flat equator ellipse/arc inside it
    if (roundBig && curves.length >= 2 && segs.length <= 1) {
      const inner = curves[1];
      if (inner.flat < 0.6 && inner.box.w > big.box.w * 0.55) return res('sphere', 0.9);
    }
    const flats = curves.filter((c) => c.flat < 0.75);
    const vertSegs = segs.filter(([a, b]) => Math.abs(b[1] - a[1]) > 1.6 * Math.abs(b[0] - a[0]));
    // cylinder: two flat ellipses stacked + vertical sides
    if (flats.length >= 2) {
      const [e1, e2] = flats.slice(0, 2).sort((a, b) => a.box.cy - b.box.cy);
      const wr = e1.box.w / (e2.box.w || 1);
      if (e2.box.cy - e1.box.cy > Math.max(e1.box.h, e2.box.h) * 0.8) {
        if (wr > 0.72 && wr < 1.38) return res('cylinder', vertSegs.length >= 2 ? 0.92 : 0.7, { r: 1, h: (e2.box.cy - e1.box.cy) / (e1.box.w / 2) });
        return res('frustum', 0.75, { r1: Math.min(1, wr), r2: Math.min(1, 1 / wr) });
      }
    }
    // cone: one flat ellipse + two slanted lines meeting at an apex
    if (flats.length >= 1 && segs.length >= 2) {
      const e = flats[0];
      const pts = segs.flatMap((s) => s);
      const far = pts.filter((p) => Math.abs(p[1] - e.box.cy) > e.box.h * 1.2);
      if (far.length >= 2) {
        const cl = clusterPoints(far.map((p) => [p[0], p[1]]), diag * 0.15);
        const apex = cl.sort((a, b) => b.n - a.n)[0];
        if (apex.n >= 2) {
          const h = Math.abs(apex.p[1] - e.box.cy) / (e.box.w / 2);
          return res('cone', 0.9, { r: 1, h, inverted: apex.p[1] > e.box.cy });
        }
      }
    }
    if (flats.length >= 1 && vertSegs.length >= 2) return res('cylinder', 0.65);
    return null;
  }

  if (segs.length < 5 || total < 1) return null;
  // vertex clustering of segment endpoints
  const ends = [];
  segs.forEach(([a, b], i) => { ends.push(Object.assign([a[0], a[1]], { s: i })); ends.push(Object.assign([b[0], b[1]], { s: i })); });
  const clusters = clusterPoints(ends, diag * 0.13);
  const edges = new Set();
  for (let i = 0; i < segs.length; i++) {
    const c1 = ends[2 * i].c.id, c2 = ends[2 * i + 1].c.id;
    if (c1 !== c2) edges.add(Math.min(c1, c2) + '-' + Math.max(c1, c2));
  }
  const V = clusters.filter((c) => c.n >= 1).length, E = edges.size;
  const deg = new Map();
  for (const e of edges) for (const v of e.split('-')) deg.set(v, (deg.get(v) || 0) + 1);
  const maxDeg = Math.max(...deg.values());
  // a solid is drawn as one connected figure (a house with a door inside is two), and a box
  // in 3D has corners where three edges meet (a flat box with a roof has at most two)
  const link = new Map();
  for (const e of edges) { const [p, q] = e.split('-'); (link.get(p) || link.set(p, []).get(p)).push(q); (link.get(q) || link.set(q, []).get(q)).push(p); }
  let biggest = 0;
  for (const seen = new Set(), keys = [...link.keys()]; keys.length;) {
    const k = keys.pop(); if (seen.has(k)) continue;
    let n = 0; const st = [k]; seen.add(k);
    while (st.length) { const v = st.pop(); n++; for (const w of link.get(v)) if (!seen.has(w)) { seen.add(w); st.push(w); } }
    biggest = Math.max(biggest, n);
  }
  if (biggest < link.size * 0.85) return null;
  const threes = [...deg.values()].filter((d) => d >= 3).length;
  // its depth edges are slanted and parallel (a roof's two slopes are not)
  const slants = segs.map(([a, b]) => ((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 180) % 180).filter((g) => g % 90 > 15 && g % 90 < 75);
  const depth = slants.some((g, i) => slants.some((h, j) => j !== i && Math.min(Math.abs(g - h), 180 - Math.abs(g - h)) < 15));
  if (V >= 7 && E >= 9 && threes >= 3 && depth) {
    const cuboid = ar > 1.55 || ar < 0.62;
    return res(cuboid ? 'cuboid' : 'cube', Math.min(1, E / 12 + 0.1), cuboid ? { w: Math.max(1, ar) * 1.4, h: Math.max(1, 1 / ar) * 1.4, d: 1.2 } : {});
  }
  if (V === 6 && E >= 8) return res('triPrism', 0.8);
  if (V === 5 && E >= 7 && maxDeg >= 4) return res('squarePyramid', 0.82);
  if (V === 4 && E >= 5) return res('tetrahedron', 0.8);
  if (V >= 5 && E >= 7 && (V < 7 || depth)) return res(V >= 7 ? 'cube' : 'squarePyramid', 0.55);
  return null;
}
