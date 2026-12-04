// Picture → pen strokes. A picture is redrawn as ink, so the board reads it like anything drawn
// by hand: circles snap, sketches come alive, handwriting is read.
//   1. small grey copy, ink = darker than its neighbourhood (copes with uneven light on paper)
//   2. photos (too much "ink") use a stricter threshold until only the strong outlines are left
//   3. specks go, the rest is thinned to 1-pixel lines (Zhang–Suen)
//   4. the thin lines are walked into strokes, going straight on through crossings

const N8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

// src: a canvas (any size, any colours). skip: boxes {x0,y0,x1,y1} in src pixels to leave out (text already read).
// returns { strokes: [[[x,y],…],…] in src pixels, photo }
export function traceImage(src, { maxSide = 800, skip = [], color = null } = {}) {
  const s = Math.min(1, maxSide / Math.max(src.width, src.height));
  const W = Math.max(8, Math.round(src.width * s)), H = Math.max(8, Math.round(src.height * s));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(src, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const g = new Float32Array(W * H);
  let sum = 0;
  for (let i = 0; i < W * H; i++) { g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; sum += g[i]; }
  // light ink on a dark board: flip, so ink is always the dark part
  if (sum / (W * H) < 110) for (let i = 0; i < W * H; i++) g[i] = 255 - g[i];
  for (const b of skip) {
    for (let y = Math.max(0, Math.floor(b.y0 * s)); y < Math.min(H, Math.ceil(b.y1 * s)); y++)
      for (let x = Math.max(0, Math.floor(b.x0 * s)); x < Math.min(W, Math.ceil(b.x1 * s)); x++) g[y * W + x] = 255;
  }
  // local mean by an integral image
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += g[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  const r = Math.max(4, Math.round(Math.max(W, H) / 30));
  const mean = (x, y) => {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(W, x + r + 1), y1 = Math.min(H, y + r + 1);
    return (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  };
  const M = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) M[y * W + x] = mean(x, y);
  let ink, C = 18, photo = false;
  for (let k = 0; k < 6; k++) {
    ink = new Uint8Array(W * H);
    let n = 0;
    for (let i = 0; i < W * H; i++) if (g[i] < M[i] - C && g[i] < 200) { ink[i] = 1; n++; }
    n -= dropFrame(ink, W, H);
    if (n / (W * H) < 0.1) break;
    photo = true; C *= 1.6;
  }
  // specks
  const lab = new Int32Array(W * H).fill(-1), stack = [];
  const minArea = Math.max(6, (W * H) / 20000);
  for (let i = 0; i < W * H; i++) {
    if (!ink[i] || lab[i] >= 0) continue;
    const comp = [];
    lab[i] = i; stack.push(i);
    while (stack.length) {
      const p = stack.pop(); comp.push(p);
      const px = p % W, py = (p - px) / W;
      for (const [dx, dy] of N8) {
        const qx = px + dx, qy = py + dy;
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
        const q = qy * W + qx;
        if (ink[q] && lab[q] < 0) { lab[q] = i; stack.push(q); }
      }
    }
    if (comp.length < minArea) for (const p of comp) ink[p] = 0;
  }
  // thicken by a pixel first: thinning wears a 2-pixel diagonal line away to nothing
  {
    const t = ink.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (t[y * W + x]) for (const [dx, dy] of N8) ink[(y + dy) * W + x + dx] = 1;
  }
  const nInk = ink.reduce((a, v) => a + v, 0);
  const fat = ink.slice();
  thin(ink, W, H);
  const nThin = ink.reduce((a, v) => a + v, 0);
  const walked = walk(ink, W, H, fat);
  const strokes = walked
    .map((st) => smooth(st))
    .filter((st) => len(st) >= Math.max(4, Math.max(W, H) / 80) || st.length === 1);
  // a photo of a board or a page: its frame and the page edge are not part of the drawing
  const edge = Math.max(W, H) * 0.06;
  const framed = (st) => st.filter(([x, y]) => x < edge || y < edge || x > W - edge || y > H - edge).length > st.length * 0.7 && len(st) > Math.max(W, H) * 0.15;
  for (let i = strokes.length - 1; i >= 0; i--) if (framed(strokes[i])) strokes.splice(i, 1);
  // a photo gives many little outlines: keep the longest
  strokes.sort((a, b) => len(b) - len(a));
  const keep = (photo ? strokes.filter((st) => len(st) > Math.max(W, H) / 12) : strokes).slice(0, photo ? 60 : 260);
  // a pen goes left to right and top to bottom: traced lines may have been walked backwards
  for (const st of keep) {
    const [sx, sy] = st[0], [ex, ey] = st[st.length - 1];
    if (Math.hypot(ex - sx, ey - sy) > 3 && (ex - sx) + 0.5 * (ey - sy) < 0) st.reverse();
  }
  // left to right, the order a word is written in (each line is read on its own later)
  keep.sort((a, b) => bb(a).x0 - bb(b).x0);
  // the colour of each line, from the colour picture (the middle of the ink, where it is truest)
  let colors = null;
  if (color) {
    const cc = document.createElement('canvas');
    cc.width = W; cc.height = H;
    const cx = cc.getContext('2d', { willReadFrequently: true });
    cx.drawImage(color, 0, 0, W, H);
    const cd = cx.getImageData(0, 0, W, H).data;
    colors = keep.map((st) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (const [x, y] of st) {
        const i = (Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 4;
        r += cd[i]; g += cd[i + 1]; b += cd[i + 2]; n++;
      }
      return n ? [r / n, g / n, b / n] : null;
    });
  }
  return { strokes: keep.map((st) => st.map(([x, y]) => [x / s, y / s])), colors, photo, W: src.width, H: src.height, stats: { nInk, nThin, walked: walked.map((w) => w.length) } };
}

const len = (st) => { let L = 0; for (let i = 1; i < st.length; i++) L += Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]); return L; };
const bb = (st) => { let y0 = Infinity, x0 = Infinity; for (const [x, y] of st) { if (y < y0) y0 = y; if (x < x0) x0 = x; } return { x0, y0 }; };

function thin(a, W, H) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? a[y * W + x] : 0);
  let changed = true;
  while (changed) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      const del = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!a[y * W + x]) continue;
        const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
        const B = p.reduce((s, v) => s + v, 0);
        if (B < 2 || B > 6) continue;
        let A = 0;
        for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) A++;
        if (A !== 1) continue;
        if (pass === 0 ? (p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) : (p[0] * p[2] * p[6] || p[0] * p[4] * p[6])) continue;
        del.push(y * W + x);
      }
      for (const i of del) a[i] = 0;
      if (del.length) changed = true;
    }
  }
}

function walk(a, W, H, fat) {
  const seen = new Uint8Array(W * H);
  const nb = (i) => {
    const x = i % W, y = (i - x) / W, out = [];
    for (const [dx, dy] of N8) { const qx = x + dx, qy = y + dy; if (qx >= 0 && qy >= 0 && qx < W && qy < H && a[qy * W + qx]) out.push(qy * W + qx); }
    return out;
  };
  const deg = (i) => nb(i).length;
  const pt = (i) => [i % W, Math.floor(i / W)];
  const trace = (start) => {
    const st = [start];
    seen[start] = 1;
    let cur = start, dir = null;
    for (;;) {
      const next = nb(cur).filter((q) => !seen[q]);
      if (!next.length) break;
      // straight on through a crossing
      let best = next[0];
      if (next.length > 1 && dir) {
        const [cx, cy] = pt(cur);
        let bv = -Infinity;
        for (const q of next) { const [qx, qy] = pt(q); const v = ((qx - cx) * dir[0] + (qy - cy) * dir[1]) / Math.hypot(qx - cx, qy - cy); if (v > bv) { bv = v; best = q; } }
      }
      const [cx, cy] = pt(cur), [bx, by] = pt(best);
      // follow the last few steps' heading, not one pixel's
      dir = dir ? [dir[0] * 0.6 + (bx - cx) * 0.4, dir[1] * 0.6 + (by - cy) * 0.4] : [bx - cx, by - cy];
      seen[best] = 1; st.push(best); cur = best;
    }
    // a loop comes back next to where it began: close it
    const [sx, sy] = pt(start), [ex, ey] = pt(cur);
    if (st.length > 8 && Math.abs(sx - ex) <= 2 && Math.abs(sy - ey) <= 2) st.push(start);
    return st.map(pt);
  };
  const out = [];
  const add = (i) => {
    // a scrap left beside a line already walked is not a stroke of its own (a real dot stands alone)
    const touched = nb(i).some((q) => seen[q]);
    const st = trace(i);
    if (st.length < 4 && touched) return;
    out.push(st);
  };
  // ends first, then whatever is left (loops)
  for (let i = 0; i < W * H; i++) if (a[i] && !seen[i] && deg(i) === 1) add(i);
  for (let i = 0; i < W * H; i++) if (a[i] && !seen[i]) add(i);
  const all = join(out);
  const SC = Math.max(12, Math.round(Math.max(W, H) / 35)); // a scrap, in pixels
  // short scraps lying against a longer line (where a thick line thinned into two) go
  const long = new Set();
  for (const st of all) if (st.length >= SC) for (const [x, y] of st) long.add(y * W + x);
  const R2 = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) R2.push(dy * W + dx);
  let kept = all.filter((st) => st.length >= SC || !st.some(([x, y]) => R2.some((o) => long.has(y * W + x + o))));
  // and any piece that runs almost all the way alongside a longer line is that line doubled, however long
  {
    const owner = new Int32Array(W * H).fill(-1);
    const byLen = kept.map((st, i) => i).sort((a, b) => kept[b].length - kept[a].length);
    const rank = new Int32Array(kept.length);
    byLen.forEach((i, r) => { rank[i] = r; });
    for (const i of byLen) for (const [x, y] of kept[i]) if (owner[y * W + x] < 0) owner[y * W + x] = i;
    kept = kept.filter((st, i) => {
      if (st.length < 3) return true;
      let n = 0;
      for (const [x, y] of st) if (R2.some((o) => { const q = owner[y * W + x + o]; return q >= 0 && q !== i && rank[q] < rank[i]; })) n++;
      return n < st.length * 0.85;
    });
  }
  // the walk stops short at a sharp corner (its pixels clump): lines whose ends nearly meet join up,
  // so a drawn triangle is one outline, not three loose sides
  return corners(kept, Math.max(5, Math.round(Math.max(W, H) / 80)), fat, W);
}

// The walk stops short at a sharp corner (its thick pixels clump), so a drawn triangle comes out as
// loose sides. Two line ends that meet, alone, with solid ink between them, are one corner: join them.
// (A third line there makes it a junction, a T or a crossing; white between them makes them two letters.)
function corners(list, tol, fat, W) {
  const d = (p, q) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]));
  const shut = (st) => st.length > 8 && st[0][0] === st[st.length - 1][0] && st[0][1] === st[st.length - 1][1];
  const inked = (p, q) => {
    const n = Math.max(1, Math.ceil(d(p, q)));
    for (let t = 0; t <= n; t++) if (!fat[Math.round(p[1] + (q[1] - p[1]) * t / n) * W + Math.round(p[0] + (q[0] - p[0]) * t / n)]) return false;
    return true;
  };
  for (let again = true; again;) {
    again = false;
    const ends = [];
    list.forEach((st, i) => { if (st.length >= 2 && !shut(st)) ends.push({ i, e: 0, p: st[0] }, { i, e: 1, p: st[st.length - 1] }); });
    find: for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) {
      const A = ends[a], B = ends[b];
      if (A.i === B.i || d(A.p, B.p) > tol || !inked(A.p, B.p)) continue;
      if (ends.some((E, k) => k !== a && k !== b && (d(E.p, A.p) <= tol * 1.5 || d(E.p, B.p) <= tol * 1.5))) continue;
      if (list.some((st, k) => k !== A.i && k !== B.i && st.some((p) => d(p, A.p) <= tol || d(p, B.p) <= tol))) continue;
      const s1 = A.e === 0 ? list[A.i].slice().reverse() : list[A.i], s2 = B.e === 1 ? list[B.i].slice().reverse() : list[B.i];
      const m = s1.concat(s2);
      // its far ends meeting as well: a closed outline
      if (m.length > 8 && d(m[0], m[m.length - 1]) <= tol && inked(m[0], m[m.length - 1])) m.push(m[0]);
      list[Math.min(A.i, B.i)] = m;
      list.splice(Math.max(A.i, B.i), 1);
      again = true;
      break find;
    }
  }
  return list;
}

// pieces whose ends meet (a corner, a crossing) become one stroke again
function join(list) {
  const d = (p, q) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < list.length && !merged; i++) {
      const a = list[i];
      if (a.length < 2) continue;
      for (let j = 0; j < list.length; j++) {
        if (i === j || list[j].length < 2) continue;
        let b = list[j];
        let A = a;
        if (d(A[A.length - 1], b[0]) <= 3) { /* a → b */ }
        else if (d(A[A.length - 1], b[b.length - 1]) <= 3) b = b.slice().reverse();
        else if (d(A[0], b[b.length - 1]) <= 3) { A = b; b = a; }
        else if (d(A[0], b[0]) <= 3) { A = a.slice().reverse(); }
        else continue;
        list[i] = A.concat(b);
        list.splice(j, 1);
        merged = true;
        break;
      }
    }
  }
  // a joined-up outline that comes back to its start is closed
  for (const st of list) if (st.length > 8 && d(st[0], st[st.length - 1]) <= 3) st.push(st[0]);
  return list;
}

function smooth(st) {
  if (st.length < 5) return st;
  const o = st.map((p, i) => {
    if (i === 0 || i === st.length - 1) return p;
    const a = st[Math.max(0, i - 2)], b = st[Math.min(st.length - 1, i + 2)];
    return [(a[0] + p[0] * 2 + b[0] + st[i - 1][0] + st[i + 1][0]) / 6, (a[1] + p[1] * 2 + b[1] + st[i - 1][1] + st[i + 1][1]) / 6];
  });
  // every other point is plenty
  return o.filter((_, i) => i % 2 === 0 || i === o.length - 1);
}

// A copy for the text reader: clean black ink on white, with the drawings taken out. Ink is what is
// darker than its surroundings (so uneven light and a grey board don't matter), specks of grain go,
// and so does any big blob of ink: letters are small separate blobs, a drawn shape is one big one
// (a reader shown a whole drawing loses the print beside it).
export function textOnly(src) {
  const W = src.width, H = src.height;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0);
  const im = ctx.getImageData(0, 0, W, H), d = im.data;
  const g = new Float32Array(W * H);
  let sum = 0;
  for (let i = 0; i < W * H; i++) { g[i] = d[i * 4]; sum += g[i]; }
  if (sum / (W * H) < 110) for (let i = 0; i < W * H; i++) g[i] = 255 - g[i];
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += g[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  const r = Math.max(8, Math.round(Math.max(W, H) / 60));
  const ink = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(W, x + r + 1), y1 = Math.min(H, y + r + 1);
    const m = (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    const v = g[y * W + x];
    if (v < m - 20 && v < 210) ink[y * W + x] = 1;
  }
  const lab = new Int32Array(W * H).fill(-1), comps = [], stack = [];
  for (let i = 0; i < W * H; i++) {
    if (!ink[i] || lab[i] >= 0) continue;
    const c = { x0: W, y0: H, x1: 0, y1: 0, px: [] };
    lab[i] = comps.length; stack.push(i);
    while (stack.length) {
      const p = stack.pop(), px = p % W, py = (p - px) / W;
      c.px.push(p);
      if (px < c.x0) c.x0 = px; if (px > c.x1) c.x1 = px; if (py < c.y0) c.y0 = py; if (py > c.y1) c.y1 = py;
      for (const [dx, dy] of N8) {
        const qx = px + dx, qy = py + dy;
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
        const q = qy * W + qx;
        if (ink[q] && lab[q] < 0) { lab[q] = comps.length; stack.push(q); }
      }
    }
    comps.push(c);
  }
  const hs = comps.map((c) => c.y1 - c.y0 + 1).filter((h) => h >= 8).sort((a, b) => a - b);
  const med = hs.length ? hs[Math.floor(hs.length / 2)] : Infinity;
  const speck = Math.max(3, Math.round(Math.max(W, H) / 500));
  // keep the letters as they look (their soft edges help the reader), on clean white
  const keep = new Uint8Array(W * H);
  for (const c of comps) {
    const size = Math.max(c.x1 - c.x0, c.y1 - c.y0) + 1;
    if (size <= speck || size > 3 * med) continue;
    for (const p of c.px) {
      const px = p % W, py = (p - px) / W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const qx = px + dx, qy = py + dy;
        if (qx >= 0 && qy >= 0 && qx < W && qy < H) keep[qy * W + qx] = 1;
      }
    }
  }
  for (let i = 0; i < W * H; i++) {
    const v = keep[i] ? Math.min(255, g[i] * 0.9) : 255;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return cv;
}

// the frame of a photographed board or page (and the table round it): ink that touches the edge of
// the picture and runs along a good part of it. Returns how many pixels were taken out.
function dropFrame(ink, W, H) {
  const seen = new Uint8Array(W * H), stack = [];
  let gone = 0;
  const start = (i) => {
    if (!ink[i] || seen[i]) return;
    const comp = [];
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    seen[i] = 1; stack.push(i);
    while (stack.length) {
      const p = stack.pop(), px = p % W, py = (p - px) / W;
      comp.push(p);
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      for (const [dx, dy] of N8) {
        const qx = px + dx, qy = py + dy;
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
        const q = qy * W + qx;
        if (ink[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    if (x1 - x0 > 0.4 * W || y1 - y0 > 0.4 * H) { for (const p of comp) ink[p] = 0; gone += comp.length; }
  };
  for (let x = 0; x < W; x++) { start(x); start((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { start(y * W); start(y * W + W - 1); }
  return gone;
}
