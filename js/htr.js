// Whole-word handwriting reader: a stroke-based BiLSTM + CTC network (xournalpp-htr-online-htr, MIT),
// run offline in the browser with onnxruntime-web. It reads a word or a line straight from the pen
// strokes, so letters drawn in any number of strokes, joined-up writing and spacing all count.
//
// Features follow the model card: shift to the ink's top-left, scale so the ink is 1 tall,
// resample each stroke at equal arc-length steps (points_per_unit per unit), then (dx, dy, start).

let ortP = null, sessP = null, cfg = null, failed = false;

async function session() {
  if (failed) return null;
  if (!sessP) {
    sessP = (async () => {
      const ort = await import('../vendor/ort/ort.wasm.bundle.min.mjs');
      // the bundle carries its own loader; only the .wasm binary is fetched
      ort.env.wasm.wasmPaths = { wasm: new URL('../vendor/ort/ort-wasm-simd-threaded.wasm', import.meta.url).href };
      ort.env.wasm.numThreads = 1; // no cross-origin isolation needed
      cfg = await (await fetch(new URL('../models/htr/config.json', import.meta.url))).json();
      const s = await ort.InferenceSession.create(new URL('../models/htr/model.onnx', import.meta.url).href, { executionProviders: ['wasm'] });
      ortP = ort;
      return s;
    })().catch((e) => { failed = true; console.warn('handwriting model unavailable', e); return null; });
  }
  return sessP;
}
export const warm = () => { session(); };
export const ready = () => !!ortP && !failed;
export const unavailable = () => failed;

// strokes: arrays of [x, y] points, in writing order, y down
export function features(strokes, ppu = 20) {
  strokes = strokes.filter((s) => s && s.length);
  if (!strokes.length) return new Float32Array(0);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  let scale = y1 - y0;
  if (scale < 1e-8) scale = x1 - x0;
  if (scale < 1e-8) scale = 1;
  const xs = [], ys = [], st = [];
  for (const s of strokes) {
    const p = s.map(([x, y]) => [(x - x0) / scale, (y - y0) / scale]);
    let pts;
    if (p.length < 2) pts = p;
    else {
      const arc = [0];
      for (let i = 1; i < p.length; i++) arc.push(arc[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      const L = arc[arc.length - 1];
      if (L < 1e-8) pts = [p[0]];
      else {
        const n = Math.max(2, Math.ceil(L * ppu) + 1);
        pts = [];
        let j = 0;
        for (let k = 0; k < n; k++) {
          const g = (L * k) / (n - 1);
          while (j < arc.length - 2 && arc[j + 1] < g) j++;
          const seg = arc[j + 1] - arc[j] || 1;
          const t = Math.min(1, Math.max(0, (g - arc[j]) / seg));
          pts.push([p[j][0] + (p[j + 1][0] - p[j][0]) * t, p[j][1] + (p[j + 1][1] - p[j][1]) * t]);
        }
      }
    }
    pts.forEach((q, i) => { xs.push(q[0]); ys.push(q[1]); st.push(i === 0 ? 1 : 0); });
  }
  const T = xs.length, f = new Float32Array(T * 3);
  for (let i = 0; i < T; i++) {
    f[i * 3] = i ? xs[i] - xs[i - 1] : 0;
    f[i * 3 + 1] = i ? ys[i] - ys[i - 1] : 0;
    f[i * 3 + 2] = st[i];
  }
  return f;
}

// log-probabilities per frame: { T, C, lp: Float32Array(T*C), charset, blank }
export async function infer(strokes) {
  const s = await session();
  if (!s) return null;
  const f = features(strokes, cfg.features.points_per_unit);
  const T = f.length / 3;
  if (T < 2) return null;
  const input = new ortP.Tensor('float32', f, [T, 1, 3]);
  const out = await s.run({ [s.inputNames[0]]: input });
  const t = out[s.outputNames[0]];
  const C = t.dims[2];
  return { T, C, lp: t.data, charset: cfg.charset, blank: C - 1 };
}

// best path: collapse repeats, drop blanks; also where each character sits in time
export function greedy(r) {
  const { T, C, lp, charset, blank } = r;
  let text = '', prev = -1;
  const at = [];
  for (let t = 0; t < T; t++) {
    let b = 0, bv = -Infinity;
    for (let c = 0; c < C; c++) { const v = lp[t * C + c]; if (v > bv) { bv = v; b = c; } }
    if (b !== blank && b !== prev) { text += charset[b]; at.push(t); }
    prev = b;
  }
  return { text, at };
}

const LSE = (a, b) => (a === -Infinity ? b : b === -Infinity ? a : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b))));
// log P(label | frames t0..t1) under CTC
export function ctcScore(r, label, t0 = 0, t1 = r.T) {
  const { C, lp, charset, blank } = r;
  const idx = [];
  for (const ch of label) { const i = charset.indexOf(ch); if (i < 0) return -Infinity; idx.push(i); }
  const S = 2 * idx.length + 1, ext = [];
  for (let i = 0; i < S; i++) ext.push(i % 2 ? idx[(i - 1) / 2] : blank);
  let a = new Array(S).fill(-Infinity);
  a[0] = lp[t0 * C + ext[0]];
  if (S > 1) a[1] = lp[t0 * C + ext[1]];
  for (let t = t0 + 1; t < t1; t++) {
    const n = new Array(S).fill(-Infinity);
    for (let s = 0; s < S; s++) {
      let v = a[s];
      if (s > 0) v = LSE(v, a[s - 1]);
      if (s > 1 && ext[s] !== blank && ext[s] !== ext[s - 2]) v = LSE(v, a[s - 2]);
      n[s] = v + lp[t * C + ext[s]];
    }
    a = n;
  }
  return S > 1 ? LSE(a[S - 1], a[S - 2]) : a[S - 1];
}

function edit(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// read a line: the network's own reading, each word snapped to the word list when the ink agrees
// returns { text, conf, lex, words: [{ text, conf, lex }] }
export async function read(strokes, lexicon) {
  const r = await infer(strokes);
  if (!r) return null;
  const g = greedy(r);
  if (!g.text.trim()) return null;
  // cut the frames into words at the spaces the network wrote
  const parts = [];
  let cur = null;
  [...g.text].forEach((ch, i) => {
    if (ch === ' ') { cur = null; return; }
    if (!cur) { cur = { s: '', t0: g.at[i] }; parts.push(cur); }
    cur.s += ch; cur.t1 = g.at[i];
  });
  parts.forEach((p, i) => {
    p.a = i ? Math.floor((parts[i - 1].t1 + p.t0) / 2) + 1 : 0;
    p.b = i < parts.length - 1 ? Math.floor((p.t1 + parts[i + 1].t0) / 2) + 1 : r.T;
  });
  const words = [];
  for (const p of parts) {
    const raw = p.s, low = raw.toLowerCase();
    const own = ctcScore(r, raw, p.a, p.b);
    let best = { text: raw, sc: own, lex: !!(lexicon && lexicon.has(low)) };
    if (lexicon && !best.lex && /^[a-z]+$/i.test(raw)) {
      for (const w of lexicon) {
        if (Math.abs(w.length - low.length) > 2 || edit(w, low, 2) > 2) continue;
        // keep the writer's capital
        const cand = /^[A-Z]/.test(raw) ? w[0].toUpperCase() + w.slice(1) : w;
        const sc = ctcScore(r, cand, p.a, p.b);
        // a dictionary word wins if the ink makes it nearly as likely as the raw reading
        if (sc > best.sc - 2.5 * (best.lex ? 0 : 1) && (!best.lex || sc > best.sc)) best = { text: cand, sc, lex: true };
      }
    }
    const n = Math.max(1, best.text.length);
    words.push({ text: best.text, lex: best.lex, conf: Math.exp(Math.max(-30, best.sc) / n) });
  }
  const conf = words.reduce((m, w) => Math.min(m, w.conf), 1);
  const text = words.map((w) => w.text).join(' ');
  return { text, conf, lex: words.every((w) => w.lex), words, raw: g.text, r, sc: ctcScore(r, text) };
}
