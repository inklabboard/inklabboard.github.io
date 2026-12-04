// Circuits: draw a battery (the two-plate cell symbol), bulbs (circles) and wires in your
// notes and a working circuit appears in the playground. Current is really solved (Kirchhoff,
// nodal analysis), so bulbs in series are dimmer than bulbs in parallel, a wire straight
// across the battery is a short circuit, and a gap anywhere is an open circuit. Tap a wire
// in the playground to open a switch there; tap the switch to close it again.

import { bbox, dist, pathLength, pointSegDist, pointInPoly, easeOut, rdp } from './util.js';
import { snapShape } from './shapes.js';

export const CELL_V = 1.5, CELL_R = 0.2, BULB_R = 3, WIRE_R = 0.01;
const P0 = (CELL_V / (BULB_R + CELL_R)) ** 2 * BULB_R; // one bulb on one cell = brightness 1
const SHORT_A = 3;

// ---------- recognition (notes strokes → roles) ----------
function feat(s, i) {
  const pts = s.pts, b = bbox(pts), size = Math.max(b.w, b.h) || 1, L = pathLength(pts);
  const a = pts[0], z = pts[pts.length - 1];
  const gap = dist(a, z);
  // straight: nothing strays far from the line between the ends (robust to pen jitter)
  const straight = gap > 0 && pts.every((p) => pointSegDist(p, a, z) < Math.max(2, 0.12 * gap));
  const closed = gap < 0.3 * size && L > 2.2 * size;
  let snap = null;
  try { snap = closed ? snapShape(pts) : null; } catch { snap = null; }
  const ar = b.w / (b.h || 1);
  // spread of distance from the centre: a wobbly circle stays low, a box's corners push it to ~0.1
  const cen = [b.cx, b.cy], rs = pts.map((p) => dist(p, cen)), mr = rs.reduce((x, y) => x + y, 0) / rs.length;
  const cv = Math.sqrt(rs.reduce((x, r) => x + (r - mr) ** 2, 0) / rs.length) / (mr || 1);
  const round = closed && ar > 0.55 && ar < 1.8 && ((!!snap && (snap.kind === 'circle' || snap.kind === 'ellipse')) || cv < 0.075);
  return { i, s, pts, b, size, L, straight, closed, round, a, z, mid: [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], dir: Math.atan2(z[1] - a[1], z[0] - a[0]) };
}
function segX(p1, p2, p3, p4) {
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
  const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1]), t];
}
const near = (A, B, r) => {
  const r2 = r * r;
  for (const p of A) for (const q of B) { const dx = p[0] - q[0], dy = p[1] - q[1]; if (dx * dx + dy * dy < r2) return true; }
  return false;
};
const nearSeg = (pts, a, b, r) => pts.some((p) => pointSegDist(p, a, b) < r);

// returns null, or { roles: [{ role: 'plus'|'minus'|'bulb'|'wire'|'deco', cell? }] } aligned with strokes
export function recognizeCircuit(strokes, viewScale = 1) {
  const I = strokes.map((s, i) => (s.hl || !s.pts || s.pts.length < 2 ? null : feat(s, i))).filter(Boolean);
  if (I.length < 3) return null;
  const B = bbox(I.flatMap((f) => [[f.b.minX, f.b.minY], [f.b.maxX, f.b.maxY]]));
  const Bsize = Math.max(B.w, B.h);
  if (Bsize * viewScale < 70) return null;
  const reach = 14 / viewScale;
  // battery: two short parallel strokes side by side, one longer (+) than the other (−)
  const cand = I.filter((f) => f.straight && f.L < 0.5 * Bsize && f.L * viewScale > 8);
  const pairs = [];
  for (let x = 0; x < cand.length; x++) for (let y = x + 1; y < cand.length; y++) {
    const p = cand[x], q = cand[y];
    let da = Math.abs(p.dir - q.dir) % Math.PI;
    da = Math.min(da, Math.PI - da);
    if (da > 0.35) continue;
    const [lg, sh] = p.L >= q.L ? [p, q] : [q, p];
    const ratio = lg.L / sh.L;
    if (ratio < 1.2 || ratio > 5) continue;
    const t = [Math.cos(lg.dir), Math.sin(lg.dir)], n = [-t[1], t[0]];
    const d = [sh.mid[0] - lg.mid[0], sh.mid[1] - lg.mid[1]];
    const sep = Math.abs(d[0] * n[0] + d[1] * n[1]), tan = Math.abs(d[0] * t[0] + d[1] * t[1]);
    if (sep < 0.1 * lg.L || sep > 0.95 * lg.L || tan > 0.4 * lg.L) continue;
    if (segX(p.a, p.z, q.a, q.z)) continue;
    // wires meet a plate in the middle; lines whose ends sit on other ink (a door on a wall,
    // window frames) are not a battery
    const endTouch = [p, q].some((f) => [f.a, f.z].some((E) => I.some((g) => g !== p && g !== q && g.pts.some((P) => dist(P, E) < reach * 0.6))));
    if (endTouch) continue;
    pairs.push({ plus: lg, minus: sh, score: da + Math.abs(sep / lg.L - 0.35) + tan / lg.L });
  }
  pairs.sort((a, b) => a.score - b.score);
  const used = new Set(), cells = [];
  for (const pr of pairs) {
    if (used.has(pr.plus.i) || used.has(pr.minus.i)) continue;
    used.add(pr.plus.i); used.add(pr.minus.i);
    cells.push(pr);
  }
  if (!cells.length) return null;
  const roles = strokes.map(() => ({ role: 'wire' }));
  strokes.forEach((s, i) => { if (s.hl) roles[i] = { role: 'deco' }; });
  cells.forEach((c, k) => { roles[c.plus.i] = { role: 'plus', cell: k }; roles[c.minus.i] = { role: 'minus', cell: k }; });
  // bulbs: circles (smaller than the whole circuit)
  const bulbs = I.filter((f) => !used.has(f.i) && f.round && f.size < 0.6 * Bsize);
  for (const f of bulbs) roles[f.i] = { role: 'bulb' };
  // filaments drawn inside a bulb are part of the bulb
  for (const f of I) if (roles[f.i].role === 'wire') {
    for (const bl of bulbs) {
      const pad = bl.size * 0.08;
      if (f.b.minX > bl.b.minX - pad && f.b.maxX < bl.b.maxX + pad && f.b.minY > bl.b.minY - pad && f.b.maxY < bl.b.maxY + pad) { roles[f.i] = { role: 'deco' }; break; }
    }
  }
  // little + and − signs next to the battery that touch nothing
  const others = (f) => I.filter((g) => g !== f && roles[g.i].role !== 'deco');
  for (const f of I) if (roles[f.i].role === 'wire') {
    for (const c of cells) {
      const cc = [(c.plus.mid[0] + c.minus.mid[0]) / 2, (c.plus.mid[1] + c.minus.mid[1]) / 2];
      if (f.size < 0.8 * c.plus.L && dist([f.b.cx, f.b.cy], cc) < 2.5 * c.plus.L && !others(f).some((g) => near(f.pts, g.pts, reach))) { roles[f.i] = { role: 'deco' }; break; }
    }
  }
  const wires = I.filter((f) => roles[f.i].role === 'wire');
  if (!wires.length) return null;
  // at least one wire has to reach the battery
  const hooked = cells.some((c) => wires.some((w) => nearSeg(w.pts, c.plus.a, c.plus.z, reach * 1.6) || nearSeg(w.pts, c.minus.a, c.minus.z, reach * 1.6)));
  if (!hooked) return null;
  return { roles };
}

// ---------- building + solving (playground coordinates) ----------
function resample(pts, step) {
  const out = [pts[0].slice()];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = dist(a, b);
    let t = step - carry;
    while (t <= L) { out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); t += step; }
    carry = L - (t - step);
  }
  const z = pts[pts.length - 1];
  if (dist(out[out.length - 1], z) > step * 0.3) out.push(z.slice());
  return out;
}
function hull(points) {
  const c = [points.reduce((a, p) => a + p[0], 0) / points.length, points.reduce((a, p) => a + p[1], 0) / points.length];
  return points.slice().sort((p, q) => Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(q[1] - c[1], q[0] - c[0]));
}
function solve(G, b) {
  const n = b.length;
  const A = G.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c];
    if (Math.abs(d) < 1e-14) continue;
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = A[r][c] / d;
      if (f) for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((r, i) => (Math.abs(r[i]) < 1e-14 ? 0 : r[n] / r[i]));
}

// items: [{ pts, circ }] already mapped to playground coordinates; switches: [[x, y]] open switches
export function buildCircuit(items, reach, switches = []) {
  const cellMap = new Map(), bulbs = [], wires = [];
  for (const it of items) {
    const c = it.circ || {};
    if (c.role === 'plus' || c.role === 'minus') {
      if (!cellMap.has(c.cell)) cellMap.set(c.cell, {});
      const a = it.pts[0], z = it.pts[it.pts.length - 1];
      cellMap.get(c.cell)[c.role] = { a, z, mid: [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], len: dist(a, z) };
    } else if (c.role === 'bulb') {
      const b = bbox(it.pts);
      const cen = [b.cx, b.cy];
      const r = it.pts.reduce((s, p) => s + dist(p, cen), 0) / it.pts.length;
      bulbs.push({ c: cen, r });
    } else if (c.role === 'wire') wires.push(it.pts);
  }
  const cells = [...cellMap.values()].filter((c) => c.plus && c.minus);
  for (const c of cells) {
    c.hull = hull([c.plus.a, c.plus.z, c.minus.a, c.minus.z]);
    c.dirT = Math.atan2(c.plus.z[1] - c.plus.a[1], c.plus.z[0] - c.plus.a[0]);
  }
  const inCell = (p) => cells.some((c) => pointInPoly(p, c.hull) || pointSegDist(p, c.plus.a, c.plus.z) < reach * 0.35 || pointSegDist(p, c.minus.a, c.minus.z) < reach * 0.35);
  const inBulb = (p) => bulbs.some((b) => dist(p, b.c) < b.r * 1.02);
  // wire pieces, cut where they run through a battery or a bulb
  const step = reach / 3;
  let pieces = [];
  for (const w of wires) {
    let cur = [];
    for (const p of resample(w, step)) {
      if (inCell(p) || inBulb(p)) { if (cur.length) pieces.push(cur); cur = []; } else cur.push(p);
    }
    if (cur.length) pieces.push(cur);
  }
  pieces = pieces.filter((p) => p.length >= 2 && pathLength(p) > reach * 0.6);
  // vertices + union-find
  const V = [], par = [];
  const nv = (p) => { V.push(p); par.push(par.length); return V.length - 1; };
  const find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  const uni = (a, b) => { par[find(a)] = find(b); };
  const att = pieces.map(() => []);
  const connectors = [], junctions = [];
  pieces.forEach((P, i) => { P.v0 = nv(P[0]); P.v1 = nv(P[P.length - 1]); att[i].push({ t: 0, v: P.v0 }, { t: P.length - 1, v: P.v1 }); });
  // a wire end touching another wire (or its own other end) joins it
  pieces.forEach((P, i) => {
    for (const [t, v] of [[0, P.v0], [P.length - 1, P.v1]]) {
      const E = P[t];
      pieces.forEach((Q, j) => {
        let best = -1, bd = reach;
        for (let k = 0; k < Q.length; k++) {
          if (i === j && Math.abs(k - t) * step < 3 * reach) continue;
          const d = dist(E, Q[k]);
          if (d < bd) { bd = d; best = k; }
        }
        if (best < 0) return;
        if (best * step < reach * 0.8) uni(v, Q.v0);
        else if ((Q.length - 1 - best) * step < reach * 0.8) uni(v, Q.v1);
        else { const x = nv(Q[best]); uni(v, x); att[j].push({ t: best, v: x }); junctions.push(Q[best]); }
        if (bd > 0.5) connectors.push([E, Q[best]]);
      });
    }
  });
  // wires that cross are joined where they cross
  const pb = pieces.map((P) => bbox(P));
  for (let i = 0; i < pieces.length; i++) for (let j = i; j < pieces.length; j++) {
    const A = pb[i], Bx = pb[j];
    if (A.maxX < Bx.minX || Bx.maxX < A.minX || A.maxY < Bx.minY || Bx.maxY < A.minY) continue;
    const P = pieces[i], Q = pieces[j];
    for (let a = 0; a < P.length - 1; a++) for (let b = (i === j ? a + 4 : 0); b < Q.length - 1; b++) {
      const x = segX(P[a], P[a + 1], Q[b], Q[b + 1]);
      if (!x) continue;
      // skip crossings right at a wire end (already handled above)
      if (Math.min(a, P.length - 2 - a) * step < reach || Math.min(b, Q.length - 2 - b) * step < reach) continue;
      const v = nv([x[0], x[1]]);
      att[i].push({ t: a + 0.5, v, at: [x[0], x[1]] });
      att[j].push({ t: b + 0.5, v, at: [x[0], x[1]] });
      junctions.push([x[0], x[1]]);
    }
  }
  // batteries
  for (const c of cells) { c.vp = nv(c.plus.mid); c.vm = nv(c.minus.mid); }
  pieces.forEach((P) => {
    for (const [t, v] of [[0, P.v0], [P.length - 1, P.v1]]) {
      const E = P[t];
      let best = null, bd = reach * 1.6;
      for (const c of cells) for (const [pl, vv] of [[c.plus, c.vp], [c.minus, c.vm]]) {
        const d = pointSegDist(E, pl.a, pl.z);
        if (d < bd) { bd = d; best = { pl, vv }; }
      }
      if (best) { uni(v, best.vv); connectors.push([E, nearestOnSeg(E, best.pl.a, best.pl.z)]); }
    }
  });
  // cells drawn next to each other (| | | |) are joined in series
  for (const A of cells) for (const Bc of cells) if (A !== Bc && dist(A.minus.mid, Bc.plus.mid) < 1.1 * Math.max(A.plus.len, Bc.plus.len)) {
    if (!pieces.some((P) => [P[0], P[P.length - 1]].some((E) => pointSegDist(E, A.minus.a, A.minus.z) < reach * 1.6))) uni(A.vm, Bc.vp);
  }
  // bulbs: wires that end on the glass are its two terminals
  for (const b of bulbs) {
    const contacts = [];
    pieces.forEach((P) => {
      for (const [t, v] of [[0, P.v0], [P.length - 1, P.v1]]) {
        const E = P[t], d = dist(E, b.c);
        if (d < b.r + reach * 1.6) contacts.push({ v, ang: Math.atan2(E[1] - b.c[1], E[0] - b.c[0]), E });
      }
    });
    b.contacts = contacts;
    if (contacts.length >= 2) {
      let s0 = 0, s1 = 1, best = -1;
      const adiff = (x, y) => { const d = Math.abs(x - y) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
      for (let x = 0; x < contacts.length; x++) for (let y = x + 1; y < contacts.length; y++) {
        const d = adiff(contacts[x].ang, contacts[y].ang);
        if (d > best) { best = d; s0 = x; s1 = y; }
      }
      b.t1 = contacts[s0].v; b.t2 = contacts[s1].v;
      contacts.forEach((c, k) => { if (k !== s0 && k !== s1) uni(c.v, adiff(c.ang, contacts[s0].ang) < adiff(c.ang, contacts[s1].ang) ? b.t1 : b.t2); });
      b.leads = [contacts[s0].E, contacts[s1].E];
    }
  }
  // edges
  const edges = [];
  pieces.forEach((P, i) => {
    const list = att[i].sort((x, y) => x.t - y.t);
    for (let k = 0; k < list.length - 1; k++) {
      const a = list[k], z = list[k + 1];
      if (z.t - a.t < 1e-6) { uni(a.v, z.v); continue; }
      const path = [a.at || P[Math.round(a.t)]];
      for (let q = Math.floor(a.t) + 1; q <= Math.ceil(z.t) - 1; q++) path.push(P[q]);
      path.push(z.at || P[Math.round(z.t)]);
      const open = switches.find((sw) => path.some((p) => dist(p, sw) < reach * 1.2));
      edges.push({ kind: 'wire', a: a.v, b: z.v, R: open ? Infinity : WIRE_R, path, draw: rdp(path, reach * 0.35), len: pathLength(path), sw: open || null });
    }
  });
  for (const b of bulbs) if (b.t1 != null) edges.push({ kind: 'bulb', a: b.t1, b: b.t2, R: BULB_R, bulb: b });
  // nodal analysis
  const ids = new Map();
  const ix = (v) => { const r = find(v); if (!ids.has(r)) ids.set(r, ids.size); return ids.get(r); };
  for (const e of edges) { e.ia = ix(e.a); e.ib = ix(e.b); }
  for (const c of cells) { c.ip = ix(c.vp); c.im = ix(c.vm); }
  const n = ids.size;
  const G = Array.from({ length: n }, () => new Array(n).fill(0)), rhs = new Array(n).fill(0);
  const stamp = (a, b, g) => { G[a][a] += g; G[b][b] += g; G[a][b] -= g; G[b][a] -= g; };
  for (const e of edges) if (isFinite(e.R) && e.ia !== e.ib) stamp(e.ia, e.ib, 1 / e.R);
  for (const c of cells) if (c.ip !== c.im) { const g = 1 / CELL_R; stamp(c.ip, c.im, g); rhs[c.ip] += CELL_V * g; rhs[c.im] -= CELL_V * g; }
  for (let i = 0; i < n; i++) G[i][i] += 1e-7;
  const v = n ? solve(G, rhs) : [];
  for (const e of edges) e.I = isFinite(e.R) && e.ia !== e.ib ? (v[e.ia] - v[e.ib]) / e.R : 0;
  for (const c of cells) c.I = c.ip !== c.im ? (CELL_V - (v[c.ip] - v[c.im])) / CELL_R : CELL_V / CELL_R;
  for (const b of bulbs) {
    const e = edges.find((x) => x.bulb === b);
    b.I = e ? Math.abs(e.I) : 0;
    b.bright = (b.I * b.I * BULB_R) / P0;
  }
  const maxI = Math.max(0, ...cells.map((c) => c.I));
  const status = !cells.length ? 'nobat' : maxI > SHORT_A ? 'short' : maxI < 0.01 ? 'open' : 'ok';
  const all = [...pieces.flat(), ...cells.flatMap((c) => [c.plus.a, c.plus.z, c.minus.a, c.minus.z]), ...bulbs.flatMap((b) => [[b.c[0] - b.r, b.c[1] - b.r], [b.c[0] + b.r, b.c[1] + b.r]])];
  return { edges, cells, bulbs, connectors, junctions, switches, status, current: maxI, box: all.length ? bbox(all) : null, reach };
}
function nearestOnSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return [a[0] + t * dx, a[1] + t * dy];
}

// where a tap lands: an existing switch, or a spot on a wire
export function circuitHit(model, p, tol) {
  for (const sw of model.switches) if (dist(sw, p) < tol * 1.4) return { kind: 'switch', at: sw };
  let best = null, bd = tol;
  for (const e of model.edges) if (e.kind === 'wire') for (let i = 0; i < e.path.length - 1; i++) {
    const d = pointSegDist(p, e.path[i], e.path[i + 1]);
    if (d < bd) { bd = d; best = nearestOnSeg(p, e.path[i], e.path[i + 1]); }
  }
  return best ? { kind: 'wire', at: best } : null;
}

// ---------- drawing ----------
export function drawCircuit(ctx, m, toScreen, s, now, born) {
  const grow = easeOut((now - born) / 500);
  const t = now / 1000;
  const short = m.status === 'short';
  const W = (pts) => pts.map((p) => toScreen(p[0], p[1]));
  ctx.save();
  ctx.globalAlpha = 0.25 + 0.75 * grow;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const lw = Math.max(2, 3 * s);
  const hot = short ? 0.55 + 0.45 * Math.sin(t * 10) : 0;
  const wireCol = short ? `rgba(255,${Math.round(110 - 60 * hot)},${Math.round(90 - 60 * hot)},1)` : '#d9e3f0';
  // wires
  ctx.strokeStyle = wireCol; ctx.lineWidth = lw;
  for (const e of m.edges) if (e.kind === 'wire') {
    const pts = W(e.draw);
    if (e.sw) {
      // open switch: a gap with a lifted lever
      const [sx, sy] = toScreen(e.sw[0], e.sw[1]);
      const gap = Math.max(10, m.reach * 1.1 * s);
      const before = [], after = [];
      let past = false;
      for (const q of pts) { const d = Math.hypot(q[0] - sx, q[1] - sy); if (d < gap) { past = true; continue; } (past ? after : before).push(q); }
      for (const part of [before, after]) if (part.length > 1) { ctx.beginPath(); part.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke(); }
      const A = before[before.length - 1] || [sx - gap, sy], Z = after[0] || [sx + gap, sy];
      const ang = Math.atan2(Z[1] - A[1], Z[0] - A[0]) - 0.6;
      const L = Math.hypot(Z[0] - A[0], Z[1] - A[1]) * 1.05;
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(A[0] + Math.cos(ang) * L, A[1] + Math.sin(ang) * L); ctx.stroke();
      ctx.fillStyle = wireCol;
      for (const q of [A, Z]) { ctx.beginPath(); ctx.arc(q[0], q[1], lw * 0.9, 0, 7); ctx.fill(); }
      continue;
    }
    ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke();
  }
  for (const [a, b] of m.connectors) { const [ax, ay] = toScreen(a[0], a[1]), [bx, by] = toScreen(b[0], b[1]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
  for (const b of m.bulbs) if (b.leads) for (const E of b.leads) {
    // leads run into the bulb's base
    const ang = Math.atan2(E[1] - b.c[1], E[0] - b.c[0]);
    const [ex, ey] = toScreen(E[0], E[1]), [ix, iy] = toScreen(b.c[0] + Math.cos(ang) * b.r * 0.85, b.c[1] + Math.sin(ang) * b.r * 0.85);
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ix, iy); ctx.stroke();
  }
  ctx.fillStyle = wireCol;
  for (const j of m.junctions) { const [x, y] = toScreen(j[0], j[1]); ctx.beginPath(); ctx.arc(x, y, lw * 1.1, 0, 7); ctx.fill(); }
  // current: dots drifting along the wires (conventional current, + → −)
  if (m.status !== 'open') {
    ctx.fillStyle = short ? '#ffb199' : '#ffd23f';
    const gapPx = 16;
    for (const e of m.edges) if (e.kind === 'wire' && Math.abs(e.I) > 0.03 && !e.sw) {
      const pts = W(e.draw);
      const segs = [];
      let tot = 0;
      for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(L); tot += L; }
      if (tot < 4) continue;
      const speed = Math.min(160, 18 + Math.abs(e.I) * 90);
      const off = ((t * speed) % gapPx + gapPx) % gapPx;
      for (let d = off; d < tot; d += gapPx) {
        const dd = e.I > 0 ? d : tot - d;
        let acc = 0, i = 0;
        while (i < segs.length - 1 && acc + segs[i] < dd) acc += segs[i++];
        const f = segs[i] ? (dd - acc) / segs[i] : 0;
        const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
        ctx.beginPath(); ctx.arc(x, y, Math.max(1.6, lw * 0.6), 0, 7); ctx.fill();
      }
    }
  }
  // batteries
  for (const c of m.cells) {
    let dir = [Math.cos(c.dirT), Math.sin(c.dirT)];
    // marks and the voltage go below (or right of) the battery, whichever way the plates were drawn
    if (dir[1] < -0.5 || (Math.abs(dir[1]) <= 0.5 && dir[0] < 0)) dir = [-dir[0], -dir[1]];
    const plate = (pl, len, w) => {
      const [x, y] = toScreen(pl.mid[0], pl.mid[1]), h = (len * s) / 2;
      ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x - dir[0] * h, y - dir[1] * h); ctx.lineTo(x + dir[0] * h, y + dir[1] * h); ctx.stroke();
      return [x, y];
    };
    const L = Math.max(c.plus.len, c.minus.len * 1.4);
    ctx.strokeStyle = '#ffffff';
    const P1 = plate(c.plus, L, lw * 1.1), M1 = plate(c.minus, L * 0.55, lw * 2.2);
    const out = [P1[0] - M1[0], P1[1] - M1[1]], ol = Math.hypot(out[0], out[1]) || 1;
    const o = [out[0] / ol, out[1] / ol];
    const fs = Math.max(15, 17 * Math.min(1.4, s));
    ctx.font = `800 ${fs}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const sideOff = (L * s) / 2 + fs * 0.75;
    ctx.fillStyle = '#ff8a7a'; ctx.fillText('+', P1[0] + dir[0] * sideOff + o[0] * 4, P1[1] + dir[1] * sideOff + o[1] * 4);
    ctx.fillStyle = '#8ab8ff'; ctx.fillText('−', M1[0] + dir[0] * sideOff - o[0] * 4, M1[1] + dir[1] * sideOff - o[1] * 4);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = `600 ${fs * 0.85}px Inter, system-ui, sans-serif`;
    const mx = (P1[0] + M1[0]) / 2, my = (P1[1] + M1[1]) / 2;
    // on the same side as the + / − marks, a little further out (the other side often meets the board's top pill)
    ctx.fillText(`${CELL_V} V`, mx + dir[0] * (sideOff + fs * 1.5), my + dir[1] * (sideOff + fs * 1.5));
  }
  // bulbs
  for (const b of m.bulbs) {
    const [x, y] = toScreen(b.c[0], b.c[1]), r = b.r * s;
    const k = Math.min(1.6, b.bright || 0);
    const flick = k > 0.02 ? 1 + 0.03 * Math.sin(t * 23 + x) : 1;
    if (k > 0.02) {
      const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * (1.6 + 1.6 * k) * flick);
      g.addColorStop(0, `rgba(255,226,120,${Math.min(0.9, 0.35 + 0.4 * k)})`);
      g.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * (1.6 + 1.6 * k) * flick, 0, 7); ctx.fill();
    }
    ctx.fillStyle = k > 0.02 ? `rgba(255,240,180,${Math.min(0.85, 0.25 + 0.5 * k)})` : 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
    // filament
    ctx.strokeStyle = k > 0.02 ? '#fff6c8' : 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1.2, 1.6 * s);
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) { const fx = x - r * 0.45 + (r * 0.9 * i) / 8, fy = y + (i % 2 ? -r * 0.18 : r * 0.18); i ? ctx.lineTo(fx, fy) : ctx.moveTo(fx, fy); }
    ctx.stroke();
    // reading
    const fs = Math.max(10, 11 * Math.min(1.4, s));
    ctx.font = `600 ${fs}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(b.t1 == null ? 'not connected' : `${b.I.toFixed(2)} A`, x, y + r + 5);
  }
  // status
  if (m.box) {
    // under the circuit (the top of the board holds the living-drawings pill)
    const [x, y0] = toScreen(m.box.cx, m.box.maxY);
    const fs = Math.max(11, 12 * Math.min(1.4, s));
    const y = y0 + fs * 2.6 + 24;
    ctx.font = `700 ${fs}px Inter, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const msg = m.status === 'short' ? '⚠ Short circuit! The wire skips the bulbs and gets hot'
      : m.status === 'open' ? 'Open circuit: no complete loop, so no current'
      : `⚡ ${m.current.toFixed(2)} A flowing · tap a wire to add a switch`;
    ctx.fillStyle = m.status === 'short' ? '#ff8a7a' : m.status === 'open' ? 'rgba(255,255,255,0.65)' : 'rgba(255,226,120,0.95)';
    ctx.fillText(msg, x, y);
  }
  ctx.restore();
}
