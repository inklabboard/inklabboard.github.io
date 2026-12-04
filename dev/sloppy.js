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

// ---- a simple hand-like print alphabet (lower case, 60 high, baseline at 60) for handwriting checks ----
const ln = (a, b, n = 14) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / (n - 1) + rnd() * 1.2, a[1] + (b[1] - a[1]) * i / (n - 1) + rnd() * 1.2]);
const arc = (cx, cy, rx, ry, a0, a1, n = 30) => Array.from({ length: n }, (_, i) => { const t = a0 + (a1 - a0) * i / (n - 1); return [cx + rx * Math.cos(t) + rnd() * 1.2, cy + ry * Math.sin(t) + rnd() * 1.2]; });
const GL = {
  a: [(x) => arc(x + 14, 45, 14, 15, 0, 6.28), (x) => ln([x + 28, 30], [x + 30, 60])], b: [(x) => ln([x, 0], [x, 60]), (x) => arc(x + 14, 45, 14, 15, 3.14, 9.42)],
  c: [(x) => arc(x + 15, 45, 15, 15, -0.7, -5.6)], d: [(x) => arc(x + 14, 45, 14, 15, 0, 6.28), (x) => ln([x + 28, 0], [x + 28, 60])],
  e: [(x) => [...ln([x, 45], [x + 28, 45], 8), ...arc(x + 14, 45, 14, 15, 0, -5.3, 24)]], f: [(x) => [...arc(x + 18, 12, 10, 10, -0.3, -3.14, 10), ...ln([x + 8, 12], [x + 8, 60])], (x) => ln([x, 30], [x + 18, 30])],
  g: [(x) => arc(x + 14, 45, 14, 15, 0, 6.28), (x) => [...ln([x + 28, 30], [x + 28, 72]), ...arc(x + 14, 72, 14, 10, 0, 3, 12)]],
  h: [(x) => ln([x, 0], [x, 60]), (x) => [...arc(x + 13, 42, 13, 12, 3.14, 6.28, 14), ...ln([x + 26, 42], [x + 26, 60], 8)]],
  i: [(x) => ln([x, 22], [x, 60]), (x) => ln([x, 6], [x + 1, 8], 3)], k: [(x) => ln([x, 0], [x, 60]), (x) => [...ln([x + 24, 26], [x + 2, 44], 10), ...ln([x + 2, 44], [x + 26, 60], 10)]],
  l: [(x) => ln([x, 0], [x, 60])], m: [(x) => ln([x, 30], [x, 60]), (x) => [...arc(x + 11, 40, 11, 10, 3.14, 6.28, 12), ...ln([x + 22, 40], [x + 22, 60], 6)], (x) => [...arc(x + 33, 40, 11, 10, 3.14, 6.28, 12), ...ln([x + 44, 40], [x + 44, 60], 6)]],
  n: [(x) => ln([x, 30], [x, 60]), (x) => [...arc(x + 13, 42, 13, 12, 3.14, 6.28, 14), ...ln([x + 26, 42], [x + 26, 60], 8)]],
  o: [(x) => arc(x + 15, 45, 15, 15, -1.6, 4.7)], p: [(x) => ln([x, 30], [x, 84]), (x) => arc(x + 14, 45, 14, 15, 3.14, 9.42)],
  r: [(x) => ln([x, 30], [x, 60]), (x) => arc(x + 12, 40, 12, 10, 3.14, 5.6, 12)],
  s: [(x) => [...arc(x + 12, 38, 11, 8, -0.4, -4.2, 14), ...arc(x + 12, 52, 11, 8, -1.6, 2.6, 14)]],
  t: [(x) => ln([x + 8, 8], [x + 8, 60]), (x) => ln([x, 30], [x + 18, 30])], u: [(x) => [...ln([x, 30], [x, 48], 8), ...arc(x + 13, 48, 13, 12, 3.14, 0, 14)], (x) => ln([x + 26, 30], [x + 26, 60])],
  w: [(x) => [...ln([x, 30], [x + 10, 60], 8), ...ln([x + 10, 60], [x + 20, 36], 8), ...ln([x + 20, 36], [x + 30, 60], 8), ...ln([x + 30, 60], [x + 40, 30], 8)]],
  y: [(x) => ln([x, 30], [x + 14, 60]), (x) => ln([x + 28, 30], [x + 6, 84])],
  H: [(x) => ln([x, 0], [x, 60]), (x) => ln([x + 36, 0], [x + 36, 60]), (x) => ln([x, 30], [x + 36, 30])],
  O: [(x) => arc(x + 20, 30, 20, 30, -1.6, 4.7)],
  x: [(x) => ln([x, 30], [x + 26, 60]), (x) => ln([x + 26, 30], [x, 60])],
  1: [(x) => [...ln([x, 12], [x + 10, 0], 5), ...ln([x + 10, 0], [x + 10, 60])]],
  2: [(x) => [...arc(x + 15, 16, 15, 15, -2.8, 0.5, 14), ...ln([x + 28, 24], [x, 60], 12), ...ln([x, 60], [x + 32, 60], 8)]],
  3: [(x) => [...arc(x + 14, 15, 14, 14, -2.6, 1.6, 14), ...arc(x + 14, 44, 16, 16, -1.6, 2.6, 16)]],
  4: [(x) => [...ln([x + 20, 0], [x, 40], 10), ...ln([x, 40], [x + 32, 40], 8)], (x) => ln([x + 22, 14], [x + 22, 60])],
  5: [(x) => [...ln([x + 4, 0], [x + 2, 28], 8), ...arc(x + 15, 42, 15, 17, -2.4, 2.7, 20)], (x) => ln([x + 4, 0], [x + 30, 0], 8)],
  '+': [(x) => ln([x, 35], [x + 28, 35]), (x) => ln([x + 14, 21], [x + 14, 49])],
  '-': [(x) => ln([x, 35], [x + 26, 35])],
  '=': [(x) => ln([x, 28], [x + 28, 28]), (x) => ln([x, 44], [x + 28, 44])],
};
const GW = { O: 48, x: 34, 1: 20, 2: 36, 3: 34, 4: 36, 5: 34, '+': 36, '-': 34, '=': 36, a: 36, b: 32, c: 32, d: 36, e: 32, f: 26, g: 36, h: 32, i: 14, k: 30, l: 12, m: 52, n: 32, o: 34, p: 32, r: 26, s: 28, t: 22, u: 32, w: 44, y: 32, H: 44, ' ': 30 };
// strokes for a line of writing at (ox, oy), scale sc
export function write(text, ox, oy, sc = 1.4) {
  let x = 0; const out = [];
  for (const ch of text) {
    for (const f of GL[ch] || []) out.push(f(x).map((p) => [ox + p[0] * sc, oy + p[1] * sc]));
    x += (GW[ch] || 30) + 8;
  }
  return out;
}

// the whole smart pen, case by case: each case drawn alone on a clean page
export async function pipeline(only) {
  const out = {};
  const L = (P, w = 3) => sloppy(P, { wob: w, closed: false, round: 0.05 });
  const lnS = (a, b, n = 20) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)]);
  const circ = (cx, cy, r) => Array.from({ length: 44 }, (_, i) => { const t = i / 40 * 6.283; return [cx + r * Math.cos(t) + rnd() * 3, cy + r * Math.sin(t) + rnd() * 3]; });
  const cases = {
    'words: the sun / a tree': () => [[write('the sun', 60, 80, 1.2), 3200], [write('a tree', 60, 220, 1.2), 3500]],
    'words: Hi + dog same line': () => [[write('Hi', 60, 80, 1.4), 3200], [write('dog', 220, 80, 1.4), 3500]],
    'two circles side by side': () => [[[circ(150, 200, 60)], 600], [[circ(320, 200, 60)], 3800]],
    'circle and square side by side': () => [[[circ(150, 200, 60)], 600], [[move(sloppy(SHAPES.square, { wob: 4 }), 250, 140, 0.8)], 3800]],
    'square + triangle side by side': () => [[[move(sloppy(SHAPES.square, { wob: 4 }), 60, 140, 0.8)], 600], [[move(sloppy(SHAPES.tri, { wob: 4 }), 220, 140, 0.8)], 3800]],
    'sums: 2+3=5 / 4+1=5': () => [[write('2+3=5', 60, 80, 1.2), 3200], [write('4+1=5', 60, 210, 1.2), 3500]],
    'sum then words': () => [[write('3a+1=4', 60, 80, 1.2), 3200], [write('the sun', 60, 210, 1.2), 3500]],
    'cube': () => [[[[...lnS([300, 300], [450, 300]), ...lnS([450, 300], [450, 450]).slice(1), ...lnS([450, 450], [300, 450]).slice(1), ...lnS([300, 450], [300, 300]).slice(1)], [...lnS([350, 250], [500, 250]), ...lnS([500, 250], [500, 400]).slice(1)], lnS([300, 300], [350, 250], 8), lnS([450, 300], [500, 250], 8), lnS([450, 450], [500, 400], 8)], 5000]],
    'house (box + roof)': () => [[[move(sloppy([[0, 0], [160, 0], [160, 140], [0, 140]], { wob: 3 }), 100, 300), move(sloppy([[0, 0], [80, -90], [160, 0]], { wob: 3, closed: false }), 100, 295)], 4500]],
    'stick figure': () => [[[circ(300, 200, 40), lnS([300, 240], [300, 380]), lnS([240, 290], [360, 290]), lnS([300, 380], [250, 470]), lnS([300, 380], [350, 470])], 4500]],
    'arrow one stroke': () => [[[L([[100, 300], [400, 300], [370, 275], [400, 300], [368, 325]])], 3500]],
    'pentagon': () => [[[move(sloppy(SHAPES.pent, { wob: 4, gap: 0.2 }), 100, 100)], 3500]],
    // from a real board: a small box drawn with tails crossing at a corner, then a big hand "Hi" right beside it
    'box then big Hi beside it': () => [
      [[[[53, 200], [52, 222], [44, 250], [36, 272], [60, 276], [92, 268], [100, 262], [99, 240], [100, 214], [76, 214], [52, 218], [27, 222]].flatMap((p, i, a) => (i ? lnS(a[i - 1], p, 6).slice(1) : [p]))], 3200],
      [[lnS([145, 205], [145, 370], 24), lnS([183, 238], [167, 375], 24), lnS([135, 330], [177, 332], 10)], 300],
      [[lnS([205, 342], [202, 382], 8), lnS([218, 311], [219, 313], 3)], 3800],
    ],
    // a cube drawn the slow way: the front square, a pause (it snaps), then the depth lines one by one
    'cube drawn in pauses': () => [
      [[[...lnS([300, 310], [450, 310]), ...lnS([450, 310], [450, 460]).slice(1), ...lnS([450, 460], [300, 460]).slice(1), ...lnS([300, 460], [300, 310]).slice(1)]], 3000],
      [[lnS([300, 310], [350, 260], 10)], 2500],
      [[lnS([350, 260], [500, 260], 20)], 2500],
      [[lnS([450, 310], [500, 260], 10)], 2500],
      [[lnS([500, 260], [500, 410], 20)], 2500],
      [[lnS([450, 460], [500, 410], 10)], 4000],
    ],
    // a lumpy egg, started with a little hook
    'lumpy egg': () => [[[[[200, 30], [185, 32], [190, 25], [215, 10], [262, 12], [300, 30], [302, 70], [298, 110], [290, 140], [270, 160], [240, 165], [205, 150], [175, 125], [162, 100], [165, 70], [178, 50], [192, 38]].flatMap((p, i, a) => (i ? lnS(a[i - 1], p, 6).slice(1).map((q) => [q[0] + rnd() * 1.5, q[1] + rnd() * 1.5]) : [p]))], 3800]],
  };
  // these cases pause about a second between parts: the notes answer after that much quiet, not the usual 5 s
  const set = window.inklab.notes.app.settings, quiet = set.quiet;
  set.quiet = 1100;
  try {
    for (const [k, f] of Object.entries(cases)) {
      if (only && !k.includes(only)) continue;
      reseed(17); reset();
      for (const [strokes, settle] of f()) await draw(strokes, { gap: 220, settle });
      out[k] = summary();
    }
  } finally { set.quiet = quiet; }
  return out;
}
