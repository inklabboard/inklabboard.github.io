// Tiny offline neural nets for InkLab (no libraries): a 3-conv CNN read from models/*.bin + *.json,
// written by the training scripts in InkLab_train. Used for sketches (Quick, Draw! categories) and
// handwritten letters (EMNIST). Strokes are drawn into 28×28 with the same distance-field
// rasteriser the training used, so the network sees what it learned from.

const nets = new Map();

export function loadNet(name) {
  if (nets.has(name)) return nets.get(name);
  const p = (async () => {
    const base = new URL(`../models/${name}`, import.meta.url).href;
    const [meta, buf] = await Promise.all([
      fetch(base + '.json').then((r) => { if (!r.ok) throw new Error('no model'); return r.json(); }),
      fetch(base + '.bin').then((r) => { if (!r.ok) throw new Error('no model'); return r.arrayBuffer(); }),
    ]);
    const L = {};
    for (const l of meta.layers) {
      const out = l.shape[0];
      const q = new Int8Array(buf, l.w, l.n);
      const sc = new Float32Array(buf, l.scale, out);
      const w = new Float32Array(l.n), per = l.n / out;
      for (let o = 0; o < out; o++) for (let i = 0; i < per; i++) w[o * per + i] = q[o * per + i] * sc[o];
      L[l.name] = { w, b: new Float32Array(buf.slice(l.b, l.b + 4 * out)), shape: l.shape };
    }
    return { meta, L, cats: meta.cats };
  })();
  p.catch(() => nets.delete(name));
  nets.set(name, p);
  return p;
}
// synchronous access once loaded (recognition runs inside the pen's event flow)
const ready = new Map();
export function netNow(name) {
  if (ready.has(name)) return ready.get(name);
  loadNet(name).then((n) => ready.set(name, n)).catch(() => {});
  return null;
}

// strokes: arrays of [x, y]; returns Float32Array(28*28) in 0..1
export function rasterize(strokes, { box = 22, half = 0.65, soft = 1, S = 28, minSize = 0 } = {}) {
  const pts = strokes.flat();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const size = Math.max(x1 - x0, y1 - y0, minSize, 1e-3);
  const k = box / size, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const segs = [];
  for (const s of strokes) {
    if (!s.length) continue;
    let prev = [(s[0][0] - cx) * k + S / 2, (s[0][1] - cy) * k + S / 2];
    let n = 0;
    for (let i = 1; i < s.length; i++) {
      const P = [(s[i][0] - cx) * k + S / 2, (s[i][1] - cy) * k + S / 2];
      if (Math.abs(P[0] - prev[0]) + Math.abs(P[1] - prev[1]) < 0.3 && i < s.length - 1) continue; // dense pen input: thin it out
      segs.push([prev[0], prev[1], P[0], P[1]]); prev = P; n++;
    }
    if (!n) segs.push([prev[0], prev[1], prev[0] + 0.01, prev[1]]); // a dot
  }
  const out = new Float32Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const px = i + 0.5, py = j + 0.5;
    let best = Infinity;
    for (const [ax, ay, bx, by] of segs) {
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
      let t = ((px - ax) * dx + (py - ay) * dy) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + t * dx - px, ey = ay + t * dy - py, d = ex * ex + ey * ey;
      if (d < best) best = d;
    }
    const d = Math.sqrt(best);
    out[j * S + i] = Math.max(0, Math.min(1, 1 - Math.max(0, d - half) / soft));
  }
  return out;
}

// forward pass: conv3x3(same)+relu+pool ×3 → fc+relu → fc → softmax
export function classify(net, img) {
  const { L } = net;
  let x = img, C = 1, H = 28, W = 28;
  for (const n of ['c1', 'c2', 'c3']) {
    const { w, b, shape } = L[n];
    const O = shape[0];
    const y = new Float32Array(O * H * W);
    for (let o = 0; o < O; o++) {
      const bo = b[o], yo = o * H * W;
      for (let i = 0; i < H * W; i++) y[yo + i] = bo;
      for (let c = 0; c < C; c++) {
        const xc = c * H * W, wb = (o * C + c) * 9;
        for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) {
          const wv = w[wb + ky * 3 + kx];
          if (!wv) continue;
          const dy = ky - 1, dx = kx - 1;
          const r0 = Math.max(0, -dy), r1 = Math.min(H, H - dy), c0 = Math.max(0, -dx), c1 = Math.min(W, W - dx);
          for (let r = r0; r < r1; r++) {
            const yr = yo + r * W, xr = xc + (r + dy) * W + dx;
            for (let q = c0; q < c1; q++) y[yr + q] += wv * x[xr + q];
          }
        }
      }
    }
    // relu + 2×2 max pool (floor)
    const H2 = H >> 1, W2 = W >> 1;
    const z = new Float32Array(O * H2 * W2);
    for (let o = 0; o < O; o++) for (let r = 0; r < H2; r++) for (let q = 0; q < W2; q++) {
      const a = o * H * W + 2 * r * W + 2 * q;
      const m = Math.max(y[a], y[a + 1], y[a + W], y[a + W + 1], 0);
      z[o * H2 * W2 + r * W2 + q] = m;
    }
    x = z; C = O; H = H2; W = W2;
  }
  const fc = (inp, { w, b, shape }, relu) => {
    const O = shape[0], I = shape[1], out = new Float32Array(O);
    for (let o = 0; o < O; o++) {
      let s = b[o];
      const wo = o * I;
      for (let i = 0; i < I; i++) s += w[wo + i] * inp[i];
      out[o] = relu && s < 0 ? 0 : s;
    }
    return out;
  };
  const h = fc(x, L.f1, true);
  const lg = fc(h, L.f2, false);
  let m = -Infinity;
  for (const v of lg) if (v > m) m = v;
  let sum = 0;
  const p = new Float32Array(lg.length);
  for (let i = 0; i < lg.length; i++) { p[i] = Math.exp(lg[i] - m); sum += p[i]; }
  for (let i = 0; i < p.length; i++) p[i] /= sum;
  return p;
}
export function topK(p, k = 5) {
  const idx = [...p.keys()].sort((a, b) => p[b] - p[a]).slice(0, k);
  return idx.map((i) => ({ i, p: p[i] }));
}
