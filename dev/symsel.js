// Dev tool: choose a few representative Detexify samples per symbol as $P templates, and measure
// (dev/detexify_samples.json is made from the Detexify dump by InkLab_train/detexify/extract.py; not in the repo)
// held-out accuracy before/after (plus that our own letters and digits still read as themselves).
import { classifyGlyph, addTemplates, glyphDistance } from '../js/recognizer.js';
import { write, reseed } from './sloppy.js';

const shuffle = (a, seed) => { let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); return a.map((x) => [r(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]); };

function medoids(list, K) {
  const n = list.length, D = Array.from({ length: n }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) D[i][j] = D[j][i] = glyphDistance(list[i], list[j]);
  // greedy BUILD: each new medoid lowers the total distance most
  const best = new Float32Array(n).fill(Infinity), chosen = [];
  for (let k = 0; k < K; k++) {
    let bi = -1, bv = Infinity;
    for (let c = 0; c < n; c++) {
      if (chosen.includes(c)) continue;
      let tot = 0;
      for (let i = 0; i < n; i++) tot += Math.min(best[i], D[c][i]);
      if (tot < bv) { bv = tot; bi = c; }
    }
    chosen.push(bi);
    for (let i = 0; i < n; i++) best[i] = Math.min(best[i], D[bi][i]);
  }
  return chosen.map((i) => list[i]);
}

const norm = (strokes) => strokes.map((s) => s.map((p) => [p[0], p[1]]));

export async function run({ K = 12, nTrain = 160, nTest = 150 } = {}) {
  const all = await (await fetch('/dev/detexify_samples.json')).json();
  const train = {}, test = {};
  for (const [lab, list] of Object.entries(all)) {
    const sh = shuffle(list.map(norm), 11);
    test[lab] = sh.slice(0, nTest);
    train[lab] = sh.slice(nTest, nTest + nTrain);
  }
  const ours = [...'0123456789xyacenst+'].map((ch) => { reseed(ch.charCodeAt(0)); return { ch, strokes: write(ch, 0, 0, 1) }; });
  const score = () => {
    const r = {};
    for (const [lab, list] of Object.entries(test)) r[lab] = list.filter((s) => classifyGlyph(s)[0].label === lab).length / list.length;
    const bad = ours.filter((o) => { const top = classifyGlyph(o.strokes)[0].label; return top !== o.ch && Object.keys(all).includes(top); }).map((o) => o.ch);
    return { acc: r, oursStolen: bad };
  };
  addTemplates({});
  const before = score();
  const pick = {};
  for (const [lab, list] of Object.entries(train)) pick[lab] = medoids(list, K);
  addTemplates(pick);
  const after = score();
  // round coordinates for a small file
  const out = {};
  for (const [lab, list] of Object.entries(pick)) out[lab] = list.map((st) => st.map((s) => s.map((p) => [Math.round(p[0]), Math.round(p[1])])));
  return { before, after, json: JSON.stringify(out) };
}
