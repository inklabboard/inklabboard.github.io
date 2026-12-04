// Follower: reads what is written / typed on the Notes board and keeps the
// Playground (left side) in step with it: equations become graphs, solid names
// become 3D models, and words like "hexagon cross-section", "net" or "split"
// drive the latest solid. Every product stays fully interactive.

import { getEq, addCurve, syncParams, newGraph } from './graph.js';
import { SOLID_KINDS, defaultDims, findSectionPreset } from './solid.js';
import { uid } from './util.js';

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
export const TOPIC_SKIP = [...SOLID_WORDS.map((x) => x[1]), ...CONCEPTS.map((x) => x[0]), SECTION_WORD, NET_WORD, SPLIT_WORD, SPIN_WORD, INFO_WORD];

const LINK_COLORS = ['#3ddc97', '#4aa3ff', '#ffd23f', '#ff9f43', '#c08bff', '#ff7ac6'];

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
      const mathy = (w) => /^(sin|cos|tan|sqrt|cbrt|abs|log|ln|exp|pi|arcsin|arccos|arctan|[xy]+)$/i.test(w) || /^[a-z]x$/.test(w);
      if (cand.split(/[\s+\-*/^()=<>≤≥]+/).some((w) => /^[a-z]{2,}$/i.test(w) && !mathy(w))) continue;
      if (/[a-z]{4,}/i.test(cand.replace(/sin|cos|tan|sqrt|cbrt|abs|log|ln|exp|pi|arcsin|arccos|arctan/gi, ''))) continue;
      if (!/[xy]/.test(cand.replace(/exp/g, ''))) continue;
      best = { text: cand, eq };
    }
  }
  return best;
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

  // text line on the notes board was created / edited / deleted
  onText(o, notes, removed) {
    const P = this.P;
    if (!P) return;
    P.checkpoint();
    notes.markPaired();
    this.unlink(o);
    if (removed || !o.text) { P.changed(); this.arrange(); return; }
    const link = { curves: [], solids: [], color: null };
    let made = null;
    for (const raw of o.text.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const r = this.followLine(line, link);
      if (r) made = r;
    }
    if (link.curves.length || link.solids.length || (link.points && link.points.length)) {
      link.color = link.color || LINK_COLORS[(notes.objects.filter((x) => x.link).length) % LINK_COLORS.length];
      o.link = link;
    } else delete o.link;
    P.changed();
    if (made) this.arrange(made);
  }

  followLine(line, link) {
    const P = this.P;
    let made = null;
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
    const ids = new Set(L.solids || []);
    P.page.objects = P.objects.filter((x) => !ids.has(x.id) && !(x.type === 'graph' && !x.curves.length && !(x.points && x.points.length) && [...L.curves, ...(L.points || [])].some((k) => k.g === x.id)));
    if (P.active && !P.find(P.active)) P.setActive(null);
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
    P.view = { s: 1, tx: 0, ty: 0 };
    const top = 52, bottom = 132, pad = 16; // bottom leaves room for the object toolbar above the AI orb
    const A = { x: pad, y: top, w: P.W - pad * 2, h: P.H - top - bottom };
    if (A.w < 50 || A.h < 50) return;
    let gA = null, sA = null;
    if (graphs.length && solids.length) {
      if (A.w > A.h * 1.25) { const w = A.w * 0.52; gA = { ...A, w }; sA = { ...A, x: A.x + w + pad, w: A.w - w - pad }; }
      else { const h = A.h * 0.5; gA = { ...A, h }; sA = { ...A, y: A.y + h + pad, h: A.h - h - pad }; }
    } else if (graphs.length) gA = A;
    else if (solids.length) sA = A;
    if (gA) {
      // newest graph gets the area; older ones (rare) are stacked behind it.
      // The video shows a moderate, roughly square graph, not one filling the board.
      const g = graphs[graphs.length - 1];
      const gw = Math.min(gA.w, 680, gA.h * 1.35), gh = Math.min(gA.h, gw * 0.8);
      Object.assign(g, { x: gA.x + (gA.w - gw) / 2, y: gA.y + (gA.h - gh) / 2, w: gw, h: gh });
      graphs.slice(0, -1).forEach((o, i) => Object.assign(o, { x: gA.x + gA.w + 60 + i * (o.w + 40), y: gA.y }));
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
