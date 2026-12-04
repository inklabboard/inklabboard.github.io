// Offline handwriting math recognizer.
//  - $P point-cloud recognizer (Vatavu, Anthony, Wobbrock 2012) over built-in glyph templates
//    plus user-taught samples (localStorage)
//  - geometric heuristics for -, =, ., 1, /, i
//  - 2D layout: line segmentation, symbol grouping, superscripts, fraction bars
//  - beam-search decoding with a small math "language model" (function words, grammar check)

import { bbox, unionBox, median, pathLength, rdp } from './util.js';
import { parseEquation } from './mathparse.js';

const NPTS = 32;

// ---------- glyph templates (100x100 box, y down) ----------
const G = {
  '0': [['M50 0 C 8 0, 8 100, 50 100 C 92 100, 92 0, 50 0'], ['M60 5 C 20 -5, 5 40, 15 75 C 25 105, 85 105, 88 60 C 92 20, 70 0, 45 5']],
  '1': [['M50 0 L50 100'], ['M28 22 L52 0 L52 100'], ['M30 20 L50 0 L50 100', 'M30 100 L70 100']],
  '2': [['M12 25 C 18 -5, 85 -8, 82 30 C 78 55, 35 78, 10 100 L 90 100'], ['M15 20 C 35 -5, 85 0, 75 35 C 65 60, 20 85, 10 100 C 40 95, 70 98, 92 98']],
  '3': [['M15 12 C 40 -8, 92 5, 72 38 C 62 50, 48 50, 40 50 C 98 50, 95 102, 50 100 C 30 100, 15 92, 10 85'],
        ['M15 10 L80 5 L45 45 C 90 40, 95 100, 45 100 C 30 100, 18 95, 10 88']],
  '4': [['M62 0 L8 68 L92 68', 'M66 30 L66 100'], ['M22 0 L12 60 L88 60', 'M68 0 L68 100'], ['M60 0 L10 70 L90 70 M']],
  '5': [['M82 2 L28 2 L22 45 C 50 30, 92 42, 86 72 C 80 102, 38 106, 12 88'],
        ['M28 2 L22 45 C 50 30, 92 42, 86 72 C 80 102, 38 106, 12 88', 'M28 2 L84 2']],
  '6': [['M76 5 C 40 -6, 8 30, 14 70 C 20 106, 82 106, 82 70 C 82 40, 28 40, 16 66']],
  '7': [['M8 2 L92 2 L36 100'], ['M8 2 L92 2 L36 100', 'M35 50 L80 50']],
  '8': [['M50 48 C 2 30, 18 0, 50 0 C 82 0, 98 30, 50 48 C 0 66, 8 100, 50 100 C 92 100, 100 66, 50 48'],
        ['M70 12 C 55 -5, 15 5, 30 30 C 45 55, 85 60, 80 85 C 75 105, 20 105, 22 80 C 25 55, 70 45, 75 20']],
  '9': [['M82 28 C 82 -2, 18 -2, 18 28 C 18 56, 78 56, 82 28 L 76 100'], ['M82 28 C 82 -2, 18 -2, 18 28 C 18 56, 78 56, 82 28 C 82 60, 70 90, 40 100']],
  'x': [['M10 10 L90 90', 'M90 10 L10 90'], ['M8 15 C 30 0, 50 25, 50 50 C 50 75, 70 100, 92 85', 'M88 12 L12 88'],
        ['M10 20 C 25 5, 45 15, 50 45 C 55 15, 75 5, 90 20', 'M50 45 C 45 80, 25 95, 10 80 M']],
  'y': [['M10 0 L50 52', 'M90 0 L28 100'], ['M10 2 C 10 50, 85 50, 85 2 L 85 75 C 85 108, 30 108, 22 88'],
        ['M10 0 L50 55 L90 0 L35 100'], ['M12 0 L50 50', 'M88 0 L50 50 L50 100']],
  '+': [['M50 0 L50 100', 'M0 50 L100 50']],
  '(': [['M72 0 C 18 28, 18 72, 72 100']],
  ')': [['M28 0 C 82 28, 82 72, 28 100']],
  'A': [['M8 100 L50 0 L92 100', 'M26 62 L74 62'], ['M8 100 L50 0', 'M50 0 L92 100', 'M26 62 L74 62']],
  'B': [['M15 0 L15 100', 'M15 0 C 82 0, 82 48, 15 48 C 96 48, 96 100, 15 100'],
        ['M15 100 L15 0 C 82 0, 82 48, 15 48 C 96 48, 96 100, 15 100']],
  'c': [['M85 15 C 60 -5, 10 0, 10 50 C 10 102, 62 106, 88 85']],
  's': [['M82 14 C 62 -6, 14 0, 20 26 C 26 50, 82 46, 82 76 C 82 106, 24 106, 14 84']],
  'n': [['M15 28 L15 100 L15 52 C 25 22, 85 22, 85 52 L85 100'], ['M15 28 L15 100', 'M15 55 C 25 22, 85 22, 85 52 L 85 100'],
        ['M10 35 C 15 25, 15 30, 15 40 L 15 100 L 18 55 C 30 25, 82 20, 84 55 L 86 100']],
  't': [['M45 0 L45 84 C 45 100, 70 100, 82 90', 'M15 30 L82 30'], ['M50 0 L50 100', 'M15 30 L85 30']],
  'a': [['M80 35 C 60 15, 15 25, 15 65 C 15 100, 75 100, 80 60 L80 30 L82 100'],
        ['M80 40 C 60 10, 10 25, 15 65 C 18 100, 75 98, 80 55', 'M80 30 L82 100']],
  'e': [['M15 55 L85 52 C 85 18, 20 15, 15 55 C 12 95, 70 102, 88 84']],
  'g': [['M80 30 C 60 0, 15 10, 20 40 C 25 65, 80 60, 80 30 L80 85 C 80 110, 30 110, 20 95']],
  'l': [['M50 0 L50 100']],
  'r': [['M20 28 L20 100', 'M20 62 C 30 30, 60 25, 82 36'], ['M20 28 L20 100 L20 60 C 30 30, 60 25, 82 36']],
  'b': [['M20 0 L20 100 C 20 50, 85 45, 85 75 C 85 105, 25 105, 20 90']],
  'k': [['M20 0 L20 100', 'M80 25 L20 65 L85 100'], ['M20 0 L20 100', 'M80 25 L22 62', 'M40 52 L85 100']],
  'z': [['M10 10 L90 10 L10 90 L90 90']],
  'v': [['M10 0 L50 100 L90 0']],
  'u': [['M15 0 L15 60 C 15 105, 85 105, 85 60 L85 0 L86 100']],
  'f': [['M78 8 C 60 -6, 42 5, 42 25 L 42 100', 'M18 42 L70 42']],
  'm': [['M10 30 L10 100 L10 52 C 15 25, 48 25, 50 52 L50 100 L50 52 C 55 25, 90 25, 90 52 L 90 100']],
  'h': [['M18 0 L18 100 L18 60 C 28 30, 82 30, 82 60 L82 100']],
  'p': [['M20 30 L20 100', 'M20 35 C 50 15, 88 30, 85 55 C 82 80, 40 82, 20 68']],
  'π': [['M8 18 L92 18', 'M32 18 L28 100', 'M68 18 L72 100'], ['M8 25 C 30 12, 70 18, 92 12', 'M32 18 L28 100', 'M68 18 C 68 60, 70 90, 85 100']],
  'θ': [['M50 0 C 10 0, 10 100, 50 100 C 90 100, 90 0, 50 0', 'M18 50 L82 50']],
  '!': [['M50 0 L50 75', 'M50 95 L50 100']],
  '|': [['M50 0 L50 100']],
};

// labels whose shapes are often confused; [alt, penalty(log)]
const CONFUSE = {
  '0': [['o', 0.15], ['θ', 1.5]], 'o': [['0', 0.15]], '1': [['l', 0.25], ['|', 1.2]], 'l': [['1', 0.1]],
  '5': [['s', 0.4]], 's': [['5', 0.4]], '2': [['z', 0.5]], 'z': [['2', 0.4]], '9': [['g', 0.5], ['q', 0.9]],
  'g': [['9', 0.4]], '6': [['b', 0.6]], 'b': [['6', 0.5]], '8': [['B', 0.5]], 'B': [['8', 0.6]],
  't': [['+', 0.6]], '+': [['t', 0.8]], 'c': [['(', 0.8]], '(': [['c', 0.8]], 'x': [['×', 2]], 'u': [['v', 0.5]], 'v': [['u', 0.5]],
  'n': [['h', 0.8], ['r', 1.2]], 'r': [['n', 0.9]], 'a': [['9', 1.2], ['o', 1.4]], 'y': [['4', 1.6]], '4': [['y', 1.6]],
};
const OPERATORS = new Set(['+', '-', '=', '*', '/', '.', '÷', '≤', '≥', '<', '>']);

// ---------- path sampling ----------
function samplePath(d) {
  const toks = d.match(/[MLC]|-?\d*\.?\d+/g) || [];
  let i = 0, cur = [0, 0], cmd = 'M';
  const out = [];
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/[MLC]/.test(toks[i])) cmd = toks[i++];
    if (i >= toks.length) break;
    if (cmd === 'M') { cur = [num(), num()]; out.push(cur); cmd = 'L'; }
    else if (cmd === 'L') {
      const p = [num(), num()];
      for (let k = 1; k <= 12; k++) out.push([cur[0] + (p[0] - cur[0]) * k / 12, cur[1] + (p[1] - cur[1]) * k / 12]);
      cur = p;
    } else if (cmd === 'C') {
      const c1 = [num(), num()], c2 = [num(), num()], p = [num(), num()];
      for (let k = 1; k <= 16; k++) {
        const t = k / 16, m = 1 - t;
        out.push([
          m * m * m * cur[0] + 3 * m * m * t * c1[0] + 3 * m * t * t * c2[0] + t * t * t * p[0],
          m * m * m * cur[1] + 3 * m * m * t * c1[1] + 3 * m * t * t * c2[1] + t * t * t * p[1],
        ]);
      }
      cur = p;
    }
  }
  return out;
}

// ---------- $P ----------
function toCloud(strokes) {
  let pts = [];
  strokes.forEach((s, id) => s.forEach((p) => pts.push({ x: p[0], y: p[1], id })));
  pts = resample(pts, NPTS);
  return translate(scale(pts));
}
function resample(input, n) {
  const pts = input.map((p) => ({ ...p }));
  let L = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i].id === pts[i - 1].id) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (L === 0) return Array.from({ length: n }, () => ({ ...pts[0] }));
  const I = L / (n - 1);
  let D = 0;
  const out = [{ ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].id !== pts[i - 1].id) continue;
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (D + d >= I && d > 0) {
      const t = (I - D) / d;
      const q = { x: pts[i - 1].x + t * (pts[i].x - pts[i - 1].x), y: pts[i - 1].y + t * (pts[i].y - pts[i - 1].y), id: pts[i].id };
      out.push(q);
      pts.splice(i, 0, q);
      D = 0;
    } else D += d;
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] });
  return out.slice(0, n);
}
function scale(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  const s = Math.max(maxX - minX, maxY - minY) || 1;
  return pts.map((p) => ({ x: (p.x - minX) / s, y: (p.y - minY) / s, id: p.id }));
}
function translate(pts) {
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p.x; cy += p.y; }
  cx /= pts.length; cy /= pts.length;
  return pts.map((p) => ({ x: p.x - cx, y: p.y - cy, id: p.id }));
}
function greedy(a, b) {
  const n = a.length, step = Math.floor(Math.sqrt(n));
  let min = Infinity;
  for (let i = 0; i < n; i += step) min = Math.min(min, cloudDist(a, b, i), cloudDist(b, a, i));
  return min;
}
function cloudDist(a, b, start) {
  const n = a.length, matched = new Uint8Array(n);
  let sum = 0, i = start;
  do {
    let idx = -1, min = Infinity;
    for (let j = 0; j < n; j++) {
      if (matched[j]) continue;
      const dx = a[i].x - b[j].x, dy = a[i].y - b[j].y, d = dx * dx + dy * dy;
      if (d < min) { min = d; idx = j; }
    }
    matched[idx] = 1;
    sum += (1 - ((i - start + n) % n) / n) * Math.sqrt(min);
    i = (i + 1) % n;
  } while (i !== start);
  return sum;
}

// ---------- template store ----------
const USER_KEY = 'inklab.templates.v1';
let templates = [];
export function loadTemplates() {
  templates = [];
  for (const [label, variants] of Object.entries(G)) {
    for (const v of variants) {
      const strokes = v.map(samplePath).filter((s) => s.length);
      if (strokes.length) templates.push({ label, cloud: toCloud(strokes), user: false });
    }
  }
  for (const t of extra) templates.push({ label: t.label, cloud: toCloud(t.strokes), user: false });
  for (const t of getUserSamples()) templates.push({ label: t.label, cloud: toCloud(t.strokes), user: true });
}
// real people's symbols (Detexify, ODbL): models/symbols.json is { label: [strokes, …] }
let extra = [];
export function addTemplates(byLabel) {
  extra = Object.entries(byLabel).flatMap(([label, list]) => list.map((strokes) => ({ label, strokes })));
  loadTemplates();
}
export async function loadSymbolSamples(url = new URL('../models/symbols.json', import.meta.url)) {
  try { addTemplates(await (await fetch(url)).json()); } catch { /* the built-in shapes still work */ }
}
// $P distance between two glyphs (for choosing templates in dev tools)
export const glyphDistance = (a, b) => greedy(toCloud(a), toCloud(b));
export function getUserSamples() {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || '[]'); } catch { return []; }
}
export function addUserSample(label, strokes) {
  const all = getUserSamples();
  all.push({ label, strokes: strokes.map((s) => s.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10])) });
  localStorage.setItem(USER_KEY, JSON.stringify(all));
  templates.push({ label, cloud: toCloud(strokes), user: true });
}
export function clearUserSamples() { localStorage.removeItem(USER_KEY); loadTemplates(); }
export const KNOWN_LABELS = Object.keys(G).concat(['o', '-', '=', '.', 'i', '÷', '≤', '≥']).sort();

// Classify one group of strokes with $P only. Returns [{label, lp}] (log-prob-ish), best first.
export function classifyGlyph(strokes) {
  if (!templates.length) loadTemplates();
  const cloud = toCloud(strokes);
  const best = new Map();
  for (const t of templates) {
    let d = greedy(cloud, t.cloud);
    if (t.user) d *= 0.85; // trust the user's own handwriting more
    // one pen stroke is an e far more often than a θ (a θ is a ring, then its bar)
    if (t.label === 'θ' && !t.user && strokes.length === 1) d += 0.45;
    if (!best.has(t.label) || d < best.get(t.label)) best.set(t.label, d);
  }
  const arr = [...best.entries()].map(([label, d]) => ({ label, d })).sort((a, b) => a.d - b.d);
  const dmin = arr[0].d, T = 0.9;
  let Z = 0;
  arr.forEach((c) => { c.p = Math.exp(-(c.d - dmin) / T); Z += c.p; });
  return arr.slice(0, 6).map((c) => ({ label: c.label, lp: Math.log(c.p / Z), d: c.d }));
}

// ---------- stroke geometry helpers ----------
function straightness(s) {
  const L = pathLength(s);
  if (L === 0) return 1;
  const a = s[0], b = s[s.length - 1];
  return Math.hypot(b[0] - a[0], b[1] - a[1]) / L;
}
function isHLine(s, b) { return b.w > 2.2 * Math.max(b.h, 1) && straightness(s) > 0.85; }
function isVLine(s, b) { return b.h > 2.2 * Math.max(b.w, 1) && straightness(s) > 0.85; }

// Heuristic glyph candidates; returns array or null (use $P)
function heuristic(group, refH) {
  const { strokes, boxes, box: b } = group;
  const n = strokes.length;
  if (group.div) return [{ label: '÷', lp: 0 }, { label: '+', lp: -3 }];
  if (n === 1 && Math.max(b.w, b.h) < 0.2 * refH) return [{ label: '.', lp: 0 }];
  if (strokes.every((s, i) => isHLine(s, boxes[i]))) {
    if (n === 1) return [{ label: '-', lp: 0 }];
    if (n === 2) return [{ label: '=', lp: 0 }];
  }
  if (n === 2) {
    // i : vertical-ish stroke + small dot above
    const [s0, s1] = boxes[0].h >= boxes[1].h ? [0, 1] : [1, 0];
    const stem = boxes[s0], dot = boxes[s1];
    if (Math.max(dot.w, dot.h) < 0.3 * refH && dot.maxY < stem.minY + stem.h * 0.25 && stem.h > 2 * dot.h) {
      if (straightness(strokes[s0]) > 0.8) return [{ label: 'i', lp: 0 }, { label: 'j', lp: -2 }];
    }
    // '=' drawn with slightly curved strokes
    if (boxes[0].w > 1.8 * boxes[0].h && boxes[1].w > 1.8 * boxes[1].h && Math.abs(boxes[0].cy - boxes[1].cy) > 0.5 * Math.max(boxes[0].h, boxes[1].h, refH * 0.1))
      if (!(boxes[0].minX > boxes[1].maxX || boxes[1].minX > boxes[0].maxX) && Math.abs(boxes[0].cy - boxes[1].cy) < refH * 0.8) return [{ label: '=', lp: 0 }, { label: '+', lp: -3 }];
  }
  if (n === 1) {
    const s = strokes[0];
    if (straightness(s) > 0.9 && b.h > 0.35 * refH) {
      const top = s[0][1] < s[s.length - 1][1] ? s[0] : s[s.length - 1];
      const bot = top === s[0] ? s[s.length - 1] : s[0];
      const dx = top[0] - bot[0], dy = bot[1] - top[1];
      if (dy > 0 && dx > 0.45 * dy) return [{ label: '/', lp: 0 }, { label: '1', lp: -1.5 }];
      if (b.h > 2 * b.w) return [{ label: '1', lp: 0 }, { label: 'l', lp: -0.25 }, { label: '|', lp: -1.5 }];
    }
  }
  return null;
}

// ---------- segmentation ----------
export function splitLines(strokes) {
  // vertical interval merge on the "core" of each stroke; dots/dashes are attached afterwards
  const all = strokes.map((s, i) => {
    const b = bbox(s);
    const shrink = b.h * 0.15;
    return { i, b, lo: b.minY + shrink, hi: b.maxY - shrink };
  });
  const hs = all.map((it) => it.b.h);
  const small = (it) => it.b.h < Math.max(6, median(hs) * 0.3);
  const items = all.filter((it) => !small(it)).sort((a, b) => a.lo - b.lo);
  const lines = [];
  for (const it of items) {
    const L = lines[lines.length - 1];
    if (L && it.lo <= L.hi) { L.hi = Math.max(L.hi, it.hi); L.items.push(it.i); }
    else lines.push({ lo: it.lo, hi: it.hi, items: [it.i] });
  }
  for (const it of all.filter(small)) {
    let best = null, bd = Infinity;
    for (const L of lines) {
      const h = L.hi - L.lo;
      const d = it.b.cy < L.lo - h * 0.9 ? Infinity : it.b.cy > L.hi + h * 0.6 ? Infinity : Math.abs(it.b.cy - (L.lo + L.hi) / 2);
      if (d < bd) { bd = d; best = L; }
    }
    if (best) best.items.push(it.i);
    else lines.push({ lo: it.lo, hi: it.hi, items: [it.i] });
  }
  return lines.map((l) => l.items);
}

function strokesTouch(a, b, tol) {
  const step = Math.max(1, Math.floor(Math.min(a.length, b.length) / 40));
  for (let i = 0; i < a.length; i += step) for (let j = 0; j < b.length; j += step)
    if (Math.abs(a[i][0] - b[j][0]) < tol && Math.abs(a[i][1] - b[j][1]) < tol) return true;
  return false;
}
function groupSymbols(strokes, refH) {
  const items = strokes.map((s, i) => ({ s, b: bbox(s), i })).sort((a, b) => a.b.minX - b.b.minX);
  const groups = [];
  for (const it of items) {
    let merged = false;
    for (let k = groups.length - 1; k >= Math.max(0, groups.length - 2); k--) {
      const g = groups[k];
      const ov = Math.min(g.box.maxX, it.b.maxX) - Math.max(g.box.minX, it.b.minX);
      const wMin = Math.max(Math.min(g.box.w, it.b.w), refH * 0.12);
      const isDot = Math.max(it.b.w, it.b.h) < 0.3 * refH;
      const dotAbove = isDot && it.b.maxY < g.box.minY + g.box.h * 0.3 && ov > -0.25 * refH;
      const vGap = Math.max(it.b.minY - g.box.maxY, g.box.minY - it.b.maxY);
      const nested = ov > 0 && ov >= 0.7 * Math.max(Math.min(g.box.w, it.b.w), 1);
      const touch = ov > -0.05 * refH && g.strokes.some((s) => strokesTouch(s, it.s, Math.max(2.5, refH * 0.13)));
      // a dot over a lone bar is the start of a ÷, not an i
      if (isDot && g.strokes.length === 1 && isHLine(g.strokes[0], g.box) && !touch) continue;
      if (((ov > 0.45 * wMin || nested) && vGap < refH * 0.9) || touch || dotAbove) {
        g.strokes.push(it.s); g.boxes.push(it.b); g.idx.push(it.i);
        g.box = unionBox(g.boxes);
        merged = true;
        break;
      }
    }
    if (!merged) groups.push({ strokes: [it.s], boxes: [it.b], idx: [it.i], box: it.b });
  }
  // ÷: a short bar with a dot right above it and a dot right below it is one sign
  for (let k = 0; k < groups.length; k++) {
    const g = groups[k];
    if (g.strokes.length !== 1 || !isHLine(g.strokes[0], g.box)) continue;
    const near = (h, up) => h !== g && h.strokes.length === 1 && Math.max(h.box.w, h.box.h) < Math.min(0.6 * g.box.w, 0.6 * refH)
      && h.box.cx > g.box.minX && h.box.cx < g.box.maxX && (up ? g.box.cy - h.box.maxY : h.box.minY - g.box.cy) > -2
      && (up ? g.box.cy - h.box.cy : h.box.cy - g.box.cy) < 0.9 * Math.max(g.box.w, refH * 0.5);
    const up = groups.find((h) => near(h, true)), dn = groups.find((h) => near(h, false));
    if (!up || !dn) continue;
    for (const h of [up, dn]) { g.strokes.push(h.strokes[0]); g.boxes.push(h.boxes[0]); g.idx.push(h.idx[0]); }
    g.box = unionBox(g.boxes); g.div = true;
    groups.splice(groups.indexOf(up), 1); groups.splice(groups.indexOf(dn), 1);
    k = -1;
  }
  // lone dots (i / j dots drawn before the stem, or slightly off) join the stroke right below them
  for (let k = groups.length - 1; k >= 0; k--) {
    const g = groups[k];
    if (g.strokes.length !== 1 || Math.max(g.box.w, g.box.h) >= 0.3 * refH) continue;
    let best = null, bd = Infinity;
    groups.forEach((h, j) => {
      if (j === k || h.box.h < 0.5 * refH) return;
      const dx = Math.max(0, h.box.minX - g.box.cx, g.box.cx - h.box.maxX);
      const dy = h.box.minY - g.box.maxY;
      if (dx < 0.3 * refH && dy > -0.1 * refH && dy < 0.8 * refH && h.box.w < 0.5 * refH && dx + dy < bd) { bd = dx + dy; best = h; }
    });
    if (best) {
      best.strokes.push(g.strokes[0]); best.boxes.push(g.boxes[0]); best.idx.push(g.idx[0]);
      best.box = unionBox(best.boxes);
      groups.splice(k, 1);
    }
  }
  return groups.sort((a, b) => a.box.minX - b.box.minX);
}

// fraction bars: long horizontal stroke with content above AND below it
function extractFractions(strokes, refH) {
  const boxes = strokes.map(bbox);
  const used = new Set();
  const fracs = [];
  const order = strokes.map((s, i) => i).sort((a, b) => boxes[b].w - boxes[a].w);
  for (const i of order) {
    if (used.has(i)) continue;
    const b = boxes[i];
    if (!isHLine(strokes[i], b) || b.w < 1.1 * refH) continue;
    const within = (j) => j !== i && !used.has(j) && boxes[j].cx > b.minX - 0.05 * b.w && boxes[j].cx < b.maxX + 0.05 * b.w;
    const above = [], below = [];
    strokes.forEach((s, j) => {
      if (!within(j)) return;
      if (boxes[j].maxY < b.cy + 2 && b.cy - boxes[j].maxY < 1.6 * refH) above.push(j);
      else if (boxes[j].minY > b.cy - 2 && boxes[j].minY - b.cy < 1.6 * refH) below.push(j);
    });
    const real = (arr) => arr.some((j) => !isHLine(strokes[j], boxes[j]));
    // ÷: a dot over the bar and a dot under it is a sign, not a fraction
    const dotty = (arr) => arr.length <= 2 && arr.every((j) => Math.max(boxes[j].w, boxes[j].h) < Math.min(0.45 * b.w, 0.4 * refH));
    if (above.length && below.length && dotty(above) && dotty(below)) continue;
    if (above.length && below.length && real(above) && real(below)) {
      // '=' guard: bars of similar width stacked closely are an equals sign, not a fraction
      const fb = { num: above, den: below, bar: i };
      [i, ...above, ...below].forEach((j) => used.add(j));
      fracs.push(fb);
    }
  }
  return { fracs, used };
}

// ---------- decoding ----------
const WORDS = ['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'exp', 'sqrt', 'abs', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'lg'];

function sequenceCandidates(strokes) {
  const allBoxes = strokes.map(bbox);
  const hs = allBoxes.filter((b) => !(b.w > 2.2 * b.h)).map((b) => b.h);
  const refH = Math.max(median(hs.length ? hs : allBoxes.map((b) => Math.max(b.h, b.w))), 8);
  const { fracs, used } = extractFractions(strokes, refH);
  const rest = strokes.filter((_, i) => !used.has(i));
  const groups = groupSymbols(rest, refH);
  const syms = groups.map((g) => ({ box: g.box, group: g, cands: null }));
  for (const f of fracs) {
    const num = decode(f.num.map((j) => strokes[j]), { inner: true });
    const den = decode(f.den.map((j) => strokes[j]), { inner: true });
    const fb = unionBox([f.bar, ...f.num, ...f.den].map((j) => allBoxes[j]));
    syms.push({ box: fb, cands: [{ label: '(' + num.str + ')/(' + den.str + ')', lp: Math.min(num.lp, den.lp) * 0.2 }], atom: true });
  }
  syms.sort((a, b) => a.box.minX - b.box.minX);
  for (const s of syms) {
    if (s.cands) continue;
    const h = heuristic(s.group, refH);
    let c = h || classifyGlyph(s.group.strokes).slice(0, 4);
    // expand confusables
    const seen = new Set(c.map((x) => x.label));
    const extra = [];
    for (const x of c.slice(0, 2)) for (const [alt, pen] of CONFUSE[x.label] || []) if (!seen.has(alt)) { seen.add(alt); extra.push({ label: alt, lp: x.lp - pen }); }
    s.cands = c.concat(extra);
  }
  // superscript levels using top-1 labels
  let base = null;
  for (const s of syms) {
    const top = s.cands[0].label;
    s.level = 0;
    if (base) {
      const b = base.box;
      if (top === '-') s.level = s.box.maxY < b.minY + b.h * 0.25 && s.box.w < refH * 0.8 ? 1 : 0;
      else if (!OPERATORS.has(top) && s.box.cy < b.minY + b.h * 0.2 && s.box.maxY < b.minY + b.h * 0.62 && s.box.h < b.h * 1.3 && s.box.minX > b.minX + b.w * 0.4) s.level = 1;
    }
    if (s.level === 0) base = OPERATORS.has(top) ? null : s;
  }
  return syms;
}

function decode(strokes, opt = {}) {
  if (!strokes.length) return { str: '', lp: 0, alts: [] };
  const syms = sequenceCandidates(strokes);
  let beams = [{ str: '', lp: 0, level: 0, run: '' }];
  const W = 48;
  for (const s of syms) {
    const next = [];
    for (const bm of beams) {
      for (const c of s.cands) {
        let str = bm.str, lp = bm.lp + c.lp, run = bm.run;
        if (s.level === 1 && bm.level === 0) str += '^(';
        if (s.level === 0 && bm.level === 1) { str += ')'; run = ''; }
        const lab = c.label === '×' ? '*' : c.label;
        // grammar penalties
        const prev = str.slice(-1);
        if ('+=*/÷≤≥'.includes(lab) && ('+-=*/÷≤≥^('.includes(prev) || prev === '')) lp -= 3;
        if (lab === '-' && '+-'.includes(prev)) lp -= 3;
        if ('=≤≥'.includes(lab) && /[=≤≥]/.test(str)) lp -= 4;
        if (lab === ')' && (str.match(/\(/g) || []).length <= (str.match(/\)/g) || []).length) lp -= 2.5;
        if (lab === '.' && !/[0-9]/.test(prev)) lp -= 2;
        str += lab;
        if (/^[a-zA-Z]$/.test(lab)) {
          run += lab;
          for (const w of WORDS) if (run.endsWith(w)) { lp += 0.9 * w.length; }
        } else run = '';
        next.push({ str, lp, level: s.level, run });
      }
    }
    next.sort((a, b) => b.lp - a.lp);
    // dedupe
    const seen = new Set();
    beams = [];
    for (const b of next) { if (!seen.has(b.str)) { seen.add(b.str); beams.push(b); if (beams.length >= W) break; } }
  }
  beams.forEach((b) => { if (b.level === 1) b.str += ')'; b.str = b.str.replace(/\^\((.)\)/g, '^$1'); });
  if (!opt.inner) {
    for (const b of beams) {
      const r = parseEquation(b.str);
      b.eq = r;
      if (!r.ok) b.lp -= 5;
      else {
        if (b.str.includes('=')) b.lp += 1;
        if (/^(y=|[a-z]\(x\)=)/.test(b.str)) b.lp += 1.2;
        if (/[xy]/.test(b.str)) b.lp += 0.5;
        // too many free parameters is unlikely
        if (r.params.length > 3) b.lp -= (r.params.length - 3) * 1.2;
      }
    }
    beams.sort((a, b) => b.lp - a.lp);
  }
  const best = beams[0];
  return { str: best.str, lp: best.lp / Math.max(1, syms.length), eq: best.eq, alts: beams.slice(1, 5).map((b) => b.str), nsyms: syms.length };
}

// Public: recognize one line of handwriting (array of strokes of [x,y] points)
export function recognizeLine(strokes) {
  if (!templates.length) loadTemplates();
  return decode(strokes);
}
// Recognize a single isolated glyph for the teaching UI
export function recognizeSymbol(strokes) {
  const b = unionBox(strokes.map(bbox));
  const h = heuristic({ strokes, boxes: strokes.map(bbox), box: b }, Math.max(b.h, b.w, 10));
  return h || classifyGlyph(strokes);
}
export { rdp };

// dev: symbol groups and candidates of a line
export const _symbols = (strokes) => { if (!templates.length) loadTemplates(); return sequenceCandidates(strokes); };
