// Dev-only regression checks for the smart pen with sloppy, hand-like input.
// In a ?sandbox tab:  const t = await import('/dev/sloppy.js'); await t.shapes()  /  await t.pipeline()
let seed = 29;
export const reseed = (s) => { seed = s; };
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };

// a hand-drawn path through vertices: wobble, rounded corners, an overshoot past the start or a gap
export function sloppy(V, { wob = 4, round = 0.12, over = 0, gap = 0, rot = 0, closed = true } = {}) {
  const cx = V.reduce((a, p) => a + p[0], 0) / V.length, cy = V.reduce((a, p) => a + p[1], 0) / V.length;
  const R = (p) => [cx + (p[0] - cx) * Math.cos(rot) - (p[1] - cy) * Math.sin(rot), cy + (p[0] - cx) * Math.sin(rot) + (p[1] - cy) * Math.cos(rot)];
  const W = V.map(R), out = [], m = W.length, edges = closed ? m : m - 1;
  for (let e = 0; e < edges; e++) {
    const A = W[e], B = W[(e + 1) % m], n = 24;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      if (e === edges - 1 && t > 1 - gap) break;
      out.push([A[0] + (B[0] - A[0]) * t + rnd() * wob + Math.sin(t * 6 + e) * wob * 0.6, A[1] + (B[1] - A[1]) * t + rnd() * wob + Math.cos(t * 5 + e) * wob * 0.6]);
    }
  }
  if (!closed) out.push(W[m - 1].slice());
  if (over) { const A = W[0], B = W[1]; for (let i = 1; i <= 8; i++) { const t = over * i / 8; out.push([A[0] + (B[0] - A[0]) * t + rnd() * wob, A[1] + (B[1] - A[1]) * t + rnd() * wob]); } }
  const k = Math.max(1, Math.round(round * 10));
  return out.map((p, i) => { let sx = 0, sy = 0, c = 0; for (let j = -k; j <= k; j++) { const q = out[Math.min(out.length - 1, Math.max(0, i + j))]; sx += q[0]; sy += q[1]; c++; } return [sx / c, sy / c]; });
}
export const move = (P, dx, dy, s = 1) => P.map((p) => [p[0] * s + dx, p[1] * s + dy]);
const regular = (n, r, a0 = -Math.PI / 2) => Array.from({ length: n }, (_, i) => [r + r * Math.cos(a0 + i * 2 * Math.PI / n), r + r * Math.sin(a0 + i * 2 * Math.PI / n)]);
const star = (r) => Array.from({ length: 10 }, (_, i) => { const rr = i % 2 ? r * 0.42 : r, a = -Math.PI / 2 + i * Math.PI / 5; return [r + rr * Math.cos(a), r + rr * Math.sin(a)]; });

export const SHAPES = {
  square: [[0, 0], [150, 0], [150, 150], [0, 150]],
  rect: [[0, 0], [240, 0], [240, 130], [0, 130]],
  tri: [[0, 150], [85, 0], [170, 150]],
  pent: regular(5, 80),
  hex: regular(6, 80, 0),
  star: star(90),
};

// single-stroke snapping only (no board): what each sloppy shape snaps to, over several seeds
export async function shapes(seeds = [3, 11, 29, 57, 91]) {
  const sh = await import('/js/shapes.js?t=' + Date.now());
  const res = {};
  const cases = {
    square: (S) => sloppy(S.square, { wob: 6, over: 0.2 }), squareGap: (S) => sloppy(S.square, { wob: 5, gap: 0.25 }), squareTilt: (S) => sloppy(S.square, { wob: 4, rot: 0.4 }),
    rect: (S) => sloppy(S.rect, { wob: 6, gap: 0.15 }), tri: (S) => sloppy(S.tri, { wob: 6, over: 0.3 }), triGap: (S) => sloppy(S.tri, { wob: 5, gap: 0.25 }),
    pent: (S) => sloppy(S.pent, { wob: 4 }), pentGap: (S) => sloppy(S.pent, { wob: 4, gap: 0.3 }), hex: (S) => sloppy(S.hex, { wob: 4 }), star: (S) => sloppy(S.star, { wob: 3, round: 0.05 }),
    line: () => sloppy([[0, 0], [260, 20]], { wob: 5, closed: false }), lineBowed: () => { const p = sloppy([[0, 0], [260, 0]], { wob: 3, closed: false }); return p.map(([x, y], i) => [x, y + Math.sin(i / (p.length - 1) * Math.PI) * 14]); },
    vline: () => sloppy([[0, 0], [8, 240]], { wob: 5, closed: false }),
  };
  for (const s of seeds) {
    for (const [k, f] of Object.entries(cases)) {
      seed = s;
      const r = sh.snapShape(f(SHAPES), { open: true });
      (res[k] = res[k] || []).push(r ? r.kind : 'null');
    }
  }
  return Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.join(',')]));
}

// draw strokes into the notes the way a pen would, then wait for the smart pen
export async function draw(strokes, { gap = 250, settle = 4000 } = {}) {
  const N = window.inklab.notes, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const pts of strokes) {
    const id = 's' + Math.random().toString(36).slice(2, 8);
    N.objects.push({ type: 'stroke', id, pts: pts.map((p) => p.slice()), color: '#ffffff', width: 3, tool: 'pen' });
    N.lastInk = performance.now();
    N.pending.push({ id, t: performance.now() });
    N.scheduleSmart();
    await sleep(gap);
  }
  await sleep(settle);
}
export function reset() {
  const N = window.inklab.notes;
  N.objects.length = 0; N.pending = [];
  window.inklab.playground.page.objects.length = 0;
  N.changed();
}
export function summary() {
  const N = window.inklab.notes;
  const s = N.objects.map((o) => o.type === 'text' ? 'TEXT:' + o.text : o.type === 'stroke' ? (o.living || '-') + (o.shape ? '/' + o.shape : '') + (o.doodle ? '/' + o.doodle.kind : '') : o.type).join(', ');
  const p = window.inklab.playground.page.objects.map((o) => o.type + (o.kind ? ':' + o.kind : '')).join(',');
  return p ? s + ' | play=' + p : s;
}
