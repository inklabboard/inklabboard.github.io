// Handwriting → words. A small offline CNN (trained on EMNIST handwritten letters and digits)
// reads characters; a search tries the ways the strokes can group into letters (H is three
// strokes, the dot of an i belongs to its stem) and prefers real words from a word list.
// Print-style writing works best; joined-up cursive is not read.

import { netNow, rasterize, classify, topK } from './nets.js';
import { bbox } from './util.js';
import { WORDS, SKETCH_WORDS } from './lexicon.js';

export const LEX = new Set([...WORDS, ...SKETCH_WORDS]);

function edit1(a, b) {
  // true if a and b differ by at most one edit
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, e = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++e > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return e + (a.length - i) + (b.length - j) <= 1;
}
let byLen = null;
function nearWord(w) {
  if (!byLen) { byLen = new Map(); for (const x of LEX) { const k = x.length; if (!byLen.has(k)) byLen.set(k, []); byLen.get(k).push(x); } }
  for (const L of [w.length, w.length - 1, w.length + 1]) for (const x of byLen.get(L) || []) if (edit1(w, x)) return x;
  return null;
}

// letters the network confuses, folded together for the word list
const fold = (s) => s.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l').replace(/5/g, 's');

// strokes of one line (notes objects) → { text, conf, lex } or null
export function readWords(strokes, viewScale = 1) {
  const net = netNow('letternet');
  if (!net) return null;
  const S = strokes.filter((s) => !s.hl && s.pts && s.pts.length).map((s) => ({ s, b: bbox(s.pts) }));
  if (!S.length || S.length > 40) return null;
  // letter height: the taller strokes (dots and crossbars are small)
  // (crossbars, dots and fragments don't count, so "Hi" isn't measured by its little i)
  const hs0 = S.map((x) => x.b.h).sort((a, b) => b - a);
  const hs = hs0.filter((h) => h > hs0[0] * 0.2);
  const H = Math.max(hs[Math.floor(hs.length * 0.3)] || hs0[0], 8 / viewScale);
  const B = bbox(S.flatMap((x) => [[x.b.minX, x.b.minY], [x.b.maxX, x.b.maxY]]));
  if (B.h > H * 2.6) return null; // more than one line, or a drawing
  if (B.h * viewScale < 14) return null;
  S.sort((a, b) => a.b.minX - b.b.minX);
  // words: split where the gap between ink is wide — wider than this writer's usual letter spacing
  const gaps = [];
  { let right = S[0].b.maxX; for (let i = 1; i < S.length; i++) { gaps.push(S[i].b.minX - right); right = Math.max(right, S[i].b.maxX); } }
  const pos = gaps.filter((g) => g > 0).sort((a, b) => a - b);
  const usual = pos.length ? pos[Math.floor(pos.length / 2)] : 0;
  const split = Math.max(H * 0.55, usual * 2.2);
  const words = [];
  let cur = [S[0]];
  for (let i = 1; i < S.length; i++) {
    if (gaps[i - 1] > split) { words.push(cur); cur = []; }
    cur.push(S[i]);
  }
  words.push(cur);
  const out = [];
  let lp = 0, chars = 0, lexHits = 0;
  for (const w of words) {
    const r = readWord(net, w, H);
    if (!r) return null;
    out.push(r.text); lp += r.lp; chars += r.n; if (r.lex) lexHits++;
  }
  const text = out.join(' ');
  const avg = Math.exp(lp / Math.max(1, chars));
  return { text, conf: avg, lex: lexHits === words.length, words: out };
}

function readWord(net, S, H) {
  const n = S.length;
  // possible letters for every run of 1–6 neighbouring strokes
  const cache = new Map();
  const groupChars = (i, k) => {
    const key = i + ':' + k;
    if (cache.has(key)) return cache.get(key);
    const g = S.slice(i, i + k);
    const b = bbox(g.flatMap((x) => [[x.b.minX, x.b.minY], [x.b.maxX, x.b.maxY]]));
    let res = null;
    // a letter is not much wider than tall, and its strokes overlap or touch
    let gapOk = true;
    for (let j = 1; j < g.length; j++) if (g[j].b.minX - Math.max(...g.slice(0, j).map((x) => x.b.maxX)) > H * 0.28) gapOk = false;
    if (b.w <= H * 1.5 && gapOk) {
      const img = rasterize(g.map((x) => x.s.pts), { box: 22, half: 0.75 });
      const p = classify(net, img);
      res = topK(p, 5).map((t) => ({ c: net.cats[t.i], lp: Math.log(Math.max(1e-6, t.p)) }));
      // a tiny mark alone is a dot, not a letter
      if (k === 1 && b.h < H * 0.25 && b.w < H * 0.25) res = null;
    }
    cache.set(key, res);
    return res;
  };
  let beam = [{ i: 0, str: '', lp: 0 }];
  const done = [];
  for (let step = 0; step < n && beam.length; step++) {
    const next = [];
    for (const h of beam) {
      if (h.i >= n) { done.push(h); continue; }
      // up to six strokes to a letter: an H with its crossbar drawn in pieces still reads
      for (let k = 1; k <= 6 && h.i + k <= n; k++) {
        const cs = groupChars(h.i, k);
        if (!cs) continue;
        for (const c of cs.slice(0, 4)) next.push({ i: h.i + k, str: h.str + c.c, lp: h.lp + c.lp - (k > 1 ? 0.15 * (k - 1) : 0), k0: h.i === 0 ? k : h.k0 });
      }
    }
    // keep the best few for every point reached: a letter of many strokes (H in five pieces)
    // must not lose to guesses that have simply read fewer strokes so far
    next.sort((a, b) => b.lp - a.lp);
    const per = new Map();
    beam = next.filter((h) => { const c = per.get(h.i) || 0; per.set(h.i, c + 1); return c < 14; }).slice(0, 90);
  }
  for (const h of beam) if (h.i >= n) done.push(h);
  if (!done.length) return null;
  // choose: real words win unless the letters clearly say something else
  let best = null;
  for (const h of done) {
    const f = fold(h.str);
    let score = h.lp / h.str.length, lex = false, text = h.str;
    if (LEX.has(f)) { score += 1.6; lex = true; text = f; }
    else if (f.length >= 4) { const near = nearWord(f); if (near) { score += 0.8; lex = true; text = near; } }
    if (!best || score > best.score) best = { score, text, lp: h.lp, n: h.str.length, lex, raw: h.str, k0: h.k0 };
  }
  // keep a capital at the start when it was written as one ("Hi", "Paris")
  // (c, o, s, v… look the same in both cases, so those stay small)
  // (c, o, s, v… look the same in both cases, so those are capital only when as tall as the tall letters)
  const first = best.raw[0] || '';
  let cap = /^[ABDEGHIJLNQRT]/.test(first);
  if (/^[CKMOPSUVWXYZF]/.test(first) && best.k0) {
    const g = S.slice(0, best.k0), gh = Math.max(...g.map((x) => x.b.maxY)) - Math.min(...g.map((x) => x.b.minY));
    // taller than the rest of the word's letters (dots and crossbars aside)
    const top = Math.max(...S.map((x) => x.b.h));
    const rest = S.slice(best.k0).map((x) => x.b.h).filter((h) => h > top * 0.3).sort((a, b) => a - b);
    // f is tall anyway: a capital F must top even the tall letters (h, l, t)
    cap = rest.length > 0 && gh > (first === 'F' ? rest[rest.length - 1] * 1.1 : rest[Math.floor(rest.length / 2)] * 1.25);
  }
  if (cap && best.text.length > 1) best.text = best.text[0].toUpperCase() + best.text.slice(1);
  else if (!best.lex) best.text = best.raw;
  return best;
}
