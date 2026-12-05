// Follower: reads what is written / typed on the Notes board and keeps the
// Playground (left side) in step with it: equations become graphs, solid names
// become 3D models, and words like "hexagon cross-section", "net" or "split"
// drive the latest solid. Every product stays fully interactive.

import { getEq, addCurve, syncParams, newGraph } from './graph.js';
import { SOLID_KINDS, defaultDims, findSectionPreset } from './solid.js';
import { uid, anim } from './util.js';
import { findFractions, newFractionPanel, focusOf } from './fraction.js';
import { findCell, newCellPanel } from './cell.js';
import { findDiagram, newDiagramPanel, historyMarks, yearsIn, SCIENCE_WORDS } from './science.js';
import { findQuantum, newQuantum, updateQuantum } from './quantum.js';
import { linearInfo } from './algebra.js';
import { findChem, newChem } from './chem.js';

// longer / more specific phrases first
const SOLID_WORDS = [
  ['triPrism', /triangular\s+prism|三棱柱/i],
  ['hexPrism', /hexagonal\s+prism|六棱柱/i],
  ['squarePyramid', /(square\s+)?pyramid|四棱锥|金字塔/i],
  ['tetrahedron', /tetrahedron|四面体|三棱锥/i],
  ['octahedron', /octahedron|八面体/i],
  ['cuboid', /cuboid|rectangular\s+(prism|box|solid)|\bbox\b|长方体/i],
  ['cube', /\bcubes?\b(?!\s+roots?)|正方体|立方体/i],
  ['frustum', /frustum|truncated\s+cone|圆台/i],
  ['cylinder', /cylinders?|圆柱/i],
  ['cone', /\bcones?\b|圆锥/i],
  ['triPrism', /(?<!(pentagonal|octagonal|rectangular|square|hexagonal)\s+)\bprisms?\b|棱柱/i],
  ['sphere', /(?<!inscribed\s)spheres?\b|\bball\b|(?<!内切)球/i],
];

// named curves → example equations (used when a line names a concept but has no equation)
const CONCEPTS = [
  [/parabola|quadratic|抛物线|二次函数/i, 'y=x^2'],
  [/\bcubic\b|三次函数/i, 'y=x^3-3x'],
  [/\bcos(ine)?\b|余弦/i, 'y=cos(x)'],
  [/\btan(gent)?\s*(function|graph|curve|wave)|正切/i, 'y=tan(x)'],
  [/\bsin(e)?\b(\s*(wave|function|graph|curve))?|正弦/i, 'y=A sin(x)+B'],
  [/exponential|指数函数/i, 'y=e^x'],
  [/logarithm|\bln\b|\blog\s*(function|graph|curve)|对数函数/i, 'y=ln(x)'],
  [/hyperbola|reciprocal|inverse\s+proportion|反比例|双曲线/i, 'y=k/x'],
  [/absolute\s+value|绝对值/i, 'y=abs(x)'],
  [/square\s+root|平方根/i, 'y=sqrt(x)'],
  [/cube\s+root|立方根/i, 'y=cbrt(x)'],
  [/linear\s+(function|equation|graph)|slope|一次函数|直线方程/i, 'y=kx+b'],
  [/\bcircle\s+(equation|graph)|圆的方程/i, 'x^2+y^2=r^2'],
  [/\bellipse\s+(equation|graph)|椭圆/i, 'x^2/4+y^2=1'],
];

const SECTION_WORD = /cross[\s-]*sections?|\bsections?\b|\bslices?\b|\bslicing\b|\bcut(ting)?\s*(plane|through)?|截面|切面|截/i;
const SECTION_SHAPES = [
  [3, /triang|三角/i],
  [6, /hexagon|六边/i],
  [5, /pentagon|五边/i],
  [4, /quadrilateral|square|rectangle|rhombus|trapezoid|parallelogram|四边|正方形|矩形|长方形|菱形|梯形/i],
];
const NET_WORD = /\bnets?\b|unfold|展开/i;
const SPLIT_WORD = /\bsplit\b|cut\s+(it\s+)?(in\s+)?(half|two|apart)|separate|分割|切开|分开/i;
const SPIN_WORD = /\bspin|rotat|turn\s+it|旋转/i;
const INFO_WORD = /volume|surface\s+area|euler|vertices|edges|faces|体积|表面积|顶点|棱|面数/i;
// lines the follower turns into graphs / solids are not looked up as picture topics
export const TOPIC_SKIP = [...SOLID_WORDS.map((x) => x[1]), ...CONCEPTS.map((x) => x[0]), SECTION_WORD, NET_WORD, SPLIT_WORD, SPIN_WORD, INFO_WORD, ...SCIENCE_WORDS, /\b(plant|animal)\s+cells?\b|^\s*cells?\s*$/i];

const LINK_COLORS = ['#3ddc97', '#4aa3ff', '#ffd23f', '#ff9f43', '#c08bff', '#ff7ac6'];

// multiply out simple brackets: "4(x − 1)" → "4x − 4", "−2(3 − x)" → "−6 + 2x"; null when there is nothing to do
function expandBrackets(s) {
  let done = false;
  const out = String(s).replace(/[−–]/g, '-').replace(/(?<![a-z0-9.)])([+\-]?\s*\d*\.?\d*)\s*\(\s*([^()]+?)\s*\)(?!\s*[(a-z0-9^²])/gi, (m, k, inner) => {
    const ks = k.replace(/\s+/g, '');
    const f = ks === '' || ks === '+' ? 1 : ks === '-' ? -1 : parseFloat(ks);
    if (!isFinite(f)) return m;
    const terms = inner.replace(/\s+/g, '').match(/[+\-]?[^+\-]+/g);
    if (!terms || !terms.every((t) => /^[+\-]?(\d*\.?\d*)([a-z])?$/i.test(t))) return m;
    done = true;
    return ' ' + terms.map((t) => {
      const [, num, v] = t.match(/^([+\-]?\d*\.?\d*)([a-z])?$/i);
      const c = (num === '' || num === '+' ? 1 : num === '-' ? -1 : parseFloat(num)) * f;
      const mag = Math.abs(+c.toFixed(6));
      return (c < 0 ? '- ' : '+ ') + (v ? (mag === 1 ? '' : mag) + v : mag);
    }).join(' ') + ' ';
  });
  return done ? out.replace(/^\s*\+\s*/, '').replace(/=\s*\+\s*/, '= ').replace(/^\s*-\s+/, '-').replace(/=\s*-\s+/, '= -').replace(/\s+/g, ' ').trim() : null;
}

function normalizeMath(s) {
  return s
    .replace(/[²]/g, '^2').replace(/[³]/g, '^3')
    .replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/')
    .replace(/＝/g, '=').replace(/π/g, 'pi');
}

// find the most plausible equation inside a line of free text
export function findEquation(line) {
  const s = normalizeMath(line);
  if (!/[=<>≤≥]/.test(s)) return null;
  const toks = s.split(/\s+|(?<=[:,;])|(?=[,;])/).filter(Boolean);
  let best = null;
  for (let i = 0; i < toks.length; i++) {
    for (let j = toks.length; j > i; j--) {
      const cand = toks.slice(i, j).join(' ').replace(/^[:,;]+|[:,;.]+$/g, '').trim();
      if (!/[=<>≤≥]/.test(cand) || (best && cand.length <= best.text.length)) continue;
      const eq = getEq(cand);
      if (!eq.ok) continue;
      // reject "equations" that are really words glued together
      if (eq.params.length > 3 || eq.params.some((p) => p.length > 1)) continue;
      // short letter groups like mx, bx, kx are coefficient·variable, not English words
      if (/^[<>≤≥]|[<>≤≥=]$/.test(cand)) continue;
      const mathy = (w) => /^(sin|cos|tan|sqrt|cbrt|abs|log|ln|exp|pi|arcsin|arccos|arctan|[xy]+)$/i.test(w) || /^[a-z]x$/.test(w) || /^d[a-z]$/.test(w);
      if (cand.split(/[\s+\-*/^()=<>≤≥]+/).some((w) => /^[a-z]{2,}$/i.test(w) && !mathy(w))) continue;
      if (/[a-z]{4,}/i.test(cand.replace(/sin|cos|tan|sqrt|cbrt|abs|log|ln|exp|pi|arcsin|arccos|arctan/gi, ''))) continue;
      if (!/[xy]/.test(cand.replace(/exp/g, ''))) continue;
      best = { text: cand, eq };
    }
  }
  return best;
}

// what stops a line that looks like a graph ("f(x) = …", "y = …", one with ∫ Σ √) from being drawn, in plain words
export function mathTrouble(line) {
  const s = normalizeMath(line).trim();
  if (!/=/.test(s) || !(/^\s*([a-z]\s*\(\s*x\s*\)|y)\s*=/i.test(s) || /[∫Σ∑√∛^]/.test(s))) return null;
  // plain arithmetic ("2^3 = 8", "√16 = 4") is not a graph: say nothing (the notes check sums)
  if (!/[xy]/i.test(s.replace(/\b(exp|max|sqrt)\b/gi, '')) && !/[∫Σ∑]/.test(s)) return null;
  const eq = getEq(s);
  if (eq.ok) return null;
  const e = eq.error || '';
  if (/No x or y/.test(e)) return null;
  const um = e.match(/^Unexpected "(.+)"/);
  const msg = /needs/.test(e) ? e
    : /^Unexpected end/.test(e) ? 'it stops too soon: something is missing at the end'
    : /^Expected \)/.test(e) ? 'a bracket is opened but never closed'
    : /^Expected/.test(e) ? 'a part is missing (check the commas and brackets)'
    : um ? `"${um[1]}" doesn't fit there`
    : /No x or y/.test(e) ? 'there is no x or y in it to graph'
    : /Too many/.test(e) ? 'use one "=" per line'
    : e || 'it does not read as an equation';
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  return esc(`Can't graph that line: ${msg}.`);
}

export function findSolid(line) {
  for (const [kind, re] of SOLID_WORDS) if (re.test(line)) return kind;
  return null;
}

export class Follower {
  constructor(app) {
    this.app = app;
  }
  get P() { return this.app.playground; }

  // while a number in a line is being dragged: update what the line drew, in place
  liveText(o) {
    const P = this.P, L = o.link;
    if (!P || !L || o.text.includes('\n')) return false;
    const line = o.text.trim();
    if (L.curves.length === 1 && !L.solids.length && !(L.points && L.points.length)) {
      const f = findEquation(line);
      const G = P.find(L.curves[0].g), c = G && G.curves.find((k) => k.id === L.curves[0].c);
      if (f && c) { c.src = f.eq.text; syncParams(G); P.dirty(); return true; }
    }
    if (L.solids.length === 1 && !L.curves.length) {
      const ob = P.find(L.solids[0]);
      if (ob && ob.type === 'balance' && linearInfo(line)) { ob.eq = line; P.dirty(); return true; }
      if (ob && ob.type === 'chem' && ob.kind === 'reaction') { const c = findChem(line); if (c && c.kind === 'reaction') { ob.p = { ...c.p }; ob._sim = null; P.dirty(); return true; } }
      if (ob && ob.type === 'quantum') { const q = findQuantum(line); if (q && q.kind === ob.kind) { ob.p = { ...q.p }; ob._sim = null; P.dirty(); return true; } }
    }
    return false;
  }

  // text line on the notes board was created / edited / deleted
  // ---- the quiet gate: input in the notes (ink, typed lines, a dropped picture) keeps the playground
  // "loading" until nothing new has come for a while; then everything is answered together ----
  bump(job) {
    if (job) (this.jobs || (this.jobs = new Map())).set(job.key, job.fn);
    clearTimeout(this.gateT);
    this.gateT = setTimeout(() => this.flush(), this.app.settings.quiet ?? 5000);
    this.waiting = true;
    this.loading(true);
  }
  // run now, or when the notes go quiet if input is still coming
  whenQuiet(key, fn) {
    if (this.waiting) (this.jobs || (this.jobs = new Map())).set(key, fn);
    else fn();
  }
  flush() {
    clearTimeout(this.gateT);
    const N = this.app.notes;
    // still holding the pen: wait on
    if (N && N.pointers && N.pointers.size) { this.gateT = setTimeout(() => this.flush(), 400); return; }
    const jobs = [...(this.jobs || new Map()).values()];
    this.jobs = new Map();
    this.waiting = false;
    this.loading(false);
    for (const f of jobs) { try { f(); } catch (e) { console.warn(e); } }
    if (N && N.pending.length) N.processSmart();
  }
  loading(on) {
    const P = this.P;
    if (!P || !P.el) return;
    let el = P.el.querySelector('.thinking');
    if (!el) {
      el = document.createElement('div');
      el.className = 'thinking hidden';
      el.innerHTML = '<span class="dots"><i></i><i></i><i></i></span> Loading…';
      (P.el.querySelector('.board-head') || P.el).appendChild(el);
    }
    el.classList.toggle('hidden', !on);
  }
  onText(o, notes, removed) {
    this.bump({ key: 'text:' + o.id, fn: () => this.showText(o, notes, removed) });
  }
  showText(o, notes, removed) {
    const P = this.P;
    if (!P) return;
    P.checkpoint();
    notes.markPaired();
    this.unlink(o);
    if (removed || !o.text) { this.fracSolid(); P.changed(); this.arrange(); return; }
    const link = { curves: [], solids: [], color: null };
    this._ny = o.y || 0;
    this._step = o.noteOk; // set when the line was checked as a step under an equation
    let made = null;
    let why = null;
    for (const raw of o.text.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const n0 = link.curves.length + link.solids.length + (link.points ? link.points.length : 0) + (link.fracs ? link.fracs.length : 0);
      const r = this.followLine(line, link);
      if (r) made = r;
      // a line meant as a graph that could not be drawn says why, instead of doing nothing
      if (!r && n0 === link.curves.length + link.solids.length + (link.points ? link.points.length : 0) + (link.fracs ? link.fracs.length : 0)) why = mathTrouble(line) || why;
    }
    if (why) notes.toast(why, 6000);
    if (link.curves.length || link.solids.length || (link.points && link.points.length) || (link.fracs && link.fracs.length) || link.stepOf) {
      link.color = link.color || LINK_COLORS[(notes.objects.filter((x) => x.link).length) % LINK_COLORS.length];
      o.link = link;
    } else delete o.link;
    this.fracSolid();
    P.changed();
    if (made) this.arrange(made);
  }

  followLine(line, link) {
    const P = this.P;
    let made = null;
    // a science topic ("pendulum", "DNA", "water cycle") → a labelled moving diagram
    let sd = findDiagram(line);
    // a dated sentence while a history timeline is up adds its year to it
    if (!sd && /[a-z]{3,}.*[a-z]{3,}/i.test(line) && yearsIn(line).length && P.objects.some((x) => x.type === 'sci' && x.topic === 'history')) sd = 'history';
    if (sd) {
      const o = newDiagramPanel(uid, sd, sd === 'history' ? historyMarks(this.app.notes.objects.filter((n) => n.type === 'text' && n.text).map((n) => n.text).concat(line)) : undefined);
      P.objects.push(o);
      link.solids.push(o.id);
      link.color = link.color || '#7cc0ff';
      anim.kick(900);
      return o;
    }
    // 0. quantum physics: a live simulation instead of a plain graph
    const q = findQuantum(line);
    if (q && q.kind) {
      const o = newQuantum(q);
      P.objects.push(o);
      link.solids.push(o.id);
      link.color = link.color || '#c08bff';
      return o;
    }
    if (q && q.update) {
      const o = [...P.objects].reverse().find((x) => x.type === 'quantum');
      if (o && ('n' in q.update || 'l' in q.update) && ['box', 'osc', 'orbital'].includes(o.kind)) { updateQuantum(o, q.update); return o; }
    }
    // chemistry: a reaction, a molecule or an element
    const ch = findChem(line);
    if (ch) {
      const o = newChem(ch);
      P.objects.push(o);
      link.solids.push(o.id);
      link.chem = true;
      link.color = link.color || '#3ddc97';
      return o;
    }
    // a cell ("cell", "plant cell") → a labelled cell diagram
    const ce = findCell(line);
    if (ce) {
      const o = newCellPanel(uid, ce.kind);
      P.objects.push(o);
      link.solids.push(o.id);
      link.color = link.color || '#f6b9a5';
      anim.kick(900);
      return o;
    }
    // fractions, divisions and decimals ("1/4", "2÷8", "=.25") → bars on one shared panel
    const fr = findFractions(line);
    if (fr) {
      let F = [...P.objects].reverse().find((x) => x.type === 'fraction');
      if (!F) { F = newFractionPanel(uid); P.objects.push(F); }
      link.color = link.color || LINK_COLORS[F.rows.length % LINK_COLORS.length];
      link.fracs = link.fracs || [];
      fr.forEach((r, k) => {
        const id = uid();
        F.rows.push({ ...r, id, ny: this._ny || 0, k, color: link.color, _born: performance.now() });
        link.fracs.push({ g: F.id, r: id });
      });
      anim.kick(900);
      return F;
    }
    // an equation with one unknown ("2x + 3 = 7") → a balance scale
    const bare = line.replace(/^[^=:]*:\s*/, (m) => (/[a-z]{3,}/i.test(m) ? '' : m));
    // "4(x − 1) = 12": the brackets are multiplied out for the balance ("4x − 4 = 12")
    const lin = linearInfo(bare) || (/\(/.test(bare) && /=/.test(bare) ? linearInfo(expandBrackets(bare) || '') : null);
    const graphing = P.objects.some((x) => x.type === 'graph' && x.curves.length);
    const trivial = lin && lin.P.sides.every((ts) => ts.length === 1); // "x = 3": a line on a graph, if one is up
    // a step under an equation works the same balance instead of making another:
    // a right step moves it on, a wrong one leaves it showing the true equation
    const chain = this._step !== undefined && [...P.objects].reverse().find((x) => x.type === 'balance');
    if (lin && chain) {
      if (this._step) { link.stepOf = { id: chain.id, eq: chain.eq }; chain.eq = lin.P.text.slice(lin.P.off).trim(); link.color = '#ffd23f'; }
      return chain;
    }
    // "x = 2" / "y = 5" are already answers: a line on the graph (and their meeting point), not a balance
    const given = trivial && /^[xy]$/.test(lin.v);
    if (lin && !given && !(trivial && graphing)) {
      const o = { type: 'balance', id: uid(), eq: lin.P.text.slice(lin.P.off).trim(), x: 0, y: 0, w: 520, h: 340, _born: performance.now() };
      P.objects.push(o);
      link.solids.push(o.id);
      link.color = link.color || '#ffd23f';
      return o;
    }
    // 1. equations → shared graph (a line may hold several: "y=x^2-3 and y=2x")
    const srcs = [];
    for (const part of line.split(/\s+and\s+|[;，；]|,\s+(?=[a-z]\s*(?:\(x\))?\s*=)|和|与|以及/i)) {
      const found = findEquation(part);
      if (found) srcs.push(found.text);
    }
    let sample = false;
    if (!srcs.length && !findSolid(line)) for (const [re, eq] of CONCEPTS) if (re.test(line)) { srcs.push(eq); sample = true; break; }
    for (const src of srcs) {
      const g = this.graph();
      // a topic heading ("Linear functions") shows a sample curve until real equations arrive
      if (!sample && g.curves.some((c) => c.sample)) {
        const gone = new Set(g.curves.filter((c) => c.sample).map((c) => c.id));
        g.curves = g.curves.filter((c) => !c.sample); syncParams(g);
        for (const n of this.app.notes.objects) {
          if (!n.link) continue;
          n.link.curves = n.link.curves.filter((k) => !gone.has(k.c));
          if (!n.link.curves.length && !n.link.solids.length) delete n.link;
        }
      }
      const c = addCurve(g, src);
      if (c) {
        if (sample) c.sample = true;
        link.curves.push({ g: g.id, c: c.id });
        link.color = link.color || c.color;
        made = g;
        // a given x and a given y meet at a point: x = 2 and y = 5 → (2, 5)
        const cst = (s) => { const m = /^\s*([xy])\s*=\s*(-?\d+(?:\.\d+)?)\s*$/.exec(s); return m && { v: m[1], n: +m[2] }; };
        const me = cst(c.src);
        const other = me && [...g.curves].reverse().find((k) => k !== c && cst(k.src) && cst(k.src).v !== me.v);
        if (other) {
          const o = cst(other.src);
          const px = me.v === 'x' ? me.n : o.n, py = me.v === 'y' ? me.n : o.n;
          g.points = g.points || [];
          const id = uid();
          g.points.push({ id, x: px, y: py, label: '', color: c.color, _born: performance.now() });
          link.points = link.points || [];
          link.points.push({ g: g.id, p: id });
          // keep the point in view when it sits far out
          if (Math.abs(px) > 6 || Math.abs(py) > 4.5) {
            const span = Math.max(14, Math.abs(px) * 2 + 4, (Math.abs(py) * 2 + 4) / 0.8);
            g.view = { ...g.view, cx: px / 2, cy: py / 2, ppu: (g.w || 600) / span };
          }
        }
      }
    }
    // 1b. plotted points: "A(2, 3)", "point (-1, 4)", "B (0,-2)"
    const ptRe = /(?:^|[^a-zA-Z])([A-Z]?)\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g;
    for (const m of line.matchAll(ptRe)) {
      const g = this.graph();
      g.points = g.points || [];
      const id = uid();
      const color = LINK_COLORS[g.points.length % LINK_COLORS.length];
      g.points.push({ id, x: +m[2], y: +m[3], label: m[1] || '', color, _born: performance.now() });
      if (!g._born) g._born = performance.now();
      link.points = link.points || [];
      link.points.push({ g: g.id, p: id });
      link.color = link.color || color;
      made = g;
    }
    // 1c. asking for roots / vertex / intersections shows the graph's key points
    if (/\b(solve|solution|roots?|zeros?|intersect\w*|vertex|maximum|minimum|max|min|turning\s+point|intercepts?)\b|交点|零点|顶点|最大值|最小值|解方程/i.test(line)) {
      const g = [...P.objects].reverse().find((o) => o.type === 'graph');
      if (g) { g.keyPoints = true; made = made || g; }
    }
    // 2. solids
    const kind = findSolid(line);
    let solid = null;
    const prev = this.latestSolid();
    const talksAbout = prev && prev.kind === kind && (SECTION_WORD.test(line) || NET_WORD.test(line) || SPLIT_WORD.test(line) || SPIN_WORD.test(line) || INFO_WORD.test(line) || /\b(the|this|that|its)\b|这个|该/i.test(line));
    if (kind && !talksAbout) {
      solid = P.newSolid(kind, 0, 0, 300, defaultDims(kind), '#ffffff');
      P.objects.push(solid);
      link.solids.push(solid.id);
      link.color = link.color || '#3ddc97';
      made = solid;
    }
    // 3. actions on the solid being talked about
    const target = solid || this.latestSolid();
    if (target) {
      const g = P.geom(target);
      let acted = false;
      if (SECTION_WORD.test(line) || (!kind && SECTION_SHAPES.some(([, re]) => re.test(line)) && /section|截/i.test(line))) {
        target.section.on = true;
        target.secPts = [];
        target.unfold.target = 0;
        for (const [k, re] of SECTION_SHAPES) {
          if (re.test(line)) { const pr = findSectionPreset(g.P, k); if (pr) Object.assign(target.section, pr); break; }
        }
        if (/horizontal|水平|平行于底/i.test(line)) Object.assign(target.section, { az: 0, el: Math.PI / 2, d: 0.5 });
        if (/vertical|竖直|垂直于底/i.test(line)) Object.assign(target.section, { az: 0, el: 0, d: 0.5 });
        P.wantPanel = 'none';
        acted = true;
      }
      if (SPLIT_WORD.test(line)) { target.section.on = true; target.split = true; P.wantPanel = 'none'; acted = true; }
      if (NET_WORD.test(line) && target.kind !== 'sphere') {
        target.unfold.target = 1; target.section.on = false; target.split = false; P.anim.add(target.id); acted = true;
      }
      if (/inscribed\s+(sphere|ball)|insphere|内切球/i.test(line) && ['cube', 'cuboid'].includes(target.kind)) { target.inscribed = true; target.section.on = false; target.unfold.target = 0; acted = true; }
      if (SPIN_WORD.test(line)) { target.spin = true; P.anim.add(target.id); acted = true; }
      if (INFO_WORD.test(line) && !acted) { P.wantPanel = 'info'; acted = true; }
      if (acted && !made) made = target;
    }
    return made;
  }

  graph() {
    const P = this.P;
    let g = [...P.objects].reverse().find((o) => o.type === 'graph');
    if (!g) {
      g = { ...newGraph(0, 0, 400, 300), id: uid() };
      P.objects.unshift(g);
    }
    return g;
  }
  // a cake beside the fraction bars, really cut at the amount being talked about (1/4 of its height)
  fracSolid() {
    const P = this.P;
    const F = [...P.objects].reverse().find((x) => x.type === 'fraction');
    let S = P.objects.find((x) => x.type === 'solid' && x.fracCut);
    const f = F && focusOf(F);
    if (!f || !(f.v > 0 && f.v < 1)) { if (S) P.page.objects = P.objects.filter((x) => x !== S); return; }
    if (!S) {
      S = P.newSolid('cylinder', 0, 0, 300, null, '#ffd9a0');
      S.fracCut = true;
      P.objects.push(S);
    }
    S.section = { ...S.section, on: true, az: 0, el: Math.PI / 2, d: f.v };
    S.split = true;
    S.fracLabel = `Cake cut: ${f.n}/${f.d} + ${f.d - f.n}/${f.d}`;
  }
  latestSolid() {
    return [...this.P.objects].reverse().find((o) => o.type === 'solid') || null;
  }

  // remove what an earlier version of this note line produced
  unlink(o) {
    const P = this.P;
    const L = o.link;
    if (!L) return;
    for (const { g, c } of L.curves || []) {
      const G = P.find(g);
      if (G) { G.curves = G.curves.filter((x) => x.id !== c); syncParams(G); }
    }
    for (const { g, p } of L.points || []) {
      const G = P.find(g);
      if (G && G.points) G.points = G.points.filter((x) => x.id !== p);
    }
    for (const { g, r } of L.fracs || []) {
      const F = P.find(g);
      if (F && F.rows) F.rows = F.rows.filter((x) => x.id !== r);
    }
    if (L.stepOf) { const B = P.find(L.stepOf.id); if (B) B.eq = L.stepOf.eq; }
    const ids = new Set(L.solids || []);
    P.page.objects = P.objects.filter((x) => !ids.has(x.id) && !(x.type === 'graph' && !x.curves.length && !(x.points && x.points.length) && [...L.curves, ...(L.points || [])].some((k) => k.g === x.id)) && !(x.type === 'fraction' && !x.rows.length));
    if (P.active && !P.find(P.active)) P.setActive(null);
  }

  // a panel read from a drawing (a cell) joins the playground
  placePanel(o) {
    const P = this.P;
    P.checkpoint();
    P.objects.push(o);
    P.changed();
    this.arrange(o);
  }
  // solid sketched on the notes board
  placeSolid(o) {
    const P = this.P;
    o.size = 300;
    P.objects.push(o);
    P.changed();
    this.arrange(o);
  }
  focus(g) { this.arrange(g); }

  // lay the playground out so everything it holds is visible and roomy
  arrange(focus) {
    const P = this.P;
    if (!P || !P.W) return;
    const graphs = P.objects.filter((o) => o.type === 'graph');
    const solids = P.objects.filter((o) => o.type === 'solid');
    // newest of each panel kind is shown; older ones wait off to the side
    const PANEL_TYPES = ['graph', 'balance', 'fraction', 'quantum', 'chem', 'cell', 'sci'];
    // (two quantum panels may stay up together: lessons compare them — box vs oscillator)
    const panels = PANEL_TYPES.flatMap((t) => P.objects.filter((o) => o.type === t).slice(t === 'quantum' || t === 'chem' ? -2 : -1))
      .sort((a, b) => P.objects.indexOf(a) - P.objects.indexOf(b));
    while (panels.length > 3) panels.splice(panels.findIndex((o) => o.type === 'quantum' || o.type === 'chem'), 1);
    P.view = { s: 1, tx: 0, ty: 0 };
    // below the header, which wraps to more lines on a narrow board
    const head = P.el && P.el.querySelector('.board-head'), cv = P.canvas || (P.el && P.el.querySelector('canvas'));
    const hb = head && cv ? head.getBoundingClientRect().bottom - cv.getBoundingClientRect().top : 0;
    const top = Math.max(52, Math.min(P.H * 0.3, hb + 8)), bottom = 132, pad = 16; // bottom leaves room for the object toolbar above the AI orb
    // picture cards keep a column on the right
    const T = this.app.topics, R = T && T.enabled() && T.cards.size ? (T.reserve || 0) : 0;
    // and clear of the pen's colour bar along the right edge
    const pb = P.el && P.el.querySelector('.pen-bar'), cvr = P.canvas && P.canvas.getBoundingClientRect();
    const pbr = pb && cvr && pb.offsetParent ? pb.getBoundingClientRect() : null;
    const right = pbr && pbr.width ? Math.max(pad, cvr.right - pbr.left + 8) : pad;
    const A = { x: pad, y: top, w: P.W - pad - right - R, h: P.H - top - bottom };
    if (A.w < 50 || A.h < 50) return;
    let gA = null, sA = null;
    if (panels.length && solids.length) {
      // the fraction panel holds many pictures: it gets the bigger share
      const share = panels.some((o) => o.type === 'fraction') ? 0.64 : null;
      if (A.w > A.h * 1.25) { const w = A.w * (share || 0.52); gA = { ...A, w }; sA = { ...A, x: A.x + w + pad, w: A.w - w - pad }; }
      else { const h = A.h * (share || 0.5); gA = { ...A, h }; sA = { ...A, y: A.y + h + pad, h: A.h - h - pad }; }
    } else if (panels.length) gA = A;
    else if (solids.length) sA = A;
    if (gA) {
      // the newest graph / balance / quantum panel share the area (stacked when it is tall,
      // side by side when wide); older ones of a kind wait off to the right
      const k = panels.length;
      const side = gA.w > gA.h * 1.6 && k > 1;
      const cells = panels.map((_, i) => (side
        ? { x: gA.x + (gA.w / k) * i, y: gA.y, w: gA.w / k - (i < k - 1 ? pad : 0), h: gA.h }
        : { x: gA.x, y: gA.y + (gA.h / k) * i, w: gA.w, h: gA.h / k - (i < k - 1 ? pad : 0) }));
      panels.forEach((o, i) => {
        const c = cells[i];
        let w, h;
        if (o.type === 'graph') { w = Math.min(c.w, 680, c.h * 1.35); h = Math.min(c.h, w * 0.8); }
        else if (o.type === 'quantum') { w = Math.min(c.w, 640); h = Math.min(c.h, Math.max(300, w * 0.72)); }
        else if (o.type === 'chem') { w = Math.min(c.w, 680); h = Math.min(c.h, Math.max(320, w * 0.68)); }
        else if (o.type === 'fraction') { w = Math.min(c.w, 660); h = c.h; }
        else if (o.type === 'sci') { w = Math.min(c.w, 760); h = Math.min(c.h, Math.max(320, w * 0.62)); }
        else if (o.type === 'cell') { w = Math.min(c.w, 780); h = Math.min(c.h, Math.max(340, w * 0.66)); }
        else { w = Math.min(c.w, 600); h = Math.min(c.h, Math.max(260, w * 0.66)); }
        Object.assign(o, { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h });
      });
      let off = 0;
      for (const o of P.objects) if (PANEL_TYPES.includes(o.type) && !panels.includes(o)) { Object.assign(o, { x: gA.x + gA.w + 60 + off, y: gA.y }); off += (o.w || 400) + 40; }
    }
    if (sA) {
      // the solid being talked about is shown big; earlier ones sit small on a shelf below it
      const main = focus && focus.type === 'solid' && solids.includes(focus) ? focus : solids[solids.length - 1];
      const shelf = solids.filter((o) => o !== main).slice(-4);
      const strip = shelf.length ? Math.min(80, sA.h * 0.22) : 0;
      const mh = sA.h - strip;
      // with a section on, the true shape slides out to the LEFT of the solid (as in the video), so keep room there
      const room = main.section.on ? 0.45 : 0.86;
      main.size = Math.max(60, Math.min(sA.w * room, mh * 0.86, 380));
      main.x = main.section.on ? sA.x + sA.w * 0.64 : sA.x + sA.w / 2;
      main.y = sA.y + mh / 2;
      const tw = sA.w / Math.max(4, shelf.length);
      shelf.forEach((o, i) => {
        o.size = Math.min(strip * 0.8, tw * 0.5);
        o.x = sA.x + tw * (i + 0.5) - (o.section.on ? tw * 0.15 : 0);
        o.y = sA.y + mh + strip / 2;
      });
      solids.filter((o) => o !== main && !shelf.includes(o)).forEach((o, i) => { o.x = P.W + 400 + i * 400; o.y = sA.y + sA.h / 2; });
    }
    P.dirty();
    if (focus && P.find(focus.id)) P.setActive(focus.id, true);
    else if (P.active) P.setActive(P.active, true);
    P.syncUI();
  }
}

export { SOLID_KINDS };
