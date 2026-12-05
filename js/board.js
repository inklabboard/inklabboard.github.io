// One interactive whiteboard: infinite canvas with pages, ink tools, selection,
// undo/redo, and the Smart Pen that turns handwriting into graphs and sketches
// into 3D solids.

import { bbox, box, unionBox, boxGap, median, uid, pointInPoly, quat, clamp, escapeHtml, rdp, dist, pathLength } from './util.js';
import { recognizeLine, splitLines } from './recognizer.js';
import { snapShape, recognizeSolid } from './shapes.js';
import { recognizeDoodle, DOODLE_NAMES } from './doodles.js';
import { recognizeCircuit } from './circuit.js';
import { recognizeCell, drawCell, newCellPanel } from './cell.js';
import { drawDiagram } from './science.js';
import { recognizeNumberLine } from './numberline.js';
import { recognizeSketch, sketchInfo, NATIVE } from './sketch.js';
import { readWords, LEX } from './handwriting.js';
import * as htr from './htr.js';
import { MathKeys } from './mathkeys.js';
import { drawQuantum, quantumPress, quantumDrag, quantumRelease } from './quantum.js';
import { drawChem, chemPress, chemDrag, chemRelease, chemNote, prettyChemLine, chemCoefAt } from './chem.js';
import { parseLine, numbersIn, hitTerm, dropSlots, applyMove, checkStep, drawBalance } from './algebra.js';
import { newGraph, addCurve, drawGraph, getEq, syncParams, ppuOf, CURVE_COLORS } from './graph.js';
import { SOLID_KINDS, defaultDims, DIM_LABELS, buildSolid, buildNet, drawSolid, drawTrueShape, sectionState, measure, counts, findSectionPreset, drawInscribedSphere } from './solid.js';
import { anim, easeOut } from './util.js';
import { toolkit } from './tools.js';
import { drawFractions } from './fraction.js';

// ---- the tools a person uses and pins, kept on this device ----
// plain sums in the notes: "7 + 5 = 12" → ✓, "7 + 5 = 13" → ✗ 7 + 5 = 12 (digits and + − × ÷ ( ) only)
function sumNote(text) {
  const m = String(text).match(/^(.+?)=\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const x = m[1].replace(/[×*]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').trim();
  if (!/^[\d\s+\-*/().]+$/.test(x) || !/\d\s*[+\-*/]\s*[\d(]/.test(x)) return null;
  let v;
  try { v = Function('"use strict";return (' + x + ')')(); } catch { return null; }
  if (!Number.isFinite(v)) return null;
  v = Math.round(v * 1e6) / 1e6;
  const sum = m[1].trim().replace(/\s+/g, ' ');
  return +m[2] === v ? { note: '✓ right', ok: true } : { note: `✗ ${sum} = ${v}`, ok: false };
}
const TOOL_MEM = 'inklab.toolmem';
const toolKey = (catId, t) => catId + '|' + t.label;
function toolMem() {
  try { const m = JSON.parse(localStorage.getItem(TOOL_MEM)); if (m && m.uses && m.pins) return m; } catch { /* fresh start */ }
  return { uses: {}, pins: [] };
}
function saveToolMem(m) { try { localStorage.setItem(TOOL_MEM, JSON.stringify(m)); } catch { /* private mode */ } }
// pinned first, then the most used (recent uses count more)
function myTools(kit) {
  const m = toolMem(), now = Date.now(), all = new Map();
  for (const c of kit) for (const t of c.items) all.set(toolKey(c.id, t), { ...t, cat: c });
  const pins = m.pins.map((k) => all.get(k)).filter(Boolean);
  const score = ([n, last]) => n * (1 + 2 * Math.exp(-(now - last) / 6048e5));
  const used = Object.entries(m.uses).filter(([k]) => all.has(k) && !m.pins.includes(k))
    .sort((a, b) => score(b[1]) - score(a[1])).slice(0, Math.max(0, 12 - pins.length)).map(([k]) => all.get(k));
  return [...pins, ...used];
}
import { fmtNum } from './mathparse.js';

export const COLORS = ['#ffffff', '#ff5a5f', '#ffd23f', '#3ddc97', '#4aa3ff', '#c08bff', '#ff9f43', '#111111'];
export const WIDTHS = [2, 3, 6];
export const BGS = {
  slate: { fill: '#2a3238', ink: '#ffffff', grid: 'rgba(255,255,255,0.06)' },
  green: { fill: '#20412f', ink: '#ffffff', grid: 'rgba(255,255,255,0.07)' },
  black: { fill: '#0e1114', ink: '#ffffff', grid: 'rgba(255,255,255,0.06)' },
  white: { fill: '#f7f7f2', ink: '#1b1f23', grid: 'rgba(0,0,0,0.07)' },
};
const DEFAULT_Q = quat.normalize(quat.mul(quat.axis([1, 0, 0], 0.34), quat.axis([0, 1, 0], -0.62)));

export const ser = (v) => JSON.stringify(v, (k, x) => (k[0] === '_' ? undefined : x));
export function newDoc() {
  return { pages: [newPage()], page: 0 };
}
function newPage() { return { id: uid(), objects: [], bg: 'slate', pattern: 'none' }; }

const ICON = {
  select: '<svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.5L10 19z"/></svg>',
  smart: '<svg viewBox="0 0 24 24"><path d="M4 20l3-1 10-10-2-2L5 17z"/><path d="M17 3l.7 1.8L19.5 5.5l-1.8.7L17 8l-.7-1.8L14.5 5.5l1.8-.7zM21 10l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z" class="f"/></svg>',
  pen: '<svg viewBox="0 0 24 24"><path d="M4 20l3-1 11-11-2-2L5 17z"/><path d="M14 6l2 2"/></svg>',
  hl: '<svg viewBox="0 0 24 24"><path d="M9 14l-4 4h5l2-2"/><path d="M9 14l7-9 4 3-7 9z"/></svg>',
  eraser: '<svg viewBox="0 0 24 24"><path d="M8 20h12"/><path d="M4 15l9-10 6 6-8 9H8z"/></svg>',
  text: '<svg viewBox="0 0 24 24"><path d="M5 6V4h14v2M12 4v16M9 20h6"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><path d="M8 12V6a1.5 1.5 0 013 0v5V4.5a1.5 1.5 0 013 0V11V6a1.5 1.5 0 013 0v8c0 4-2.5 6-6 6s-5-2-7-5l-1.5-2.5a1.4 1.4 0 012.3-1.6z"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 010 12"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 000 12"/></svg>',
  clear: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
};

// Some inputs (a scaled-down window, coarse mice) report the pen in steps a few pixels apart,
// moving along x, then y: the ink comes out as staircases, which reads as corners and barbs.
// Stair-stepped strokes are smoothed; clean ink is left exactly as drawn.
export function destair(pts) {
  const P = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
  if (P.length < 5) return P.length >= 2 ? P : pts;
  let axis = 0;
  for (let i = 1; i < P.length; i++) if (P[i][0] === P[i - 1][0] || P[i][1] === P[i - 1][1]) axis++;
  if (axis < (P.length - 1) * 0.6) return P;
  let Q = P;
  for (let pass = 0; pass < 2; pass++) {
    Q = Q.map((p, i) => {
      if (i === 0 || i === Q.length - 1) return p;
      const a = Q[Math.max(0, i - 2)], b = Q[i - 1], c = Q[i + 1], d = Q[Math.min(Q.length - 1, i + 2)];
      return [(a[0] + 2 * b[0] + 3 * p[0] + 2 * c[0] + d[0]) / 9, (a[1] + 2 * b[1] + 3 * p[1] + 2 * c[1] + d[1]) / 9];
    });
  }
  return Q;
}
export class Board {
  constructor(root, app, name, opts = {}) {
    this.app = app;
    this.name = name;
    this.role = opts.role || 'normal'; // 'normal' | 'notes' | 'playground'
    this.doc = newDoc();
    this.view = { s: 1, tx: 0, ty: 0 };
    this.tool = 'smart';
    this.color = COLORS[0];
    this.width = WIDTHS[0];
    this.undo = new Map();
    this.redo = new Map();
    this.sel = new Set();
    this.active = null; // object with open toolbar
    this.pointers = new Map();
    this.pending = []; // smart-pen strokes awaiting recognition {id, t}
    this.geomCache = new Map();
    this.anim = new Set();
    this.hover = null;
    this.build(root);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.el);
  }

  // ---------- DOM ----------
  build(root) {
    const el = document.createElement('div');
    el.className = 'board';
    el.innerHTML = `
      <div class="board-head"><span class="chip name">${escapeHtml(this.name)}</span><span class="chip mode"></span></div>
      <canvas></canvas>
      <div class="overlay"></div>
      <div class="pen-bar"></div>
      <div class="bottom-bar">
        <div class="tools"></div>
        <div class="sep"></div>
        <button class="tb" data-act="undo" title="Undo (Ctrl+Z)">${ICON.undo}</button>
        <button class="tb" data-act="redo" title="Redo (Ctrl+Y)">${ICON.redo}</button>
        <button class="tb" data-act="clear" title="Clear page">${ICON.clear}</button>
        <div class="sep"></div>
        <div class="pages">
          <button class="tb sm" data-act="prev" title="Previous page">‹</button>
          <span class="pageno">1/1</span>
          <button class="tb sm" data-act="next" title="Next page">›</button>
          <button class="tb sm" data-act="addpage" title="New page">＋</button>
        </div>
      </div>
      <button class="orb" title="AI menu"><b>AI</b>${['✎', '▦', '◇', '◯', '⌗', '✂'].map((c, i) => `<i style="--a:${i * 60}deg">${c}</i>`).join('')}</button>
      <div class="radial hidden"></div>
      <div class="toast hidden"></div>`;
    root.appendChild(el);
    this.el = el;
    el.dataset.role = this.role;
    if (this.role === 'notes') {
      const seg = document.createElement('span');
      seg.className = 'seg mini notemode';
      seg.innerHTML = '<button data-nm="smart" title="Draw / handwrite with mouse or pen (D)">✏ Draw</button><button data-nm="text" title="Type anywhere: click a spot or just start typing (Enter = new line)">⌨ Type</button>';
      seg.addEventListener('click', (e) => { const b = e.target.closest('[data-nm]'); if (b) { this.setTool(b.dataset.nm); if (b.dataset.nm === 'text') { this.toast('Type away — Enter for a new line, click anywhere to write somewhere else'); this.typeAnywhere(''); } } });
      el.querySelector('.board-head').appendChild(seg);
      // math keyboard
      const kb = document.createElement('button');
      kb.className = 'mk-toggle';
      kb.title = 'Math keyboard: numbers, operators, Greek letters, chemistry and quantum symbols';
      kb.textContent = '∑ Keys';
      el.querySelector('.board-head').appendChild(kb);
      this._mkBtn = kb;
      kb.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the line being typed focused
      kb.addEventListener('click', () => { if (!this.mathKeys) { this.mathKeys = new MathKeys(this); this.mathKeys.btn = kb; } this.mathKeys.toggle(); });
    }
    this.canvas = el.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.overlay = el.querySelector('.overlay');
    // tools
    const tools = [['select', 'Select / lasso (V)'], ['smart', 'Smart pen — handwriting → graph, sketch → 3D (S)'], ['pen', 'Pen (P)'], ['hl', 'Highlighter (H)'], ['eraser', 'Eraser (E)'], ['text', 'Text (T)'], ['hand', 'Pan (space)']];
    const tw = el.querySelector('.tools');
    for (const [t, tip] of tools) {
      const b = document.createElement('button');
      b.className = 'tb';
      b.dataset.tool = t;
      b.title = tip;
      b.innerHTML = ICON[t];
      b.onclick = () => this.setTool(t);
      tw.appendChild(b);
    }
    el.querySelector('.bottom-bar').addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]');
      if (!a) return;
      const act = a.dataset.act;
      if (act === 'undo') this.doUndo();
      if (act === 'redo') this.doRedo();
      if (act === 'clear') this.clearPage();
      if (act === 'prev') this.gotoPage(this.doc.page - 1);
      if (act === 'next') this.gotoPage(this.doc.page + 1);
      if (act === 'addpage') this.addPage();
    });
    // pen bar
    const pb = el.querySelector('.pen-bar');
    COLORS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.style.setProperty('--c', c);
      b.dataset.color = c;
      b.title = c;
      b.onclick = () => { this.color = c; if (['eraser', 'select', 'hand'].includes(this.tool)) this.setTool('smart'); this.syncUI(); this.recolorSelection(c); };
      pb.appendChild(b);
    });
    const sep = document.createElement('div'); sep.className = 'sep h'; pb.appendChild(sep);
    WIDTHS.forEach((w) => {
      const b = document.createElement('button');
      b.className = 'width';
      b.dataset.width = w;
      b.title = `Pen size ${WIDTHS.indexOf(w) + 1} of ${WIDTHS.length}`;
      b.innerHTML = `<i style="width:${w * 2 + 2}px;height:${w * 2 + 2}px"></i>`;
      b.onclick = () => { this.width = w; this.syncUI(); };
      pb.appendChild(b);
    });
    // orb + radial
    this.orb = el.querySelector('.orb');
    this.radial = el.querySelector('.radial');
    this.setupOrb();
    // canvas events
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    c.addEventListener('pointermove', (e) => this.onMove(e));
    c.addEventListener('pointerup', (e) => this.onUp(e));
    c.addEventListener('pointercancel', (e) => this.onUp(e, true));
    c.addEventListener('pointerleave', () => { this.hover = null; this.eraserAt = null; this.dirty(); });
    c.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    c.addEventListener('dblclick', (e) => this.onDbl(e));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    this.el.addEventListener('pointerdown', () => this.app.focusBoard(this), true);
    this.syncUI();
  }

  get page() { return this.doc.pages[this.doc.page]; }
  // where graphs/solids made from this board's ink go (notes -> playground)
  get host() { return this.role === 'notes' && this.app.playground ? this.app.playground : this; }
  get objects() { return this.page.objects; }
  get bg() { return BGS[this.page.bg] || BGS.slate; }

  resize() {
    const r = this.el.getBoundingClientRect();
    this.W = r.width; this.H = r.height;
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
    this.canvas.style.width = r.width + 'px';
    this.canvas.style.height = r.height + 'px';
    this.dirty();
    if (this.role === 'playground' && this.app.follow && r.width > 0) {
      clearTimeout(this._arrT);
      this._arrT = setTimeout(() => this.app.follow.arrange(), 120);
    }
  }

  setTool(t) {
    this.tool = t;
    if (t !== 'select') this.sel.clear();
    this.syncUI();
    this.dirty();
  }
  syncUI() {
    this.el.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === this.tool));
    this.el.querySelectorAll('[data-nm]').forEach((b) => b.classList.toggle('on', b.dataset.nm === (this.tool === 'text' ? 'text' : 'smart')));
    this.el.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('on', b.dataset.color === this.color));
    this.el.querySelectorAll('[data-width]').forEach((b) => b.classList.toggle('on', +b.dataset.width === this.width));
    this.el.querySelector('.pageno').textContent = `${this.doc.page + 1}/${this.doc.pages.length}`;
    const names = { select: 'Select', smart: 'Smart pen 智能笔', pen: 'Pen', hl: 'Highlighter', eraser: 'Eraser', text: 'Text', hand: 'Pan' };
    this.el.querySelector('.mode').textContent = names[this.tool];
    this.canvas.style.cursor = { hand: 'grab', text: 'text', select: 'default', eraser: 'none' }[this.tool] || 'crosshair';
  }
  toast(msg, ms = 2200) {
    const t = this.el.querySelector('.toast');
    t.innerHTML = msg;
    t.classList.toggle('long', t.textContent.length > 70);
    t.classList.remove('hidden');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.add('hidden'), ms);
  }

  // ---------- coordinates ----------
  toWorld(X, Y) { return [(X - this.view.tx) / this.view.s, (Y - this.view.ty) / this.view.s]; }
  toScreen(x, y) { return [x * this.view.s + this.view.tx, y * this.view.s + this.view.ty]; }
  evPos(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  // ---------- history ----------
  stacks() {
    const id = this.page.id;
    if (!this.undo.has(id)) { this.undo.set(id, []); this.redo.set(id, []); }
    return [this.undo.get(id), this.redo.get(id)];
  }
  checkpoint() {
    const [u, r] = this.stacks();
    u.push({ j: ser(this.objects), pair: false });
    if (u.length > 80) u.shift();
    r.length = 0;
  }
  changed() { this.dirty(); this.app.changed(this); }
  // a notes step that also changed the playground: undo/redo both together
  markPaired() { const [u] = this.stacks(); if (u.length) u[u.length - 1].pair = true; }
  doUndo() {
    const [u, r] = this.stacks();
    if (!u.length) return;
    const e = u.pop();
    r.push({ j: ser(this.objects), pair: e.pair });
    this.page.objects = JSON.parse(e.j);
    this.afterRestore();
    if (e.pair && this.host !== this) { this.host.doUndo(); this.app.follow.arrange(); }
  }
  doRedo() {
    const [u, r] = this.stacks();
    if (!r.length) return;
    const e = r.pop();
    u.push({ j: ser(this.objects), pair: e.pair });
    this.page.objects = JSON.parse(e.j);
    this.afterRestore();
    if (e.pair && this.host !== this) { this.host.doRedo(); this.app.follow.arrange(); }
  }
  afterRestore() {
    this.sel.clear();
    if (this.active && !this.find(this.active)) this.setActive(null);
    else if (this.active) this.setActive(this.active, true);
    this.pending = [];
    this.changed();
  }
  find(id) { return this.objects.find((o) => o.id === id); }

  // ---------- pages ----------
  gotoPage(i) {
    if (i < 0 || i >= this.doc.pages.length) return;
    this.doc.page = i;
    this.sel.clear();
    this.setActive(null);
    this.pending = [];
    this.syncUI();
    this.changed();
    if (this.role === 'notes') this.app.syncPlaygroundPage();
  }
  addPage() {
    const p = newPage();
    p.bg = this.page.bg; p.pattern = this.page.pattern;
    this.doc.pages.splice(this.doc.page + 1, 0, p);
    this.gotoPage(this.doc.page + 1);
  }
  clearPage() {
    if (!this.objects.length) return;
    this.checkpoint();
    // clearing the notes clears what they drew on the left too (one Undo brings both back)
    const P = this.role === 'notes' && this.host !== this ? this.host : null;
    if (P && P.objects.length) { P.checkpoint(); this.markPaired(); P.page.objects = []; P.setActive(null); P.changed(); }
    this.page.objects = [];
    this.setActive(null);
    this.sel.clear();
    this.changed();
    this.toast('Page cleared — Undo to restore');
  }

  // ---------- rendering ----------
  dirty() {
    if (this._raf) return;
    this._raf = requestAnimationFrame((t) => { this._raf = 0; this.render(t); });
  }
  render(t) {
    const now = t || performance.now();
    const dt = this._lastT ? Math.min(0.25, (now - this._lastT) / 1000) : 0.016;
    this._lastT = now;
    this.step(dt);
    const { ctx, dpr, view } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = this.bg;
    if (this.page.bg === 'slate') {
      const gr = ctx.createLinearGradient(0, 0, this.W * 0.55, this.H);
      if (this.role === 'notes') { gr.addColorStop(0, '#3b444c'); gr.addColorStop(1, '#262c32'); }
      else { gr.addColorStop(0, '#66737e'); gr.addColorStop(0.5, '#4b5660'); gr.addColorStop(1, '#383f47'); }
      ctx.fillStyle = gr;
    } else ctx.fillStyle = bg.fill;
    ctx.fillRect(0, 0, this.W, this.H);
    this.drawPattern();
    if (this.role === 'notes' || this.role === 'normal' && this.app.layout === 'sync' && this === this.app.boards[1]) {
      // thin white corner brackets around the writing area (right panel in the video)
      const m = 18, L = 12;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const [x, y, sx, sy] of [[m, 44, 1, 1], [this.W - m, 44, -1, 1], [m, this.H - 64, 1, -1], [this.W - m, this.H - 64, -1, -1]]) {
        ctx.moveTo(x, y + sy * L); ctx.lineTo(x, y); ctx.lineTo(x + sx * L, y);
      }
      ctx.stroke();
    }
    const L = this.role === 'playground' && this.app.living;
    if (L) L.step(now);
    const drag = this.dragSel;
    for (const o of this.objects) {
      const moving = drag && this.sel.has(o.id);
      ctx.save();
      if (moving) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const [ax, ay] = this.toScreen(drag.ox, drag.oy);
        ctx.translate(ax + drag.dx * view.s, ay + drag.dy * view.s);
        ctx.scale(drag.k, drag.k);
        ctx.translate(-ax, -ay);
      }
      this.drawObject(o);
      ctx.restore();
    }
    // living drawings from the notes (playground only)
    if (L) { ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); L.draw(ctx); ctx.restore(); }
    // picture cards for people, places, events… named in the notes
    const T = this.role === 'playground' && this.app.topics;
    if (T) { ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); T.draw(ctx); ctx.restore(); }
    // live stroke
    if (this.live) { ctx.save(); this.drawStroke(this.live); ctx.restore(); }
    if (this.inter && this.inter.kind === 'mathgrab') { ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); this.drawMathDrag(); ctx.restore(); }
    // lasso
    if (this.lasso && this.lasso.length > 1) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath();
      this.lasso.forEach((p, i) => { const [X, Y] = this.toScreen(...p); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // selection box
    if (this.sel.size) {
      const b = this.selBox();
      if (b) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        let [x0, y0] = this.toScreen(b.minX, b.minY), [x1, y1] = this.toScreen(b.maxX, b.maxY);
        if (drag) {
          const [ax, ay] = this.toScreen(drag.ox, drag.oy);
          const f = (X, Y) => [ax + drag.dx * view.s + (X - ax) * drag.k, ay + drag.dy * view.s + (Y - ay) * drag.k];
          [x0, y0] = f(x0, y0); [x1, y1] = f(x1, y1);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(x0 - 6) + 0.5, Math.round(y0 - 6) + 0.5, Math.round(x1 - x0 + 12), Math.round(y1 - y0 + 12));
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 4;
        for (const [hx, hy] of [[x0 - 6, y0 - 6], [x1 + 6, y0 - 6], [x0 - 6, y1 + 6], [x1 + 6, y1 + 6]]) { ctx.beginPath(); ctx.arc(hx, hy, 5, 0, 7); ctx.fill(); }
        ctx.shadowBlur = 0;
        this.selScreen = { x0: x0 - 6, y0: y0 - 6, x1: x1 + 6, y1: y1 + 6 };
      }
    } else this.selScreen = null;
    // eraser cursor
    if (this.tool === 'eraser' && this.eraserAt) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath();
      ctx.arc(this.eraserAt[0], this.eraserAt[1], this.eraserR(), 0, 7);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    this.positionOverlays();
    this.syncGraphSliders();
    if (this.anim.size || anim.active() || this.objects.some((o) => o.type === 'quantum' || o.type === 'chem' || o.type === 'cell' || o.type === 'sci') || (L && L.active()) || (T && T.active())) this.dirty();
  }
  drawPattern() {
    const p = this.page.pattern;
    if (!p || p === 'none') return;
    const { ctx } = this;
    const step = 40 * this.view.s;
    if (step < 8) return;
    ctx.strokeStyle = this.bg.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const ox = ((this.view.tx % step) + step) % step, oy = ((this.view.ty % step) + step) % step;
    if (p === 'grid') for (let x = ox; x < this.W; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, this.H); }
    for (let y = oy; y < this.H; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(this.W, Math.round(y) + 0.5); }
    ctx.stroke();
  }
  inkColor(c) {
    const white = this.page.bg === 'white';
    if (white && c.toLowerCase() === '#ffffff') return '#1b1f23';
    if (!white && c.toLowerCase() === '#111111') return '#cfd6dc';
    return c;
  }
  drawObject(o) {
    switch (o.type) {
      case 'stroke': return this.drawStroke(o);
      case 'graph': return this.drawGraphObj(o);
      case 'solid': return this.drawSolidObj(o);
      case 'text': return this.drawText(o);
      case 'tag': return this.drawTag(o);
      case 'sci': { const [x, y, w, h] = this.screenRect(o); if (x < this.W && y < this.H && x + w > 0 && y + h > 0) drawDiagram(this.ctx, o, x, y, w, h, performance.now()); return; }
      case 'cell': { const [x, y, w, h] = this.screenRect(o); if (x < this.W && y < this.H && x + w > 0 && y + h > 0) drawCell(this.ctx, o, x, y, w, h, performance.now()); return; }
      case 'fraction': { const [x, y, w, h] = this.screenRect(o); if (x < this.W && y < this.H && x + w > 0 && y + h > 0) drawFractions(this.ctx, o, x, y, w, h, performance.now()); return; }
      case 'balance': { const [x, y, w, h] = this.screenRect(o); if (x < this.W && y < this.H && x + w > 0 && y + h > 0) drawBalance(this.ctx, o, x, y, w, h, performance.now()); return; }
      case 'quantum': { const [x, y, w, h] = this.screenRect(o); if (x < this.W && y < this.H && x + w > 0 && y + h > 0) drawQuantum(this.ctx, o, x, y, w, h, performance.now()); return; }
      case 'chem': { const [x, y, w, h] = this.screenRect(o); if (x < this.W && y < this.H && x + w > 0 && y + h > 0) drawChem(this.ctx, o, x, y, w, h, performance.now()); return; }
    }
  }
  drawStroke(o) {
    const { ctx, dpr, view } = this;
    const pts = o.pts;
    if (!pts.length) return;
    ctx.setTransform(ctx.getTransform().multiply(new DOMMatrix([view.s, 0, 0, view.s, view.tx, view.ty])));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = this.inkColor(o.color);
    ctx.lineWidth = o.width;
    if (o.hl) { ctx.globalAlpha = 0.35; ctx.lineWidth = o.width * 4; ctx.lineCap = 'butt'; }
    ctx.beginPath();
    if (pts.length === 1) {
      ctx.arc(pts[0][0], pts[0][1], o.width / 2, 0, 7);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
    } else {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
        ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
      }
      ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    void dpr;
  }
  screenRect(o) {
    const [x, y] = this.toScreen(o.x, o.y);
    return [x, y, o.w * this.view.s, o.h * this.view.s];
  }
  drawGraphObj(o) {
    const [x, y, w, h] = this.screenRect(o);
    if (x > this.W || y > this.H || x + w < 0 || y + h < 0) return;
    const hov = this.hover && this.hover.id === o.id ? this.hover : null;
    drawGraph(this.ctx, o, x, y, w, h, this.view.s, hov);
    if (this.active === o.id) {
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 4;
      for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { ctx.beginPath(); ctx.arc(hx, hy, 5, 0, 7); ctx.fill(); }
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.arc(x + w / 2 - 12 + i * 6, y + h + 9 + j * 5, 1.3, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }
  geom(o) {
    const key = o.kind + JSON.stringify(o.dims);
    let g = this.geomCache.get(o.id);
    if (!g || g.key !== key) {
      const P = buildSolid(o.kind, o.dims);
      const norm = Math.max(...P.V.map((v) => Math.hypot(...v)));
      g = { key, P, norm, net: buildNet(P) };
      this.geomCache.set(o.id, g);
    }
    return g;
  }
  drawSolidObj(o) {
    const g = this.geom(o);
    const [cx, cy] = this.toScreen(o.x, o.y);
    const born = o._born ? easeOut((performance.now() - o._born) / 700) : 1;
    const S = (o.size * this.view.s) / (2 * g.norm) * 0.82 * (0.88 + 0.12 * born);
    const ctx = this.ctx;
    const ink = this.inkColor(o.color || '#ffffff');
    ctx.save();
    ctx.globalAlpha = born;
    const res = drawSolid(ctx, { ...o, color: ink }, g, cx, cy, S);
    ctx.restore();
    o._sec = res.sec;
    o._proj = res.proj || null;
    const unfolded = o.unfold && o.unfold.t > 0.001;
    if (o.inscribed && res.proj && !unfolded && !o.split) drawInscribedSphere(ctx, g.P, res.proj, S);
    // selected polyhedron: white vertex dots, like the video
    if (this.active === o.id && res.proj && !unfolded && !g.P.smooth && g.P.V.length <= 24) {
      ctx.save();
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 3;
      for (const v of g.P.V) { const p = res.proj(v); ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, 7); ctx.fill(); }
      ctx.restore();
    }
    // points tapped on the edges (pink, like the video)
    if (o.secPts && o.secPts.length && res.proj && !unfolded && !o.split && (this.ptsFor === o.id || o.section.on)) {
      ctx.save();
      for (const v of o.secPts) {
        const p = res.proj(v);
        ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, 7);
        ctx.fillStyle = '#ff4f8b'; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      ctx.restore();
    }
    if (o.section && o.section.on) { if (!o._secOnAt) { o._secOnAt = performance.now(); anim.kick(900); } }
    else o._secOnAt = 0;
    // section handle + true shape
    // the fraction cake: say what the cut makes instead of the section's shape and area
    if (o.fracCut && o.fracLabel) {
      ctx.save();
      ctx.font = `600 ${Math.max(12, 14 * this.view.s)}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(o.fracLabel, cx, cy + o.size * this.view.s * 0.55);
      ctx.restore();
      o._handle = null;
    } else if (res.sec && res.sec.poly && !(o.unfold && o.unfold.t > 0.001)) {
      if (!o.split && !(o.secPts && o.secPts.length === 3)) {
        const c = res.sec.poly.poly.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map((v) => v / res.sec.poly.poly.length);
        const p = res.proj(c);
        o._handle = [p.x, p.y];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, 7);
        ctx.fillStyle = '#ff6b8a';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // normal direction arrow
        const n = res.sec.n, k = g.norm * 0.35;
        const q = res.proj([c[0] + n[0] * k, c[1] + n[1] * k, c[2] + n[2] * k]);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
        ctx.strokeStyle = 'rgba(255,107,138,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
        o._normalScreen = [q.x - p.x, q.y - p.y];
      } else o._handle = null;
      // true shape goes on whichever side of the solid has more room
      const half = o.size * this.view.s * 0.5;
      const roomL = cx - half - 8, roomR = this.W - 56 - (cx + half);
      const room = Math.max(roomL, roomR);
      const tsSize = clamp(Math.min(o.size * this.view.s * 0.38, room * 0.75), 40, o.size * this.view.s * 0.38);
      const tsx = roomL >= roomR ? Math.min(cx - half - tsSize * 0.75, cx - o.size * this.view.s * 0.6) : Math.max(cx + half + tsSize * 0.75, cx + o.size * this.view.s * 0.6);
      // the true shape slides out of the solid to its place beside it
      const slide = o._secOnAt ? easeOut((performance.now() - o._secOnAt) / 650) : 1;
      const tsxA = cx + (tsx - cx) * slide, tsy = cy;
      const name = drawTrueShape(ctx, res.sec, tsxA, tsy, tsSize * (0.35 + 0.65 * slide), ['cylinder', 'cone', 'sphere', 'frustum'].includes(o.kind));
      const nameEl = this.active === o.id && this.overlay.querySelector('.objpanel .secname');
      if (nameEl && nameEl.textContent !== name) nameEl.textContent = name;
      ctx.font = `${Math.max(11, 13 * this.view.s)}px system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.textAlign = 'center';
      ctx.globalAlpha = slide;
      ctx.fillText(name, tsx, tsy + tsSize * 0.75);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText(`area ≈ ${fmtNum(Math.round(res.sec.poly.area * 100) / 100)}`, tsx, tsy + tsSize * 0.75 + 17);
      ctx.globalAlpha = 1;
      o._secName = name;
    } else o._handle = null;
  }
  drawText(o) {
    const { ctx } = this;
    let fk = 1;
    if (o._flip) {
      // the handwriting fades out as the typed letters fade in
      fk = (performance.now() - o._flip.t) / 450;
      if (fk >= 1) { delete o._flip; fk = 1; }
      else {
        anim.kick(120);
        ctx.save();
        ctx.globalAlpha = 1 - fk;
        for (const st of o._flip.ink) { ctx.save(); this.drawStroke(st); ctx.restore(); }
        ctx.restore();
      }
    }
    ctx.save();
    if (fk < 1) ctx.globalAlpha = fk;
    this.drawTextBody(o);
    ctx.restore();
  }
  drawTextBody(o) {
    const { ctx } = this;
    const [x, y] = this.toScreen(o.x, o.y);
    const fs = o.size * this.view.s;
    ctx.font = `${fs}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = this.inkColor(o.color);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    let lines = o.text.split('\n');
    if (o.wrap) {
      // notebook lines wrap at the page edge
      const maxW = o.wrap * this.view.s;
      lines = lines.flatMap((para) => {
        const out = []; let cur = '';
        for (const word of para.split(/(?<=\s)/)) {
          if (cur && ctx.measureText(cur + word).width > maxW) { out.push(cur.trimEnd()); cur = word.trimStart(); }
          else cur += word;
        }
        out.push(cur);
        return out;
      });
    }
    let w = 0;
    lines.forEach((l, i) => { ctx.fillText(l, x, y + i * fs * 1.25); w = Math.max(w, ctx.measureText(l).width); });
    // a worked step's note: what was done, or what went wrong
    if (o.note && !o._editing) {
      const nf = Math.max(11, fs * 0.6);
      ctx.font = `italic ${nf}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = o.noteOk === false ? '#ff9f43' : o.noteOk ? '#3ddc97' : '#9fb0bc';
      const nw = ctx.measureText(o.note).width, gap = Math.max(14, fs * 0.8);
      if (x + w + gap + nw < this.W - 50) ctx.fillText(o.note, x + w + gap, y + (fs - nf) * 0.55);
      else {
        // no room beside it: wrap underneath, inside the board
        const room = Math.max(160, this.W - 50 - x), out = [];
        let cur = '';
        for (const wd of o.note.split(' ')) {
          const t = cur ? cur + ' ' + wd : wd;
          if (cur && ctx.measureText(t).width > room) { out.push(cur); cur = wd; } else cur = t;
        }
        if (cur) out.push(cur);
        out.forEach((l, i) => ctx.fillText(l, x, y + lines.length * fs * 1.25 + i * nf * 1.3));
      }
      ctx.font = `${fs}px "Segoe UI", system-ui, sans-serif`;
    }
    o.w = w / this.view.s; o.h = (lines.length * fs * 1.25) / this.view.s;
    if (o.link && o.link.color) {
      ctx.fillStyle = o.link.color;
      ctx.beginPath(); ctx.arc(x - 10, y + fs * 0.62, 4, 0, 7); ctx.fill();
    }
  }
  drawTag(o) {
    const { ctx } = this;
    const [x, y] = this.toScreen(o.x, o.y);
    const fs = 14;
    ctx.font = `italic ${fs}px "Times New Roman", serif`;
    const txt = o.label;
    const w = ctx.measureText(txt).width + 30;
    ctx.fillStyle = 'rgba(10,16,22,0.55)';
    ctx.strokeStyle = o.color || 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y - 12, w, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = o.color || '#9fe7c3';
    ctx.beginPath(); ctx.arc(x + 12, y, 4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(txt, x + 21, y + 1);
    o._sw = w; // screen width
  }

  // ---------- object geometry ----------
  objBox(o) {
    switch (o.type) {
      case 'stroke': {
        const b = bbox(o.pts), p = (o.hl ? o.width * 2 : o.width / 2);
        return box(b.minX - p, b.minY - p, b.maxX + p, b.maxY + p);
      }
      case 'graph': case 'quantum': case 'chem': case 'balance': case 'fraction': case 'cell': case 'sci': return box(o.x, o.y, o.x + o.w, o.y + o.h);
      case 'solid': return box(o.x - o.size / 2, o.y - o.size / 2, o.x + o.size / 2, o.y + o.size / 2);
      case 'text': return box(o.x, o.y, o.x + (o.w || 50), o.y + (o.h || o.size));
      case 'tag': { const w = (o._sw || 120) / this.view.s; return box(o.x, o.y - 12 / this.view.s, o.x + w, o.y + 12 / this.view.s); }
    }
  }
  selBox() {
    const bs = [...this.sel].map((id) => this.find(id)).filter(Boolean).map((o) => this.objBox(o));
    return bs.length ? unionBox(bs) : null;
  }
  hitObject(wx, wy, types) {
    const tol = 8 / this.view.s;
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const o = this.objects[i];
      if (types && !types.includes(o.type)) continue;
      const b = this.objBox(o);
      if (wx < b.minX - tol || wx > b.maxX + tol || wy < b.minY - tol || wy > b.maxY + tol) continue;
      if (o.type === 'stroke') {
        const r = o.width / 2 + tol;
        for (let k = 1; k < o.pts.length; k++) {
          const a = o.pts[k - 1], c = o.pts[k];
          const dx = c[0] - a[0], dy = c[1] - a[1], L2 = dx * dx + dy * dy;
          let t = L2 ? ((wx - a[0]) * dx + (wy - a[1]) * dy) / L2 : 0;
          t = clamp(t, 0, 1);
          if (Math.hypot(wx - a[0] - t * dx, wy - a[1] - t * dy) < r) return o;
        }
        continue;
      }
      return o;
    }
    return null;
  }

  // ---------- input ----------
  onDown(e) {
    try { this.canvas.setPointerCapture(e.pointerId); } catch {}
    const [X, Y] = this.evPos(e);
    this.pointers.set(e.pointerId, { X, Y, type: e.pointerType });
    this.closeRadial();
    clearTimeout(this.smartTimer);
    const touches = [...this.pointers.values()].filter((p) => p.type === 'touch');
    if (touches.length === 2) {
      // two-finger gesture: cancel stroke, start pinch
      if (this.live) { this.live = null; }
      this.lasso = null;
      this.gesture = this.startPinch();
      this.mode = 'pinch';
      return;
    }
    if (this.pointers.size > 1) return;
    const [wx, wy] = this.toWorld(X, Y);
    this.downAt = { X, Y, wx, wy, t: performance.now() };
    if (e.button === 1 || this.spaceDown || this.tool === 'hand' || e.button === 2) { this.mode = 'pan'; this.canvas.style.cursor = 'grabbing'; return; }

    // picture cards can be dragged, opened and closed
    if (this.role === 'playground' && this.app.topics && this.tool !== 'hand' && this.app.topics.grab(X, Y)) { this.mode = 'topic'; return; }
    // living drawings on the playground can be grabbed and thrown
    if (this.role === 'playground' && !['eraser', 'text', 'hand'].includes(this.tool) && this.app.living && this.app.living.grab(wx, wy)) { this.mode = 'living'; return; }
    // object interaction (smart pen / select / touch)
    const interactive = this.tool === 'smart' || this.tool === 'select' || e.pointerType === 'touch';
    if (this.tool === 'select') {
      if (this.selScreen && this.sel.size) {
        const s = this.selScreen;
        if (Math.hypot(X - s.x1, Y - s.y1) < 14) { return this.startSelDrag('scale', wx, wy); }
        if (X > s.x0 && X < s.x1 && Y > s.y0 && Y < s.y1) return this.startSelDrag('move', wx, wy);
      }
      const hit = this.hitObject(wx, wy);
      if (hit) {
        if (!e.shiftKey) this.sel.clear();
        this.sel.add(hit.id);
        if (hit.type === 'graph' || hit.type === 'solid') this.setActive(hit.id);
        this.dirty();
        return this.startSelDrag('move', wx, wy);
      }
      this.sel.clear();
      this.setActive(null);
      this.lasso = [[wx, wy]];
      this.mode = 'lasso';
      this.syncSelBar();
      return;
    }
    if (interactive && this.tool !== 'eraser') {
      const hit = this.hitObject(wx, wy, ['graph', 'solid', 'tag', 'text', 'quantum', 'chem', 'balance']);
      if (hit) return this.startInteract(hit, X, Y, wx, wy, e);
    }
    if (this.tool === 'eraser') {
      this.checkpoint();
      this.erasedAny = false;
      this.mode = 'erase';
      this.eraseAt(wx, wy);
      return;
    }
    if (this.tool === 'text') {
      this.mode = null;
      const hit = this.hitObject(wx, wy, ['text', 'tag']);
      if (hit && hit.type === 'tag') this.editTag(hit);
      else if (hit) { if (this.mathHitAt(hit, wx, wy)) return this.startInteract(hit, X, Y, wx, wy, e); this.editText(hit); }
      else this.editText(null, wx, wy);
      return;
    }
    if (['smart', 'pen', 'hl'].includes(this.tool)) {
      this.live = { type: 'stroke', id: uid(), pts: [[wx, wy]], color: this.color, width: this.width, hl: this.tool === 'hl', smart: this.tool === 'smart' };
      this.mode = 'draw';
      this.dirty();
    }
  }
  onMove(e) {
    const [X, Y] = this.evPos(e);
    const p = this.pointers.get(e.pointerId);
    if (this.tool === 'eraser') { this.eraserAt = [X, Y]; this.dirty(); }
    if (!p) {
      // hover for graph tracing
      const [wx, wy] = this.toWorld(X, Y);
      const g = this.hitObject(wx, wy, ['graph']);
      const prev = this.hover;
      this.hover = g ? { id: g.id, X, Y, inside: true } : null;
      if (g || prev) this.dirty();
      return;
    }
    const lastX = p.X, lastY = p.Y;
    p.X = X; p.Y = Y;
    const [wx, wy] = this.toWorld(X, Y);
    switch (this.mode) {
      case 'pinch': return this.updatePinch();
      case 'pan': this.view.tx += X - lastX; this.view.ty += Y - lastY; this.dirty(); return;
      case 'draw': {
        let evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        if (!evs.length) evs = [e];
        for (const ev of evs) {
          const [cx, cy] = this.evPos(ev);
          const w = this.toWorld(cx, cy);
          const last = this.live.pts[this.live.pts.length - 1];
          if (Math.hypot(w[0] - last[0], w[1] - last[1]) * this.view.s > 1.2) this.live.pts.push(w);
        }
        this.dirty();
        if (this.role === 'notes' && this.app.living) this.app.playground.dirty();
        return;
      }
      case 'lasso': this.lasso.push([wx, wy]); this.dirty(); return;
      case 'living': this.app.living.drag(wx, wy); return;
      case 'topic': this.app.topics.move(X, Y); return;
      case 'erase': this.eraseAt(wx, wy); return;
      case 'selmove': {
        const d = this.dragSel;
        if (d.kind === 'move') { d.dx = wx - d.sx; d.dy = wy - d.sy; }
        else { const b = d.b; d.k = Math.max(0.1, (Math.max(wx - b.minX, 1) / Math.max(d.sx - b.minX, 1) + Math.max(wy - b.minY, 1) / Math.max(d.sy - b.minY, 1)) / 2); }
        this.dirty();
        return;
      }
      case 'interact': return this.updateInteract(X, Y, lastX, lastY, wx, wy, e);
    }
  }
  onUp(e, cancel) {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (!p) return;
    if (this.mode === 'pinch') { if (this.pointers.size < 2) { this.mode = null; this.gesture = null; this.changed(); } return; }
    switch (this.mode) {
      case 'pan': this.syncUI(); this.app.changed(this); break;
      case 'draw': {
        const s = this.live;
        this.live = null;
        if (!cancel && s && s.pts.length) {
          if (s.pts.length === 1) s.pts.push([s.pts[0][0] + 0.01, s.pts[0][1]]);
          if (!s.hl) s.pts = destair(s.pts);
          this.lastInk = performance.now();
          htr.warm(); // load the word reader on the first stroke, not at start-up
          this.checkpoint();
          const smart = s.smart;
          delete s.smart;
          this.objects.push(s);
          if (smart) {
            this.pending.push({ id: s.id, t: performance.now() });
            this.scheduleSmart();
          } else if (s.hl) this.snapHighlight(s);
          else if (this.app.settings.shapesPen && this.tool === 'pen') this.trySnap([s]);
          this.changed();
        }
        break;
      }
      case 'lasso': this.finishLasso(); break;
      case 'living': this.app.living.release(); break;
      case 'topic': this.app.topics.release(); break;
      case 'erase': if (!this.erasedAny) this.stacks()[0].pop(); else this.changed(); break;
      case 'selmove': this.commitSelDrag(); break;
      case 'interact': this.endInteract(); break;
    }
    this.mode = null;
    if (this.pending.length && this.pointers.size === 0) this.scheduleSmart();
  }
  onWheel(e) {
    e.preventDefault();
    const [X, Y] = this.evPos(e);
    const [wx, wy] = this.toWorld(X, Y);
    const g = !e.ctrlKey && this.hitObject(wx, wy, ['graph']);
    if (g && (this.tool === 'smart' || this.tool === 'select')) {
      const [sx, sy, sw, sh] = this.screenRect(g);
      const ppu = ppuOf(g, g.w) * this.view.s;
      const ux = g.view.cx + (X - sx - sw / 2) / ppu, uy = g.view.cy - (Y - sy - sh / 2) / ppu;
      const k = Math.exp(-e.deltaY * 0.0015);
      g.view.ppu = clamp(ppuOf(g, g.w) * k, 2, 5000);
      const ppu2 = g.view.ppu * this.view.s;
      g.view.cx = ux - (X - sx - sw / 2) / ppu2;
      g.view.cy = uy + (Y - sy - sh / 2) / ppu2;
      this.changed();
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      this.zoomAt(X, Y, Math.exp(-e.deltaY * 0.0025));
    } else if (e.shiftKey) {
      this.view.tx -= e.deltaY; this.dirty();
    } else {
      // mouse wheel zooms, trackpad scroll pans
      if (Math.abs(e.deltaY) >= 40 && e.deltaX === 0) this.zoomAt(X, Y, Math.exp(-e.deltaY * 0.0015));
      else { this.view.tx -= e.deltaX; this.view.ty -= e.deltaY; this.dirty(); }
    }
  }
  zoomAt(X, Y, k) {
    const s2 = clamp(this.view.s * k, 0.15, 8);
    k = s2 / this.view.s;
    this.view.tx = X - (X - this.view.tx) * k;
    this.view.ty = Y - (Y - this.view.ty) * k;
    this.view.s = s2;
    this.dirty();
  }
  onDbl(e) {
    const [X, Y] = this.evPos(e);
    const [wx, wy] = this.toWorld(X, Y);
    const t = this.hitObject(wx, wy, ['text', 'tag']);
    if (t && t.type === 'text') this.editText(t);
    else if (t && t.type === 'tag') this.editTag(t);
  }
  startPinch() {
    const [a, b] = [...this.pointers.values()];
    return { d: Math.hypot(a.X - b.X, a.Y - b.Y), mx: (a.X + b.X) / 2, my: (a.Y + b.Y) / 2 };
  }
  updatePinch() {
    const pts = [...this.pointers.values()];
    if (pts.length < 2 || !this.gesture) return;
    const [a, b] = pts;
    const d = Math.hypot(a.X - b.X, a.Y - b.Y), mx = (a.X + b.X) / 2, my = (a.Y + b.Y) / 2;
    const g = this.gesture;
    this.view.tx += mx - g.mx; this.view.ty += my - g.my;
    this.zoomAt(mx, my, d / (g.d || 1));
    this.gesture = { d, mx, my };
  }

  // ---------- selection ----------
  startSelDrag(kind, wx, wy) {
    const b = this.selBox();
    if (!b) return;
    this.mode = 'selmove';
    this.dragSel = { kind, sx: wx, sy: wy, dx: 0, dy: 0, k: 1, ox: b.minX, oy: b.minY, b };
    this.syncSelBar(true);
  }
  commitSelDrag() {
    const d = this.dragSel;
    this.dragSel = null;
    if (!d || (Math.abs(d.dx) < 0.01 && Math.abs(d.dy) < 0.01 && Math.abs(d.k - 1) < 0.001)) { this.syncSelBar(); this.dirty(); return; }
    this.checkpoint();
    const f = (x, y) => [d.ox + d.dx + (x - d.ox) * d.k, d.oy + d.dy + (y - d.oy) * d.k];
    for (const id of this.sel) {
      const o = this.find(id);
      if (!o) continue;
      if (o.type === 'stroke') { o.pts = o.pts.map((p) => f(p[0], p[1])); o.width *= d.k; }
      else if (o.type === 'graph') { [o.x, o.y] = f(o.x, o.y); o.w *= d.k; o.h *= d.k; }
      else if (o.type === 'solid') { [o.x, o.y] = f(o.x, o.y); o.size *= d.k; }
      else if (o.type === 'text') { [o.x, o.y] = f(o.x, o.y); o.size *= d.k; }
      else if (o.type === 'tag') { [o.x, o.y] = f(o.x, o.y); }
    }
    this.syncSelBar();
    this.changed();
  }
  finishLasso() {
    const poly = this.lasso;
    this.lasso = null;
    if (!poly || poly.length < 3) { this.dirty(); return; }
    for (const o of this.objects) {
      if (o.type === 'stroke') {
        const inside = o.pts.filter((p) => pointInPoly(p, poly)).length;
        if (inside / o.pts.length > 0.6) this.sel.add(o.id);
      } else {
        const b = this.objBox(o);
        if (pointInPoly([b.cx, b.cy], poly)) this.sel.add(o.id);
      }
    }
    this.syncSelBar();
    this.dirty();
  }
  syncSelBar(hide) {
    let bar = this.overlay.querySelector('.selbar');
    if (!this.sel.size || hide) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'objbar selbar';
      bar.innerHTML = `
        <button data-s="convert" title="Recognize selected ink (math → graph, sketch → 3D, shape → clean shape)">✨ Recognize</button>
        <button data-s="dup" title="Duplicate">⧉</button>
        <button data-s="front" title="Bring to front">⬆</button>
        <button data-s="del" title="Delete">🗑</button>`;
      bar.addEventListener('pointerdown', (e) => e.stopPropagation());
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-s]');
        if (!b) return;
        const a = b.dataset.s;
        const objs = [...this.sel].map((id) => this.find(id)).filter(Boolean);
        if (a === 'del') {
          this.checkpoint();
          // deleted lines take what they drew on the left with them
          if (this.role === 'notes') for (const o of objs) if (o.type === 'text' && o.link) this.app.follow.onText(o, this, true);
          this.page.objects = this.objects.filter((o) => !this.sel.has(o.id)); this.sel.clear(); this.setActive(null);
        }
        if (a === 'dup') {
          this.checkpoint();
          const off = 30 / this.view.s;
          const copies = objs.map((o) => {
            const c = JSON.parse(ser(o));
            c.id = uid();
            if (c.pts) c.pts = c.pts.map((p) => [p[0] + off, p[1] + off]);
            else { c.x += off; c.y += off; }
            return c;
          });
          this.objects.push(...copies);
          this.sel = new Set(copies.map((c) => c.id));
        }
        if (a === 'front') { this.checkpoint(); this.page.objects = this.objects.filter((o) => !this.sel.has(o.id)).concat(objs); }
        if (a === 'convert') {
          const strokes = objs.filter((o) => o.type === 'stroke');
          if (strokes.length) { this.sel.clear(); this.recognize(strokes, true); }
        }
        this.syncSelBar();
        this.changed();
      });
      this.overlay.appendChild(bar);
    }
    this.dirty();
  }
  recolorSelection(c) {
    if (this.tool !== 'select' || !this.sel.size) return;
    this.checkpoint();
    for (const id of this.sel) { const o = this.find(id); if (o && (o.type === 'stroke' || o.type === 'text')) o.color = c; else if (o && o.type === 'solid') o.color = c; }
    this.changed();
  }

  // ---------- eraser ----------
  eraserR() { return 14 + this.width * 2; }
  eraseAt(wx, wy) {
    const r = this.eraserR() / this.view.s;
    const out = [];
    let changed = false;
    for (const o of this.objects) {
      if (o.type === 'text' || o.type === 'tag') {
        const b = this.objBox(o);
        if (wx > b.minX - r && wx < b.maxX + r && wy > b.minY - r && wy < b.maxY + r) {
          changed = true;
          // an erased line takes what it drew on the left with it
          if (this.role === 'notes' && o.type === 'text' && o.link) this.app.follow.onText(o, this, true);
          continue;
        }
        out.push(o); continue;
      }
      if (o.type !== 'stroke') { out.push(o); continue; }
      const b = this.objBox(o);
      if (wx < b.minX - r || wx > b.maxX + r || wy < b.minY - r || wy > b.maxY + r) { out.push(o); continue; }
      let piece = [], hit = false;
      const pieces = [];
      const pts = densifyPts(o.pts, r / 2);
      for (const p of pts) {
        if (Math.hypot(p[0] - wx, p[1] - wy) < r + o.width / 2) { hit = true; if (piece.length > 1) pieces.push(piece); piece = []; }
        else piece.push(p);
      }
      if (piece.length > 1) pieces.push(piece);
      if (!hit) { out.push(o); continue; }
      changed = true;
      for (const pc of pieces) {
        const n = { ...o, id: uid(), pts: pc };
        // a cut-up drawing is read again (it keeps its group so the group notices)
        for (const k of ['raw', 'shape', 'living', 'arrowHead', 'arrowTip', 'arrowOf', 'doodle', 'circ', 'nl', 'grpPad', 'hw']) delete n[k];
        out.push(n);
      }
    }
    if (changed) { this.page.objects = out; this.erasedAny = true; this.dirty(); }
  }

  // ---------- text ----------
  editText(o, wx, wy, size) {
    const isNew = !o;
    if (isNew) o = { type: 'text', id: uid(), x: wx, y: size ? wy : wy - 12 / this.view.s, text: '', color: this.color, size: size || 24 / this.view.s };
    if (isNew && this.role === 'notes') {
      // keep the writing line on screen, like a notebook that scrolls with you
      const [sx, sy] = this.toScreen(o.x, o.y);
      o.wrap = Math.max(160, this.W - 70 - sx) / this.view.s;
      if (sy > this.H - 120) { this.view.ty -= sy - (this.H - 220); this.dirty(); }
    }
    const ta = document.createElement('textarea');
    ta.className = 'text-edit';
    const [X, Y] = this.toScreen(o.x, o.y);
    Object.assign(ta.style, { left: X + 'px', top: Y + 'px', fontSize: o.size * this.view.s + 'px', color: this.inkColor(o.color) });
    ta.value = o.text;
    this.overlay.appendChild(ta);
    o._editing = true;
    const oldText = o.text;
    if (!isNew) { o.text = ''; this.dirty(); }
    // focus right away so fast typing after Enter is never lost, then again once layout settles
    ta.focus({ preventScroll: true });
    setTimeout(() => { if (document.activeElement !== ta && ta.isConnected) ta.focus({ preventScroll: true }); }, 0);
    const fit = () => {
      let w = Math.max(120, ta.value.split('\n').reduce((m, l) => Math.max(m, l.length), 0) * o.size * this.view.s * 0.6);
      if (o.wrap) w = Math.min(w, o.wrap * this.view.s + 12);
      ta.style.width = w + 'px';
      ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px';
    };
    ta.addEventListener('input', fit);
    fit();
    let next = null;
    const done = () => {
      ta.remove();
      delete o._editing;
      const txt = ta.value.replace(/\s+$/, '');
      let changedText = false;
      if (isNew) {
        if (txt) { this.checkpoint(); o.text = txt; this.objects.push(o); changedText = true; }
      } else {
        o.text = oldText;
        if (txt !== oldText) { this.checkpoint(); changedText = true; if (txt) o.text = txt; else this.page.objects = this.objects.filter((x) => x !== o); }
      }
      this.lastText = txt ? o : this.lastText;
      if (changedText) { delete o.note; delete o.noteOk; }
      if (changedText && txt && this.role === 'notes') o.text = prettyChemLine(o.text);
      if (changedText && txt) this.stepCheck(o, isNew);
      if (changedText && this.role === 'notes') { const th = txt && this.thingOf(o.text); if (th) o.thing = th; else delete o.thing; }
      if (changedText && this.role === 'notes') this.app.follow.onText(o, this, !txt);
      this.changed();
      if (next) { const n = next; next = null; this.editText(null, n[0], n[1], n[2]); }
    };
    ta.addEventListener('blur', done);
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') ta.blur();
      // notebook flow: Enter commits the line and continues on the next one
      if (e.key === 'Enter' && !e.shiftKey && this.role === 'notes') {
        e.preventDefault();
        const hh = Math.max(o.size * 1.25, (ta.scrollHeight - 6) / this.view.s);
        next = [o.x, o.y + hh + o.size * 0.35, o.size];
        ta.blur();
      }
    });
    return ta;
  }

  // Type mode: start typing anywhere without clicking first
  nextLinePos() {
    const t = this.lastText && this.objects.includes(this.lastText) ? this.lastText
      : this.objects.filter((o) => o.type === 'text').sort((a, b) => (b.y + (b.h || 0)) - (a.y + (a.h || 0)))[0];
    const size = t ? t.size : 24 / this.view.s;
    if (t) {
      const [, sy] = this.toScreen(t.x, t.y);
      if (sy > -40 && sy < this.H) return [t.x, t.y + Math.max(t.h || 0, t.size * 1.25) + t.size * 0.35, size];
    }
    const [x, y] = this.toWorld(56, 64);
    return [x, y, size];
  }
  typeAnywhere(ch) {
    const [x, y, size] = this.nextLinePos();
    const ta = this.editText(null, x, y, size);
    if (ch) { ta.value = ch; ta.dispatchEvent(new Event('input')); }
    setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 0);
  }

  // ---------- smart pen ----------
  scheduleSmart() {
    // the notes wait until you have stopped for a while (the playground shows it is loading), then answer all at once
    if (this.role === 'notes' && this.app.follow) { clearTimeout(this.smartTimer); this.app.follow.bump(); return; }
    clearTimeout(this.smartTimer);
    this.smartTimer = setTimeout(() => this.processSmart(), this.app.settings.delay);
  }
  // whole-word reading by the stroke network (async; cached per set of strokes)
  htrGet(line) {
    if (!htr.ready()) { htr.warm(); return undefined; }
    const order = new Map(this.objects.map((o, i) => [o, i]));
    const S = line.filter((s) => !s.hl && s.pts && s.pts.length).sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    if (!S.length) return undefined;
    const key = S.map((s) => s.id + ':' + s.pts.length).join(',');
    const c = this.htrCache || (this.htrCache = new Map());
    if (c.has(key)) return c.get(key);
    if (c.size > 300) c.delete(c.keys().next().value);
    c.set(key, 'wait');
    htr.read(S.map((s) => s.pts), LEX)
      .then((r) => { c.set(key, r || null); })
      .catch(() => c.set(key, null))
      .finally(() => { clearTimeout(this.htrTimer); this.htrTimer = setTimeout(() => this.processSmart(), 30); });
    return 'wait';
  }
  // one line → { text, conf, lex }: the stroke network when it reads a real word, else the letter-by-letter reader
  readLine(line) {
    // outlines traced from a photo are not writing (leaves and fur read as words)
    if (line.length && line.every((s) => s.photo)) return null;
    const old = readWords(line, this.view.s);
    const h = this.htrGet(line);
    if (!h || h === 'wait') return old;
    const hw = { text: h.text, conf: h.conf, lex: h.lex, htr: true };
    if (old && old.lex && h.lex && old.text.toLowerCase() !== h.text.toLowerCase()) {
      // two real words: the one the ink makes more likely, letter for letter ("light" over "lit")
      const so = Math.max(htr.ctcScore(h.r, old.text), htr.ctcScore(h.r, old.text.toLowerCase()));
      return so / old.text.length > h.sc / h.text.length - 0.5 ? old : hw;
    }
    if (h.lex && h.conf > 0.3) return hw;
    if (old && old.lex) return old;
    if (h.conf > 0.85 && /^[A-Za-z ]+$/.test(h.text) && h.text.length >= 3) return hw;
    return old;
  }

  processSmart() {
    if (this.mode === 'draw') return this.scheduleSmart();
    const now = performance.now();
    this.pending = this.pending.filter((p) => now - p.t < 25000 && this.find(p.id));
    let strokes = this.pending.map((p) => this.find(p.id));
    if (!strokes.length) return;
    if (this.role === 'notes') strokes = this.pullGroups(strokes);
    this.recognize(strokes, false);
  }
  // ---------- re-reading drawings (notes) ----------
  // strokes that were already turned into something remember their group; when a new stroke
  // touches a group, or part of a group is erased, the old reading is undone and the whole
  // drawing is read again with the new information
  pullGroups(pend) {
    const ids = new Set(pend.map((x) => x.id));
    const reach = 18 / this.view.s;
    const boxes = pend.map((x) => bbox(x.pts));
    const pull = new Set();
    // only drawings the new strokes really touch (ink to ink), not ones that are merely nearby
    const touch = (a, b) => {
      const r2 = reach * reach;
      for (const p of a.pts) for (const q of b.pts) { const dx = p[0] - q[0], dy = p[1] - q[1]; if (dx * dx + dy * dy < r2) return true; }
      return false;
    };
    // a reading made moments ago on the same line, right beside the new ink, is the same word
    // still being written: read it again together
    const now = performance.now();
    for (const o of this.objects) {
      if (o.type !== 'stroke' || !o.grp || ids.has(o.id) || pull.has(o.grp) || !o.grpT || now - o.grpT > 30000) continue;
      if (o.living && !['shape', 'free', 'arrow', 'head'].includes(o.living)) continue;
      const g = this.groupBox(o.grp);
      for (const nb of boxes) {
        const ov = Math.min(g.maxY, nb.maxY) - Math.max(g.minY, nb.minY);
        const hh = Math.max(g.h, nb.h);
        const gap = Math.max(nb.minX - g.maxX, g.minX - nb.maxX);
        if (ov > 0.45 * Math.min(g.h, nb.h) && gap < hh * 0.9 && Math.max(g.h, nb.h) < Math.min(g.h, nb.h) * 2.2) { pull.add(o.grp); break; }
      }
    }
    for (const o of this.objects) {
      if (o.type !== 'stroke' || !o.grp || ids.has(o.id) || pull.has(o.grp)) continue;
      const b = bbox(o.pts);
      for (let i = 0; i < pend.length; i++) {
        // a number line also takes in numbers and hops written near it
        if (o.grpPad ? boxGap(boxes[i], this.groupBox(o.grp)) < o.grpPad : boxGap(boxes[i], b) < reach && touch(pend[i], o)) { pull.add(o.grp); break; }
      }
    }
    if (!pull.size) return pend;
    this.checkpoint();
    const out = pend.slice();
    for (const g of pull) for (const m of this.uninterpret(g)) {
      if (ids.has(m.id)) continue;
      ids.add(m.id); out.push(m);
      this.pending.push({ id: m.id, t: performance.now() });
    }
    return out;
  }
  groupBox(gid) {
    return bbox(this.objects.filter((o) => o.type === 'stroke' && o.grp === gid).flatMap((o) => o.pts));
  }
  uninterpret(gid) {
    const mem = this.objects.filter((o) => o.type === 'stroke' && o.grp === gid);
    for (const m of mem) {
      if (m.raw) m.pts = m.raw;
      for (const k of ['raw', 'shape', 'living', 'arrowHead', 'arrowTip', 'arrowOf', 'doodle', 'circ', 'nl', 'grpPad', 'hw', 'grp', 'grpN', 'grpT']) delete m[k];
    }
    const P = this.app.playground;
    if (P && P !== this && P.objects.some((o) => o.srcGrp === gid)) {
      P.checkpoint();
      P.page.objects = P.objects.filter((o) => o.srcGrp !== gid);
      if (P.active && !P.find(P.active)) P.setActive(null);
      P.changed();
      this.app.follow.arrange();
    }
    this.dirty();
    return mem;
  }
  // after erasing / undoing in the notes: groups that lost strokes are read again
  checkGroups() {
    if (this.role !== 'notes' || this._checking) return;
    this._checking = true;
    try {
      const count = new Map();
      for (const o of this.objects) if (o.type === 'stroke' && o.grp) {
        const c = count.get(o.grp) || { n: 0, N: o.grpN || 0 };
        c.n++; count.set(o.grp, c);
      }
      let again = false;
      for (const [g, c] of count) if (c.N && c.n !== c.N) {
        for (const m of this.uninterpret(g)) this.pending.push({ id: m.id, t: performance.now() });
        again = true;
      }
      // things in the playground whose drawing was erased completely
      const P = this.app.playground;
      if (P && P.objects.some((o) => o.srcGrp && !count.has(o.srcGrp))) {
        P.page.objects = P.objects.filter((o) => !o.srcGrp || count.has(o.srcGrp));
        if (P.active && !P.find(P.active)) P.setActive(null);
        P.dirty();
        this.app.follow.arrange();
      }
      if (again) this.scheduleSmart();
    } finally { this._checking = false; }
  }
  // cluster strokes spatially
  clusters(strokes) {
    const boxes = strokes.map((s) => bbox(s.pts));
    const sizes = boxes.map((b) => Math.max(b.w, b.h));
    const gapT = Math.max(28 / this.view.s, median(sizes) * 0.9);
    const parent = strokes.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    // a stroke that is a whole polygon on its own (asked once per stroke)
    const boxyMemo = new Map();
    const boxy = (s) => {
      if (!boxyMemo.has(s)) { let r = null; try { r = snapShape(s.pts, { open: true }); } catch { r = null; } boxyMemo.set(s, !!r && ['square', 'rectangle', 'triangle', 'quadrilateral', 'polygon', 'star'].includes(r.kind)); }
      return boxyMemo.get(s);
    };
    for (let i = 0; i < strokes.length; i++) for (let j = i + 1; j < strokes.length; j++)
    {
      const gap = boxGap(boxes[i], boxes[j]);
      if (gap >= gapT) continue;
      // ink from a picture was all laid down at once: two drawings of a size side by side are two
      // drawings unless they (nearly) touch; small parts near a bigger one (rays, eyes) are its parts
      if (strokes[i].pic && strokes[i].pic === strokes[j].pic) {
        const lo = Math.min(sizes[i], sizes[j]), hi = Math.max(sizes[i], sizes[j]);
        if (lo > 0.6 * hi && gap > Math.max(6 / this.view.s, 0.25 * lo)) continue;
        // a whole closed shape (a box, a ring, a triangle) standing beside a bigger drawing, not on or in it,
        // is a drawing of its own: a door sits inside its house, a small box beside a heart does not
        if (lo <= 0.6 * hi) {
          const k = sizes[i] < sizes[j] ? i : j, a = boxes[k], b = boxes[k === i ? j : i];
          const ov = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) * Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
          if (ov < 0.25 * (a.w * a.h || 1)) {
            const r = snapShape(strokes[k].pts, { open: true });
            if (r && ['square', 'rectangle', 'triangle', 'quadrilateral', 'polygon', 'star', 'circle', 'ellipse'].includes(r.kind)) continue;
          }
        }
      } else if (gap > Math.max(6 / this.view.s, 0.15 * Math.min(sizes[i], sizes[j]))) {
        // by hand too: a box or a triangle drawn in one go, not touching what is beside it, is a shape of its own
        // (a roof sits on its house and a door in it; a box next to a word is not a letter of it)
        const poly = (k) => { const r = boxy(strokes[k]); return r; };
        if (poly(i) || poly(j)) continue;
      }
      parent[find(i)] = find(j);
    }
    const groups = new Map();
    strokes.forEach((s, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); });
    // words on one line belong together ("a tree"): letter-sized groups side by side, a word-gap apart
    const gs = [...groups.values()];
    const B = gs.map((g) => unionBox(g.map((x) => bbox(x.pts))));
    const lp = gs.map((_, i) => i);
    const lf = (i) => (lp[i] === i ? i : (lp[i] = lf(lp[i])));
    const letterish = (b) => b.h * this.view.s >= 14 && b.h * this.view.s <= 300;
    // (a box, a triangle drawn in one stroke is never a letter of a word)
    const shapeOnly = gs.map((g) => g.length === 1 && boxy(g[0]));
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
      const a = B[i], b = B[j];
      if (!letterish(a) || !letterish(b) || shapeOnly[i] || shapeOnly[j]) continue;
      const lo = Math.min(a.h, b.h), hi = Math.max(a.h, b.h);
      if (hi > lo * 2.6) continue;
      const ov = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
      if (ov < lo * 0.5) continue;
      const gap = Math.max(a.minX - b.maxX, b.minX - a.maxX);
      // (in a picture the drawings were not written one after another: only close letters are a word)
      const pic = gs[i][0].pic && gs[i][0].pic === gs[j][0].pic;
      if (gap < hi * (pic ? 0.8 : 1.1)) lp[lf(i)] = lf(j);
    }
    const lines = new Map();
    gs.forEach((g, i) => { const r = lf(i); if (!lines.has(r)) lines.set(r, []); lines.get(r).push(g); });
    const out = [];
    for (const parts of lines.values()) {
      const all = parts.flat();
      // in a picture, a row of shapes looks just like a row of letters: it is a word only if it reads as one
      if (parts.length > 1 && all.every((x) => x.pic)) {
        // (a box or a triangle in one stroke is never a letter)
        const boxy = all.some((x) => { const r = snapShape(x.pts, { open: true }); return r && ['square', 'rectangle', 'triangle', 'quadrilateral', 'polygon', 'star'].includes(r.kind); });
        const w = !boxy && this.readLine(all);
        if (!(w && w.lex && w.conf > 0.25)) { out.push(...parts); continue; }
      }
      out.push(all);
    }
    return out;
  }
  recognize(strokes, manual) {
    const S = this.app.settings;
    const consumed = new Set();
    const mathIds = new Set();
    let did = false;
    const groups = [];
    for (let cl of this.clusters(strokes)) {
      const gid = uid();
      let textLines = false;
      groups.push({ gid, cl: cl.slice() });
      // ---- circuits: battery + bulbs + wires (checked first: the battery symbol is very distinctive) ----
      // (lines of writing are never circuits: "4+1=5" has an "=" that looks like a battery)
      const texty = this.writingLike(cl);
      if (this.livingOn() && !texty) {
        const c = recognizeCircuit(cl, this.view.s);
        if (c) {
          this.checkpoint();
          cl.forEach((x, i) => { x.living = 'circuit'; x.circ = c.roles[i]; delete x.doodle; consumed.add(x.id); });
          this.toast('Circuit ⚡ tap a wire on the left for a switch');
          did = true;
          continue;
        }
      }
      // ---- a drawn cell: a big outline with a nucleus and bits inside → a labelled cell diagram ----
      if (this.role === 'notes' && this.host !== this && !texty) {
        const c = recognizeCell(cl, this.view.s);
        if (c) {
          this.checkpoint();
          const o = newCellPanel(uid, c.kind);
          o.srcGrp = gid;
          this.app.follow.placePanel(o);
          cl.forEach((x) => consumed.add(x.id));
          this.toast(`Read a drawing of a <b>${c.kind} cell</b>: labelled on the left ←`);
          did = true;
          continue;
        }
      }
      // ---- number lines: a level line with tick marks (hops, dots, numbers) ----
      if (this.livingOn() && !texty) {
        const nl = recognizeNumberLine(cl, this.view.s, (arr) => recognizeLine(arr).str);
        if (nl) {
          this.checkpoint();
          // numbers written later under the ticks still join this drawing
          const pad = Math.max(30 / this.view.s, 2.5 * (bbox(cl.find((x, i) => nl.roles[i].role === 'axis').pts).w / Math.max(2, nl.n)));
          cl.forEach((x, i) => { x.living = 'numline'; x.nl = nl.roles[i]; x.grpPad = pad; delete x.doodle; delete x.circ; consumed.add(x.id); });
          this.toast('Number line: draw hops, or tap it on the left');
          did = true;
          continue;
        }
      }
      // ---- math ----
      if (S.math) {
        const mathRes = this.tryMath(cl, manual);
        if (mathRes) { mathRes.forEach((id) => { consumed.add(id); mathIds.add(id); }); did = true; continue; }
      }
      // ---- a bunch of circles drawn near each other stays a bunch of circles (not glasses, not a cube) ----
      if (this.livingOn() && cl.length >= 2) {
        const round = cl.filter((x) => {
          const b = bbox(x.pts);
          if (Math.max(b.w, b.h) * this.view.s < 60) return false;
          const r = snapShape(x.pts, { open: true });
          return r && (r.kind === 'circle' || r.kind === 'ellipse');
        });
        if (round.length >= 2 && round.length >= cl.length * 0.6) {
          const ids = this.makeLiving(round);
          if (ids.length) {
            ids.forEach((id) => consumed.add(id)); did = true;
            cl = cl.filter((x) => !ids.includes(x.id));
            if (!cl.length) continue;
          }
        }
      }
      // ---- handwriting and sketches (offline neural nets) ----
      if (this.livingOn()) {
        let sk = recognizeSketch(cl);
        let sketchOK = sk && !sk.skip && sk.known;
        // a letter or two of a word still being written waits until the writer really stops,
        // so a slow "L…o…o…k" isn't read (or turned into shapes) one letter at a time
        if (!manual && (this.letterLike(cl) || this.writingLike(cl)) && !(sketchOK && sk.p > 0.9 && cl.length > 3)) {
          const idle = performance.now() - (this.lastInk || 0);
          const wait = Math.max(1800, S.delay * 1.6);
          if (idle < wait) {
            clearTimeout(this.waitTimer);
            this.waitTimer = setTimeout(() => this.processSmart(), wait - idle + 60);
            continue;
          }
        }
        // the whole-word reader runs off the main path: give it a moment to finish these lines
        if (!manual && htr.ready() && splitLines(cl.map((s) => s.pts)).map((idx) => this.htrGet(idx.map((i) => cl[i]))).includes('wait')) continue;
        // words: one line of letters that reads as real words
        const readAll = (set) => {
          let words = null;
          for (const lineIdx of splitLines(set.map((s) => s.pts))) {
            const line = lineIdx.map((i) => set[i]);
            const w = this.readLine(line);
            if (!w) return null;
            (words = words || []).push({ line, w });
          }
          return words;
        };
        const wordShape = ({ line, w }) => {
          const lb = unionBox(line.map((s) => bbox(s.pts)));
          // in a written word no one pen stroke fills most of the word (a cube's front face does)
          const hog = line.length >= 2 && line.some((s) => { const b = bbox(s.pts); return b.w > 0.6 * lb.w && b.h > 0.7 * lb.h; });
          // a closed box or triangle in one stroke is never a letter
          if (line.some((s) => { const r = snapShape(s.pts, { open: true }); return r && ['square', 'rectangle', 'triangle', 'quadrilateral'].includes(r.kind); })) return false;
          // (a short word in tall capitals, "Hi", is narrower than a long one)
          const n = w.text.replace(/\s/g, '').length;
          return n >= 2 && lb.w >= (n <= 2 ? 0.38 : 0.5) * lb.h && !hog;
        };
        const good = (words, sure) => words && words.every((x) => wordShape(x) && ((x.w.lex && x.w.conf > (this.writingLike(x.line) ? (sure ? 0.15 : 0.1) : 0.18)) || (!x.w.lex && x.w.conf > 0.72 && x.w.text.length >= 3 && /^[A-Za-z ]+$/.test(x.w.text))))
          && !(sure && sketchOK && sk.p > 0.85 && words.some(({ w }) => w.conf < 0.55));
        let words = null, isWords = false, rest = null;
        // a written sum with "=" and numbers both sides is not a misread word ("4+1=5" is not "this")
        if (!manual && (this.writingLike(cl) || this.letterLike(cl))) {
          const sure = [];
          for (const line of splitLines(cl.map((s) => s.pts)).map((idx) => idx.map((i) => cl[i]))) {
            if (line.length < 3) continue;
            const m = this.readSumLine(line);
            if (m && /\d.*=.*\d/.test(m)) sure.push({ line, w: { text: m } });
          }
          if (sure.length) {
            words = sure; isWords = true;
            const used = new Set(sure.flatMap(({ line }) => line));
            rest = cl.filter((x) => !used.has(x));
            if (!rest.length) rest = null;
            // the other lines may be words
            if (rest) { const w2 = readAll(rest); if (good(w2, true)) { words = words.concat(w2); rest = null; } }
          }
        }
        if (!isWords) { words = readAll(cl); isWords = good(words, true); }
        if (!isWords && cl.length >= 3) {
          // a big drawing over the writing (a circle round a word, an arrow) is read apart from it
          const hs = cl.map((x) => bbox(x.pts).h).sort((a, b) => a - b);
          const mh = hs[Math.min(hs.length - 1, Math.floor(hs.length * 0.75))]; // tall letters, not dots and crossbars
          const big = cl.filter((x) => { const b = bbox(x.pts); return b.h > mh * 1.6 || b.w > mh * 2.4; });
          const small = cl.filter((x) => !big.includes(x));
          if (big.length && small.length >= 2) {
            const w2 = readAll(small);
            if (good(w2, false)) { words = w2; isWords = true; rest = big; }
          }
        }
        if (!isWords && words === null) {
          // several lines of writing: read the lines that read, leave the rest to be finished
          const lines = splitLines(cl.map((s) => s.pts)).map((idx) => idx.map((i) => cl[i]));
          if (lines.length >= 2) {
            const okLines = [];
            for (const line of lines) { const w = this.readLine(line); if (w && good([{ line, w }], true)) okLines.push({ line, w }); }
            if (okLines.length) {
              words = okLines; isWords = true;
              const used = new Set(okLines.flatMap(({ line }) => line));
              rest = cl.filter((x) => !used.has(x));
              if (!rest.length) rest = null;
            }
          }
        }
        // not words: a line of sums ("2+3=5", "3a−1=8") flips to typed text too, so steps get checked
        if (!isWords && !manual && (this.writingLike(cl) || this.letterLike(cl))) {
          const lines = splitLines(cl.map((s) => s.pts)).map((idx) => idx.map((i) => cl[i]));
          const sums = [];
          for (const line of lines) {
            if (line.length < 3) continue;
            const m = this.readSumLine(line);
            if (m) sums.push({ line, w: { text: m } });
          }
          if (sums.length) {
            words = sums; isWords = true;
            const used = new Set(sums.flatMap(({ line }) => line));
            rest = cl.filter((x) => !used.has(x));
            if (!rest.length) rest = null;
          }
        }
        if (isWords) {
          this.checkpoint();
          for (const { line } of words) line.forEach((x) => consumed.add(x.id));
          this.flipToText(words);
          this.toast(`Read “${words.map(({ w }) => w.text).join(' ')}” ✍️ — now typed text (Ctrl+Z for your ink)`);
          did = true;
          if (!rest) continue;
          cl = rest;
          sk = recognizeSketch(cl);
          sketchOK = sk && !sk.skip && sk.known;
        }
        // lines of letter-sized ink are writing: they never become a 3D solid
        textLines = !manual && this.writingLike(cl) && splitLines(cl.map((s) => s.pts)).length >= 2;
        // letters left over beside a read word may still be being written
        if (!manual && rest && this.letterLike(cl) && performance.now() - (this.lastInk || 0) < Math.max(1800, S.delay * 1.6)) {
          clearTimeout(this.waitTimer);
          this.waitTimer = setTimeout(() => this.processSmart(), Math.max(1800, S.delay * 1.6) + 60);
          continue;
        }

        const d0 = recognizeDoodle(cl, this.view.s);
        // the trained net wins when it is sure; the hand-made rules cover stick figures and hearts
        // a clean circle, box or line stays a physics shape unless the net is nearly certain
        let simple = null;
        if (cl.length === 1) { try { const r = snapShape(cl[0].pts); simple = r && r.kind; } catch { simple = null; } }
        const need = simple ? 0.92 : cl.length <= 2 ? 0.75 : d0 ? 0.6 : 0.4;
        if (false && sketchOK && sk.p > need && !(d0 && d0.kind === 'person')) { // cartoon things are off: only shapes, words and maths are read
          const kind = NATIVE[sk.cat] || 'qd:' + sk.cat;
          this.checkpoint();
          cl.forEach((x, i) => { x.living = 'doodle'; delete x.hw; if (i === 0) x.doodle = { kind }; else delete x.doodle; consumed.add(x.id); });
          this.toast(`Drew ${sketchInfo(sk.cat).name} — it's alive on the left ←`);
          did = true;
          continue;
        }
      }
      // ---- doodles (stick figures, suns, houses…) are off: the board only reads shapes, words and maths ----
      if (false) {
        const d = recognizeDoodle(cl, this.view.s);
        if (d) {
          this.checkpoint();
          cl.forEach((x, i) => { x.living = 'doodle'; if (i === 0) x.doodle = { kind: d.kind }; else delete x.doodle; consumed.add(x.id); });
          this.toast(`Drew ${DOODLE_NAMES[d.kind]} — it's alive on the left ←`);
          did = true;
          continue;
        }
      }
      // ---- 3D ----
      if (S.solids && cl.length >= 2 && !textLines && (manual || this.livingOn() || !this.inkIsWriting(cl))) {
        const r = recognizeSolid(cl.map((s) => s.pts));
        if (r && r.confidence >= (manual ? 0.5 : 0.62)) {
          const H = this.host;
          H.checkpoint();
          if (H !== this) this.markPaired();
          const ids = new Set(cl.map((s) => s.id));
          if (H === this) this.page.objects = this.objects.filter((o) => !ids.has(o.id));
          const dims = defaultDims(r.kind);
          if (r.kind === 'cuboid' && r.dims.w) Object.assign(dims, { w: +(r.dims.w * 1.6).toFixed(1), h: +(r.dims.h * 1.6).toFixed(1), d: 1.6 });
          if (r.kind === 'cylinder' && r.dims.h) dims.h = clamp(+(r.dims.h).toFixed(1), 0.6, 5);
          if (r.kind === 'cone' && r.dims.h) dims.h = clamp(+(r.dims.h * dims.r).toFixed(1), 0.6, 5);
          const o = this.newSolid(r.kind, r.box.cx, r.box.cy, Math.max(r.box.w, r.box.h) * 1.15, dims, cl[0].color);
          if (H !== this) { o.srcGrp = gid; this.app.follow.placeSolid(o); }
          else { this.objects.push(o); this.setActive(o.id); }
          cl.forEach((s) => consumed.add(s.id));
          this.toast(`Recognized <b>${SOLID_KINDS[r.kind].name}</b> ${SOLID_KINDS[r.kind].zh} — ${H === this ? 'drag to rotate' : 'shown in the playground ←'}`);
          did = true;
          continue;
        }
      }
      // ---- arrows (living drawings: diagrams and launch arrows) ----
      if (this.livingOn()) {
        const used = this.findArrows(cl);
        if (used.length) {
          used.forEach((id) => consumed.add(id));
          did = true;
          cl = cl.filter((x) => !used.includes(x.id));
          if (!cl.length) continue;
        }
      }
      // ---- 2D shapes ----
      if (S.shapes && cl.length === 1) {
        if (this.trySnap(cl)) { consumed.add(cl[0].id); if (this.livingOn() && !this.isUnderline(cl[0])) cl[0].living = 'shape'; did = true; continue; }
      }
      // ---- living drawings: bigger strokes that are not writing come alive on the left ----
      if (this.livingOn()) {
        const ids = this.makeLiving(cl);
        if (ids.length) { ids.forEach((id) => consumed.add(id)); did = true; continue; }
      }
      if (manual) cl.forEach((s) => consumed.add(s.id));
    }
    // every stroke that became something remembers its drawing, so it can be read again later
    if (this.role === 'notes') for (const { gid, cl } of groups) {
      const mem = cl.filter((x) => consumed.has(x.id) && !mathIds.has(x.id) && this.objects.includes(x));
      // small strokes next to a reading (a face in a head, a door label) belong to it too
      const t = performance.now();
      for (const x of mem) { x.grp = gid; x.grpN = mem.length; x.grpT = t; }
    }
    this.pending = this.pending.filter((p) => !consumed.has(p.id));
    if (manual && !did) this.toast('Nothing recognized — try writing an equation like <i>y = x² − 3</i> or sketching a cube');
    this.changed();
  }
  // a handwritten line of arithmetic: the reader's first guess that is plain sums
  // (digits, + − × ÷ =, at most one one-letter unknown, never two letters in a row: that's a word)
  readSumLine(line) {
    let r;
    try { r = recognizeLine(line.map((s) => s.pts)); } catch { return null; }
    for (const s0 of [r.str, ...(r.alts || [])].slice(0, 4)) {
      if (!s0) continue;
      const s = s0.replace(/\*/g, '×').replace(/\s+/g, '');
      if (!/^[\d+\-−×÷/=().a-z]+$/.test(s)) continue;
      if (!/\d/.test(s) || !/[+\-−×÷/=]/.test(s) || /[a-z]{2}/.test(s)) continue;
      if (new Set(s.match(/[a-z]/g) || []).size > 1) continue;
      if (/^[+×÷/=]|[+\-−×÷/=]$/.test(s) || /[+\-−×÷/=]{2}/.test(s)) continue;
      if ((s.match(/=/g) || []).length > 1) continue;
      // a lone letter that looks like a digit, in a line of digits, is that digit (2+3=s → 2+3=5)
      const look = { s: '5', o: '0', l: '1', i: '1', z: '2', q: '9' }; // not b or g: those are real unknowns
      if (/^[^a-z]*[soliqz][^a-z]*$/.test(s) && !/\d[soliqz]|[soliqz]\d/.test(s)) {
        const d = s.replace(/[soliqz]/, (c) => look[c]);
        if (/^[\d+\-−×÷/=().]+$/.test(d)) return d.replace(/([+\-−×÷=])/g, ' $1 ').replace(/\s+/g, ' ').replace(/^ | $/g, '');
      }
      return s.replace(/([+\-−×÷=])/g, ' $1 ').replace(/\s+/g, ' ').replace(/^ | $/g, '');
    }
    return null;
  }
  // a word or two naming a drawable thing ("cat", "a rocket") — it comes alive on the left
  thingOf(text) {
    return null; // typed or written things ("cat") no longer turn into cartoons
    const t = String(text || '').trim().toLowerCase().replace(/[.!?]+$/, '').replace(/^(a|an|the|my|one)\s+/, '');
    if (!/^[a-z]+( [a-z]+)?$/.test(t)) return null;
    const th = sketchInfo(t) ? t : sketchInfo(t.replace(/e?s$/, '')) ? t.replace(/e?s$/, '') : sketchInfo(t.replace(/s$/, '')) ? t.replace(/s$/, '') : null;
    return th ? NATIVE[th] || 'qd:' + th : null;
  }
  // handwriting that was read turns into clean typed text the rest of the board can use
  flipToText(words) {
    const now = performance.now();
    const gone = new Set();
    for (const { line, w } of words) {
      const lb = unionBox(line.map((x) => bbox(x.pts)));
      const hs = line.map((x) => bbox(x.pts).h).sort((a, b) => b - a);
      const capH = Math.max(hs[0] * 0.85, lb.h * 0.7);
      const size = clamp(capH / 0.72, 14 / this.view.s, 160 / this.view.s);
      const ink = line.map((x) => ({ pts: x.pts, color: x.color, width: x.width }));
      line.forEach((x) => gone.add(x.id));
      // writing that carries on a typed line joins it ("Hi" … "there")
      const prev = this.objects.find((o) => o.type === 'text' && !o._editing && !/\n/.test(o.text) && !gone.has(o.id)
        && Math.abs((o.y + o.size * 0.62) - lb.cy) < Math.max(o.size, size) * 0.45
        && lb.minX - (o.x + (o.w || o.text.length * o.size * 0.55)) > -o.size * 0.5
        && lb.minX - (o.x + (o.w || o.text.length * o.size * 0.55)) < Math.max(o.size, size) * 2.2);
      let o;
      if (prev) {
        o = prev;
        o.text = o.text + ' ' + w.text;
        o._flip = { t: now, ink: ((o._flip && now - o._flip.t < 500) ? o._flip.ink : []).concat(ink), keep: o.text.length - w.text.length - 1 };
      } else {
        o = { type: 'text', id: uid(), x: lb.minX, y: lb.minY - size * 0.22, text: w.text, color: line[0].color || this.color, size, hand: true };
        o._flip = { t: now, ink, keep: 0 };
        this.objects.push(o);
      }
      delete o.note; delete o.noteOk;
      o.text = prettyChemLine(o.text);
      // typed letters can run wider than the handwriting: fit the width the ink took up
      const mc = this._mctx || (this._mctx = document.createElement('canvas').getContext('2d'));
      mc.font = `${o.size}px "Segoe UI", system-ui, sans-serif`;
      const tw = mc.measureText(o.text).width;
      // …and never past the edge of the page (the colour bar sits there)
      const inkW = (prev ? Math.max(lb.maxX, o.x + (o.w || 0)) - o.x : lb.w) * 1.1;
      const edge = this.role === 'notes' ? Math.max(120, this.W - 70 - this.toScreen(o.x, o.y)[0]) / this.view.s : Infinity;
      const room = Math.min(inkW, edge);
      const s0 = o.size;
      if (tw > room) { o.size *= Math.max(0.45, room / tw); if (!prev) o.y += (s0 - o.size) * 0.5; }
      // only a long line that still doesn't fit wraps, like typed notes
      if (this.role === 'notes' && tw * (o.size / s0) > edge && /\s\S+\s/.test(o.text)) o.wrap = edge;
      const th = this.thingOf(o.text);
      if (th) o.thing = th; else delete o.thing;
      this.lastText = o;
      this.flipped = (this.flipped || []).concat(o);
    }
    this.page.objects = this.objects.filter((x) => !gone.has(x.id));
    anim.kick(700);
    // the new lines are read like typed ones: worked steps, chemistry, the playground
    const done = this.flipped; this.flipped = null;
    setTimeout(() => {
      for (const o of new Set(done)) {
        if (!this.objects.includes(o)) continue;
        this.stepCheck(o, true);
        if (this.role === 'notes') this.app.follow.onText(o, this, false);
      }
      this.changed();
    }, 0);
  }
  // a cluster shaped like a letter or two of handwriting (not a big drawing)
  letterLike(cl) {
    if (!cl.length || cl.length > 8) return false;
    const B = unionBox(cl.map((x) => bbox(x.pts)));
    const h = B.h * this.view.s;
    if (h < 14 || h > 420) return false;
    if (B.w > B.h * 2.6) return false;
    return cl.every((x) => { const b = bbox(x.pts); return b.h <= B.h * 1.05 && b.w <= B.h * 1.6; });
  }
  // one or more lines of handwriting: every stroke is about letter-sized for its line
  writingLike(cl) {
    if (cl.length < 2 || cl.length > 60) return false;
    const lines = splitLines(cl.map((s) => s.pts)).map((idx) => idx.map((i) => cl[i]));
    return lines.every((line) => {
      const B = unionBox(line.map((x) => bbox(x.pts)));
      const h = B.h * this.view.s;
      if (h < 14 || h > 300) return false;
      return line.every((x) => { const b = bbox(x.pts); return b.h <= B.h * 1.05 && b.w <= B.h * 1.6; });
    });
  }
  // boards without the handwriting reader (the playground, one-board layouts): letters written
  // side by side must not be read as a 3D sketch. A solid's strokes overlap (front and back faces,
  // top and bottom rims); a word's strokes sit next to each other along a line.
  inkIsWriting(cl) {
    if (cl.length < 3) return false;
    if (splitLines(cl.map((s) => s.pts)).length >= 2 && this.writingLike(cl)) return true;
    const B = unionBox(cl.map((x) => bbox(x.pts)));
    if (B.w < 1.3 * B.h) return false;
    const sumW = cl.reduce((t, x) => t + bbox(x.pts).w, 0);
    return sumW < 1.5 * B.w;
  }
  livingOn() { return this.role === 'notes' && this.app.layout === 'notes' && this.app.settings.living !== false && !!this.app.living; }
  // a straight line drawn just under writing is an underline, not a ramp
  isUnderline(s) {
    if (s.shape !== 'line') return false;
    const a = s.pts[0], z = s.pts[s.pts.length - 1];
    if (Math.abs(z[1] - a[1]) > 0.15 * Math.abs(z[0] - a[0])) return false;
    const x0 = Math.min(a[0], z[0]), x1 = Math.max(a[0], z[0]), y = (a[1] + z[1]) / 2, reach = 46 / this.view.s;
    return this.objects.some((o) => {
      if (o === s) return false;
      if (o.type === 'text') {
        const w = (o.text.split('\n').reduce((m, l) => Math.max(m, l.length), 0)) * o.size * 0.55, h = o.size * 1.3 * o.text.split('\n').length;
        return o.x < x1 && o.x + w > x0 && y > o.y && y - (o.y + h) < reach;
      }
      if (o.type === 'stroke' && !o.living) {
        const b = bbox(o.pts);
        return Math.max(b.w, b.h) * this.view.s < 60 && b.minX < x1 && b.maxX > x0 && y > b.cy && y - b.maxY < reach;
      }
      return false;
    });
  }
  // arrows: a shaft with a small V head at one end (two strokes), or drawn in one go
  findArrows(cl) {
    const used = [];
    const vs = this.view.s;
    const sizeOf = (x) => { const b = bbox(x.pts); return Math.max(b.w, b.h) * vs; };
    let saved = false;
    const save = () => { if (!saved) { this.checkpoint(); saved = true; } };
    for (const sh of cl) {
      if (sh.living || sh.hl || used.includes(sh.id)) continue;
      const L = pathLength(sh.pts) * vs;
      if (L < 50) continue;
      const a = sh.pts[0], z = sh.pts[sh.pts.length - 1];
      // a shaft is an open stroke: a closed box or ring with a roof or hat on it is not an arrow
      if (dist(a, z) * vs < Math.max(24, sizeOf(sh) * 0.2)) continue;
      // and the head is small beside it (a roof as wide as the box is no arrowhead)
      for (const h of cl) {
        if (h === sh || h.living || h.hl || used.includes(h.id)) continue;
        const hs = sizeOf(h);
        if (hs < 6 || hs > Math.max(44, L * 0.45) || hs > sizeOf(sh) * 0.7) continue;
        const v = rdp(h.pts, Math.max(2, hs * 0.18) / vs);
        if (v.length !== 3) continue;
        const [p0, ap, p2] = v;
        const u1 = [p0[0] - ap[0], p0[1] - ap[1]], u2 = [p2[0] - ap[0], p2[1] - ap[1]];
        const ang = Math.acos(Math.max(-1, Math.min(1, (u1[0] * u2[0] + u1[1] * u2[1]) / ((Math.hypot(...u1) * Math.hypot(...u2)) || 1)))) * 180 / Math.PI;
        if (ang < 15 || ang > 135) continue;
        const near = Math.max(16, hs * 0.9) / vs;
        const dEnd = dist(ap, z), dStart = dist(ap, a);
        const end = dEnd < near && dEnd <= dStart ? 'end' : dStart < near ? 'start' : null;
        if (!end) continue;
        save();
        sh.living = 'arrow'; sh.arrowHead = end; delete sh.arrowTip; delete sh.shape;
        h.living = 'head'; h.arrowOf = sh.id;
        used.push(sh.id, h.id);
        break;
      }
    }
    for (const sh of cl) {
      if (sh.living || sh.hl || used.includes(sh.id)) continue;
      const pts = sh.pts;
      if (pathLength(pts) * vs < 60 || pts.length < 8) continue;
      // the tip is the point farthest from where the pen started
      let ti = 0, far = -1;
      for (let i = 0; i < pts.length; i++) { const d = dist(pts[i], pts[0]); if (d > far) { far = d; ti = i; } }
      // the pen may come back to the tip between barbs: the shaft ends the first time it gets there
      const tipR = Math.max(8 / vs, far * 0.05);
      for (let i = 0; i < ti; i++) if (dist(pts[i], pts[ti]) < tipR) { ti = i; break; }
      if (ti > pts.length - 4 || ti < 3) continue;
      const shaftL = pathLength(pts.slice(0, ti + 1)), tail = pts.slice(ti), tailL = pathLength(tail);
      const reach = Math.max(...tail.map((p) => dist(p, pts[ti])));
      if (tailL < shaftL * 0.12 || reach > shaftL * 0.45 || reach * vs < 7) continue;
      // the barbs point back toward the start
      const back = pts[Math.max(0, ti - Math.max(2, Math.round(ti * 0.15)))];
      const dir = [pts[ti][0] - back[0], pts[ti][1] - back[1]];
      const fp = tail.reduce((m, p) => (dist(p, pts[ti]) > dist(m, pts[ti]) ? p : m), tail[0]);
      if ((fp[0] - pts[ti][0]) * dir[0] + (fp[1] - pts[ti][1]) * dir[1] >= 0) continue;
      save();
      sh.living = 'arrow'; sh.arrowTip = ti; delete sh.arrowHead; delete sh.shape;
      used.push(sh.id);
    }
    if (used.length) this.dirty();
    return used;
  }
  // strokes in a cluster that look like drawings (not handwriting) become living drawings
  makeLiving(cl) {
    const out = [];
    let saved = false;
    for (const s of cl) {
      if (s.hl || s.living) continue;
      const b = bbox(s.pts);
      const size = Math.max(b.w, b.h) * this.view.s;
      if (size < 34) continue; // letters and digits stay notes
      let r = snapShape(s.pts, { open: true });
      if (r && r.open && size < 90) r = null; // a small open arc is the letter c
      // small closed shapes (wheels, balls) count; small open strokes are writing
      if (r && r.kind === 'line' ? size < 60 : !r && size < 90) continue;
      if (r) {
        if (!saved) { this.checkpoint(); saved = true; }
        if (!s.raw) s.raw = s.pts;
        s.pts = r.pts; s.shape = r.kind;
        if (this.isUnderline(s)) continue;
        s.living = 'shape';
      } else if (size >= 90) s.living = 'free';
      else continue;
      out.push(s.id);
    }
    if (out.length) this.dirty();
    return out;
  }
  // A highlighter swipe over words (typed or handwritten) becomes a neat bar that covers
  // exactly those words: straightened, centred on the line, as tall as the letters.
  snapHighlight(s) {
    const hb = bbox(s.pts);
    const th = s.width * 4; // drawn thickness
    if (hb.w < th * 1.2 || hb.h > Math.max(th * 2.2, hb.w * 0.6)) return false; // not a sideways swipe
    const band = { minY: hb.minY - th / 2, maxY: hb.maxY + th / 2, cy: hb.cy };
    const words = []; // { minX, maxX, minY, maxY }
    // typed text: each word's box, measured in world units
    const mc = this._mctx || (this._mctx = document.createElement('canvas').getContext('2d'));
    for (const o of this.objects) {
      if (o.type !== 'text' || !o.text) continue;
      mc.font = `${o.size}px "Segoe UI", system-ui, sans-serif`;
      let lines = o.text.split('\n');
      if (o.wrap) lines = lines.flatMap((para) => {
        const out = []; let cur = '';
        for (const w of para.split(/(?<=\s)/)) { if (cur && mc.measureText(cur + w).width > o.wrap) { out.push(cur.trimEnd()); cur = w.trimStart(); } else cur += w; }
        out.push(cur); return out;
      });
      lines.forEach((l, i) => {
        const y0 = o.y + i * o.size * 1.25 + o.size * 0.12, y1 = y0 + o.size * 1.0;
        let x = o.x;
        for (const tok of l.split(/(\s+)/)) {
          const w = mc.measureText(tok).width;
          if (tok.trim()) words.push({ minX: x, maxX: x + w, minY: y0, maxY: y1, text: tok });
          x += w;
        }
      });
    }
    // handwriting: ink strokes grouped into words by the gaps between them
    const ink = this.objects.filter((o) => o.type === 'stroke' && !o.hl && o !== s && o.pts.length > 1).map((o) => ({ ...bbox(o.pts), ids: [o.id] }))
      .filter((b) => { const ov = Math.min(b.maxY, band.maxY) - Math.max(b.minY, band.minY); return ov > 0.35 * Math.max(b.h, 1) && b.h < (band.maxY - band.minY) * 4 && b.maxX > hb.minX - th * 3 && b.minX < hb.maxX + th * 3; })
      .sort((a, b) => a.minX - b.minX);
    if (ink.length) {
      const H = median(ink.map((b) => b.h)) || th;
      let cur = { ...ink[0], ids: [...ink[0].ids] };
      for (const b of ink.slice(1)) {
        if (b.minX - cur.maxX > H * 0.5) { words.push(cur); cur = { ...b, ids: [...b.ids] }; }
        else { cur.ids.push(...b.ids); cur.minX = Math.min(cur.minX, b.minX); cur.maxX = Math.max(cur.maxX, b.maxX); cur.minY = Math.min(cur.minY, b.minY); cur.maxY = Math.max(cur.maxY, b.maxY); }
      }
      words.push(cur);
    }
    // words the swipe actually covers: on its line, and mostly crossed by it
    const hit = words.filter((w) => {
      const vov = Math.min(w.maxY, band.maxY) - Math.max(w.minY, band.minY);
      if (vov < 0.3 * (w.maxY - w.minY)) return false;
      const ov = Math.min(w.maxX, hb.maxX) - Math.max(w.minX, hb.minX);
      return ov > 0.35 * (w.maxX - w.minX);
    });
    if (!hit.length) return false;
    // keep only the line nearest the swipe
    const cy = (w) => (w.minY + w.maxY) / 2;
    const ref = hit.reduce((a, b) => (Math.abs(cy(b) - band.cy) < Math.abs(cy(a) - band.cy) ? b : a));
    const line = hit.filter((w) => Math.abs(cy(w) - cy(ref)) < (ref.maxY - ref.minY) * 0.6);
    const U = unionBox(line.map((w) => box(w.minX, w.minY, w.maxX, w.maxY)));
    const pad = U.h * 0.15;
    s.raw = s.raw || s.pts;
    s.pts = [[U.minX - pad, U.cy], [U.maxX + pad, U.cy]];
    s.width = (U.h + pad * 2) / 4;
    s.hlSnap = true;
    return true;
  }
  trySnap(cl) {
    const s = cl[0];
    const b = bbox(s.pts);
    if (Math.max(b.w, b.h) * this.view.s < 70) return false;
    const big = Math.max(b.w, b.h) * this.view.s >= 90;
    let r = snapShape(s.pts, { open: big });
    // a smaller one still forgives tails and wobble when it is clearly a box or a triangle (corners, straight sides);
    // only round ones wait for the bigger size, so an O or a D written large is not snapped
    if (!r && !big) { const q = snapShape(s.pts, { open: true }); if (q && ['square', 'rectangle', 'triangle', 'quadrilateral', 'polygon', 'star'].includes(q.kind)) r = q; }
    if (!r) return false;
    this.checkpoint();
    if (this.role === 'notes' && !s.raw) s.raw = s.pts;
    s.pts = r.pts;
    s.shape = r.kind;
    this.dirty();
    return true;
  }
  tryMath(cl, manual) {
    const tags = this.objects.filter((o) => o.type === 'tag');
    const lines = splitLines(cl.map((s) => s.pts)).map((idx) => idx.map((i) => cl[i]));
    const results = [];
    for (let line of lines) {
      let lb = unionBox(line.map((s) => bbox(s.pts)));
      // extend an existing recognized line (user paused mid-equation)
      let tag = tags.find((t) => {
        const strokes = t.strokeIds.map((id) => this.find(id)).filter(Boolean);
        if (!strokes.length) return false;
        const tb = unionBox(strokes.map((s) => bbox(s.pts)));
        const ov = Math.min(tb.maxY, lb.maxY) - Math.max(tb.minY, lb.minY);
        const gap = Math.max(lb.minX - tb.maxX, tb.minX - lb.maxX);
        return ov > 0.4 * Math.min(tb.h, lb.h) && gap < Math.max(tb.h, lb.h) * 2.2;
      });
      if (tag) {
        const extra = tag.strokeIds.map((id) => this.find(id)).filter(Boolean);
        line = extra.concat(line.filter((s) => !tag.strokeIds.includes(s.id)));
        lb = unionBox(line.map((s) => bbox(s.pts)));
      }
      const r = recognizeLine(line.map((s) => s.pts));
      const ok = r.eq && r.eq.ok && r.str.includes('=') && /[xy]/.test(r.str);
      if (!ok) continue;
      results.push({ line, lb, r, tag });
    }
    if (!results.length) return null;
    const H = this.host;
    this.checkpoint();
    if (H !== this) { H.checkpoint(); this.markPaired(); }
    const consumed = [];
    for (const { line, lb, r, tag } of results) {
      let g = tag && H.find(tag.graphId);
      if (!g) g = H.linkedGraph(lb);
      let curve;
      if (tag) {
        curve = g.curves.find((c) => c.id === tag.curveId);
        if (curve) { curve.src = r.eq.text; syncParams(g); }
      }
      if (!curve) curve = addCurve(g, r.eq.text);
      if (!curve) continue;
      const strokeIds = line.map((s) => s.id);
      if (tag) {
        Object.assign(tag, { strokeIds, curveId: curve.id, graphId: g.id, src: r.eq.text, label: r.eq.label, alts: r.alts, color: curve.color, x: lb.maxX + 14 / this.view.s, y: lb.cy });
      } else {
        this.objects.push({ type: 'tag', id: uid(), x: lb.maxX + 14 / this.view.s, y: lb.cy, strokeIds, graphId: g.id, curveId: curve.id, src: r.eq.text, label: r.eq.label, alts: r.alts, color: curve.color });
      }
      consumed.push(...strokeIds);
      if (H === this) this.setActive(g.id);
      else this.app.follow.focus(g);
      this.toast(`Plotted <i>${r.eq.html}</i>`);
    }
    if (H !== this) H.changed();
    return consumed;
  }
  linkedGraph(lb) {
    // reuse the most recent graph on this page, else create one beside the writing
    const graphs = this.objects.filter((o) => o.type === 'graph');
    if (graphs.length) return graphs[graphs.length - 1];
    if (this.role === 'playground') {
      const g = { ...newGraph(0, 0, 400, 300), id: uid() };
      this.objects.unshift(g);
      this.app.follow.arrange();
      return g;
    }
    const s = this.view.s;
    const w = Math.min(520, this.W * 0.45) / s, h = w * 0.72;
    const [vx0] = this.toWorld(0, 0), [vx1] = this.toWorld(this.W, 0);
    let x = lb.minX - 30 / s - w;
    if (x < vx0 + 10 / s) x = lb.maxX + 160 / s;
    if (x + w > vx1) x = Math.max(vx0 + 10 / s, lb.minX - w - 30 / s);
    const y = lb.cy - h * 0.4;
    const g = { ...newGraph(x, y, w, h), id: uid() };
    this.objects.unshift(g); // behind ink
    return g;
  }
  newSolid(kind, x, y, size, dims, color) {
    return {
      type: 'solid', id: uid(), kind, dims: dims || defaultDims(kind), x, y, size,
      q: DEFAULT_Q.slice(), color: color || '#ffffff', labels: false, style: 'wire', split: false,
      section: { on: false, az: 0.8, el: 0.6, d: 0.5 }, unfold: { t: 0, target: 0 }, spin: false, inscribed: false,
      _born: (anim.kick(900), performance.now()),
    };
  }
  insertSolid(kind) {
    this.checkpoint();
    const [x, y] = this.toWorld(this.W / 2, this.H / 2);
    const o = this.newSolid(kind, x, y, 300 / this.view.s, null, this.color);
    this.objects.push(o);
    this.setActive(o.id);
    if (this.tool !== 'select') this.setTool('smart');
    this.changed();
  }
  insertGraph(src) {
    this.checkpoint();
    const w = Math.min(560, this.W * 0.55) / this.view.s, h = w * 0.7;
    const [cx, cy] = this.toWorld(this.W / 2, this.H / 2);
    const g = { ...newGraph(cx - w / 2, cy - h / 2, w, h), id: uid() };
    if (src) addCurve(g, src);
    this.objects.push(g);
    this.setActive(g.id);
    this.changed();
    return g;
  }

  // ---------- object interaction ----------
  startInteract(o, X, Y, wx, wy, e) {
    this.mode = 'interact';
    this.inter = { o, X0: X, Y0: Y, moved: false, kind: null, saved: false };
    if (o.type === 'text') { const mh = this.mathHitAt(o, wx, wy); if (mh) { this.inter.kind = 'mathgrab'; this.inter.mh = mh; this.dirty(); return; } }
    if (o.type === 'tag' || o.type === 'text') { this.inter.kind = 'click'; return; }
    if (o.type === 'quantum' || o.type === 'chem') {
      const [sx, sy, sw, sh] = this.screenRect(o);
      const r = (o.type === 'chem' ? chemPress : quantumPress)(o, X - sx, Y - sy, sw, sh);
      this.inter.kind = r === 'drag' ? 'qdrag' : r ? 'qdone' : 'move';
      this.dirty();
      return;
    }
    this.setActive(o.id);
    if (o.type === 'solid') {
      if (this.ptsFor === o.id && this.tapEdge(o, X, Y)) { this.inter.kind = 'tap'; return; }
      if (o._handle && Math.hypot(X - o._handle[0], Y - o._handle[1]) < 16) this.inter.kind = 'section';
      else if (e.shiftKey) this.inter.kind = 'move';
      else this.inter.kind = 'rotate';
      o.spin = false;
    } else if (o.type === 'graph') {
      this.inter.kind = e.shiftKey ? 'move' : 'gpan';
      const [sx, sy, sw, sh] = this.screenRect(o);
      if (X > sx + sw - 18 && Y > sy + sh - 18) this.inter.kind = 'gresize';
    }
  }
  // points mode: a tap near an edge drops a point there; three points define the cutting plane
  tapEdge(o, X, Y) {
    const proj = o._proj, g = this.geom(o), P = g.P;
    if (!proj || P.smooth) return false;
    const V = P.V, pv = V.map(proj);
    let best = null;
    const seen = new Set();
    for (const f of P.F) for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], k = a < b ? a + ',' + b : b + ',' + a;
      if (seen.has(k)) continue; seen.add(k);
      const A = pv[a], B = pv[b], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1;
      let t = Math.max(0, Math.min(1, ((X - A.x) * dx + (Y - A.y) * dy) / L2));
      const d = Math.hypot(A.x + dx * t - X, A.y + dy * t - Y);
      if (d < 14 && (!best || d < best.d)) best = { d, a, b, t };
    }
    if (!best) return false;
    // snap to vertices, midpoints and thirds: the points textbook problems use
    for (const s of [0, 1 / 3, 0.5, 2 / 3, 1]) if (Math.abs(best.t - s) < 0.06) { best.t = s; break; }
    const pt = V[best.a].map((c, i) => c + (V[best.b][i] - c) * best.t);
    this.checkpoint();
    if (!o.secPts || o.secPts.length >= 3) o.secPts = [];
    if (o.secPts.some((q) => Math.hypot(q[0] - pt[0], q[1] - pt[1], q[2] - pt[2]) < 1e-6)) return true;
    o.secPts.push(pt);
    if (o.secPts.length === 3) {
      const [p1, p2, p3] = o.secPts;
      const u = p2.map((c, i) => c - p1[i]), w = p3.map((c, i) => c - p1[i]);
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const L = Math.hypot(...n);
      if (L < 1e-9) { o.secPts.pop(); this.toast('Those points are in a line — pick a point off that line'); return true; }
      n = n.map((c) => c / L);
      const el = Math.asin(Math.max(-1, Math.min(1, n[1]))), az = Math.atan2(n[2], n[0]);
      const d = n[0] * p1[0] + n[1] * p1[1] + n[2] * p1[2];
      let lo = Infinity, hi = -Infinity;
      for (const v of V) { const q = n[0] * v[0] + n[1] * v[1] + n[2] * v[2]; lo = Math.min(lo, q); hi = Math.max(hi, q); }
      Object.assign(o.section, { on: true, az, el, d: hi - lo > 1e-9 ? (d - lo) / (hi - lo) : 0.5 });
      o.split = false; o.unfold.target = 0;
      o._secOnAt = 0; // replay the slide-out
      // like the video: no settings panel, just the section and its true shape beside the solid
      this.panelMode = null;
      if (this.role === 'playground') { this.wantPanel = 'none'; this.app.follow.arrange(o); return true; }
      this.refreshPanels(o);
    }
    this.syncSolidBar(o);
    this.dirty(); this.changed();
    return true;
  }
  updateInteract(X, Y, lx, ly, wx, wy) {
    const it = this.inter;
    const o = it.o;
    if (it.kind === 'mathgrab') return this.updateMath(it, X, Y, wx, wy);
    if (!it.moved && Math.hypot(X - it.X0, Y - it.Y0) < 3) return;
    if (!it.saved && it.kind !== 'rotate' && it.kind !== 'gpan' && it.kind !== 'click') { this.checkpoint(); it.saved = true; }
    it.moved = true;
    const dx = X - lx, dy = Y - ly;
    switch (it.kind) {
      case 'rotate': {
        const len = Math.hypot(dx, dy);
        if (len > 0) o.q = quat.normalize(quat.mul(quat.axis([dy, dx, 0], len * 0.011), o.q));
        o._vel = [dx, dy];
        break;
      }
      case 'section': {
        o.secPts = [];
        const n = o._normalScreen || [0, -1];
        const L = Math.hypot(...n) || 1;
        const along = (dx * n[0] + dy * n[1]) / L;
        const g = this.geom(o);
        const sec = sectionState(g.P, o.section);
        const units = (along / L) * (g.norm * 0.35);
        o.section.d = clamp(o.section.d + units / ((sec.hi - sec.lo) || 1), 0.001, 0.999);
        this.refreshPanels(o);
        break;
      }
      case 'move': o.x += dx / this.view.s; o.y += dy / this.view.s; break;
      case 'qdrag': { const [sx, sy, sw, sh] = this.screenRect(o); (o.type === 'chem' ? chemDrag : quantumDrag)(o, X - sx, Y - sy, sw, sh); break; }
      case 'gpan': {
        const ppu = ppuOf(o, o.w) * this.view.s;
        o.view.cx -= dx / ppu; o.view.cy += dy / ppu;
        if (!o.view.ppu) o.view.ppu = ppuOf(o, o.w);
        break;
      }
      case 'gresize': o.w = Math.max(160 / this.view.s, o.w + dx / this.view.s); o.h = Math.max(120 / this.view.s, o.h + dy / this.view.s); break;
    }
    this.dirty();
  }
  endInteract() {
    const it = this.inter;
    this.inter = null;
    if (!it) return;
    if (it.kind === 'mathgrab') return this.endMath(it);
    if (it.kind === 'qdrag') (it.o.type === 'chem' ? chemRelease : quantumRelease)(it.o);
    if (it.kind === 'click' && !it.moved) {
      if (it.o.type === 'tag') this.editTag(it.o);
      else if (it.o.type === 'text') this.editText(it.o);
      return;
    }
    if (it.kind === 'rotate' && it.o._vel && Math.hypot(...it.o._vel) > 6) {
      // fling → keep spinning briefly
      it.o._fling = { v: it.o._vel.slice(), life: 1 };
      this.anim.add(it.o.id);
    }
    this.changed();
  }
  step(dt) {
    for (const id of [...this.anim]) {
      const o = this.find(id);
      if (!o) { this.anim.delete(id); continue; }
      let live = false;
      if (o.type === 'solid') {
        if (o.spin) { o.q = quat.normalize(quat.mul(quat.axis([0, 1, 0], dt * 0.8), o.q)); live = true; }
        if (o._fling) {
          const f = o._fling;
          const len = Math.hypot(...f.v) * f.life;
          if (len > 0.2) o.q = quat.normalize(quat.mul(quat.axis([f.v[1], f.v[0], 0], len * 0.011), o.q));
          f.life *= Math.pow(0.04, dt);
          if (f.life < 0.02) delete o._fling; else live = true;
        }
        const u = o.unfold;
        if (u && Math.abs(u.t - u.target) > 0.001) {
          u.t += Math.sign(u.target - u.t) * Math.min(Math.abs(u.target - u.t), dt / 1.6);
          live = true;
        }
      }
      if (o.type === 'graph') {
        for (const p of Object.values(o.params)) {
          if (!p.play) continue;
          p.v += p.dir * (p.max - p.min) * dt * 0.18;
          if (p.v > p.max) { p.v = p.max; p.dir = -1; }
          if (p.v < p.min) { p.v = p.min; p.dir = 1; }
          live = true;
        }
        if (live) this.refreshPanels(o, true);
      }
      if (!live) { this.anim.delete(id); this.app.changed(this); }
    }
  }

  // ---------- movable math ----------
  mathCtx(o) {
    const c = this._mathCtx || (this._mathCtx = document.createElement('canvas').getContext('2d'));
    c.font = `${o.size}px "Segoe UI", system-ui, sans-serif`;
    return c;
  }
  mathX(o, i) { return o.x + this.mathCtx(o).measureText(o.text.slice(0, i)).width; }
  mathIndexAt(o, wx) {
    const c = this.mathCtx(o), d = wx - o.x, t = o.text;
    if (d < 0) return -1;
    let a = 0;
    for (let i = 0; i < t.length; i++) { const b = c.measureText(t.slice(0, i + 1)).width; if (d >= a && d < b) return i; a = b; }
    return t.length;
  }
  // a press on a number or a term of a typed math line
  mathHitAt(o, wx, wy) {
    if (o.type !== 'text' || !o.text || o.text.includes('\n') || o._editing) return null;
    if ((o.h || o.size) > o.size * 1.4) return null; // wrapped onto several lines
    if (wy < o.y - o.size * 0.1 || wy > o.y + o.size * 1.3) return null;
    const idx = this.mathIndexAt(o, wx);
    if (idx < 0 || idx >= o.text.length) return null;
    const ch = chemCoefAt(o.text, idx);
    if (ch) return { idx, num: ch, P: null, grab: null, chem: true };
    const P = parseLine(o.text);
    if (!P && !/[=<>≤≥^*/×÷|⟩]|\d\s*[+−-]\s*\d/.test(o.text)) return null; // prose that merely contains a number
    const num = numbersIn(o.text).find((n) => idx >= n.start && idx < n.end) || null;
    const grab = P ? hitTerm(P, idx) : null;
    if (!num && !grab) return null;
    return { idx, num, P, grab };
  }
  updateMath(it, X, Y, wx, wy) {
    const o = it.o, mh = it.mh;
    const dx = X - it.X0, dy = Y - it.Y0;
    if (!it.mode) {
      if (Math.hypot(dx, dy) < 5) return;
      it.moved = true;
      const vertical = Math.abs(dy) > Math.abs(dx) * 1.2;
      if (mh.num && (vertical || !mh.grab)) it.mode = 'scrub';
      else if (mh.grab) it.mode = 'move';
      else return;
      if (it.mode === 'scrub') {
        this.checkpoint();
        const P = this.app.playground;
        if (this.role === 'notes' && P) { P.checkpoint(); this.markPaired(); }
        it.text0 = o.text;
        delete o.note;
      }
    }
    if (it.mode === 'scrub' && mh.chem) {
      // a coefficient in a reaction: whole numbers from 1 up (1 is written as nothing)
      const n = mh.num, t0 = it.text0;
      const v = Math.max(1, Math.min(99, n.v + Math.round(-dy / 9)));
      const s = v > 1 ? String(v) : '';
      o.text = t0.slice(0, n.start) + s + t0.slice(n.end);
      it.badge = { v, start: n.start, end: n.he - (n.end - n.start) + s.length };
      if (this.role === 'notes') this.app.follow.liveText(o);
      this.dirty();
      return;
    }
    if (it.mode === 'scrub') {
      const n = mh.num, t0 = it.text0;
      const step = n.dec ? Math.pow(10, -n.dec) : 1;
      let k = n.start - 1;
      while (k >= 0 && t0[k] === ' ') k--;
      const opAt = k >= 0 && /[+\-−]/.test(t0[k]) ? k : -1;
      let j = opAt - 1;
      while (j >= 0 && t0[j] === ' ') j--;
      const binary = opAt >= 0 && j >= 0 && !/[=(^*/×÷]/.test(t0[j]);
      const v0 = (opAt >= 0 && t0[opAt] !== '+' ? -1 : 1) * parseFloat(n.txt);
      const v = +(v0 + Math.round(-dy / 7) * step).toFixed(n.dec);
      const mag = Math.abs(v).toFixed(n.dec);
      const head = opAt >= 0
        ? t0.slice(0, opAt) + (binary ? (v < 0 ? '-' : '+') : v < 0 ? '-' : '') + t0.slice(opAt + 1, n.start)
        : t0.slice(0, n.start) + (v < 0 ? '-' : '');
      o.text = head + mag + t0.slice(n.end);
      it.badge = { v, start: head.length, end: head.length + mag.length };
      if (this.role === 'notes') this.app.follow.liveText(o);
      this.dirty();
      return;
    }
    it.at = [wx, wy];
    it.drop = this.mathDropAt(it, wx, wy);
    this.dirty();
  }
  mathDropAt(it, wx, wy) {
    const o = it.o, P = it.mh.P, g = it.mh.grab;
    if (Math.abs(wy - (o.y + o.size * 0.6)) > o.size * 2.6) return null; // dragged away: cancel
    const eqX = (this.mathX(o, P.eq) + this.mathX(o, P.eq + 1)) / 2;
    const side = wx < eqX ? 0 : 1;
    const idx = this.mathIndexAt(o, wx);
    if (g.part === 'term' && side === g.side) {
      for (const t of P.sides[side]) if (t !== g.term && idx >= t.start && idx < t.end) return { side, onTerm: t };
    }
    let best = null, bd = Infinity;
    for (const sl of dropSlots(P)) {
      if (sl.side !== side) continue;
      const sx = this.mathX(o, sl.at) + (sl.end ? o.size * 0.25 : -o.size * 0.25);
      const d = Math.abs(wx - sx);
      if (d < bd) { bd = d; best = { side, k: sl.k, x: sx }; }
    }
    return best;
  }
  endMath(it) {
    const o = it.o, notes = this.role === 'notes';
    if (!it.mode) { this.editText(o); return; }
    if (it.mode === 'scrub') {
      delete o.note; delete o.noteOk;
      this.stepCheck(o, false);
      if (notes && !this.app.follow.liveText(o)) this.app.follow.onText(o, this);
      this.changed();
      return;
    }
    const d = it.drop;
    if (!d) { this.dirty(); return; }
    const P = it.mh.P;
    const res = applyMove(P, it.mh.grab, d);
    if (!res.ok) { if (res.why) this.toast(res.why); this.dirty(); return; }
    this.checkpoint();
    if (!res.newLine) {
      o.text = o.text.slice(0, P.off) + res.text;
      o.note = res.note; o.noteOk = true;
      if (notes) this.app.follow.onText(o, this);
    } else {
      const n = this.insertStep(o, res.text, res.note);
      if (notes) this.app.follow.onText(n, this);
    }
    this.changed();
  }
  // a new worked step goes right under its line, "=" under "=", and pushes what follows down
  insertStep(o, text, note) {
    const lh = o.size * 1.6;
    const below = o.y + o.size * 0.6;
    for (const x of this.objects) {
      if (x === o) continue;
      if (x.type === 'text' && x.y > below) x.y += lh;
      else if (x.type === 'tag' && x.y > below + o.size) x.y += lh;
      else if (x.type === 'stroke' && bbox(x.pts).minY > below + o.size * 0.4) x.pts = x.pts.map(([a, b, ...r]) => [a, b + lh, ...r]);
    }
    const n = { type: 'text', id: uid(), x: o.x, y: o.y + lh, text, color: o.color, size: o.size, note, noteOk: true };
    if (o.wrap) n.wrap = o.wrap;
    const P = parseLine(o.text), Q = parseLine(text);
    if (P && Q) n.x = this.mathX(o, P.eq) - this.mathCtx(n).measureText(text.slice(0, Q.eq)).width;
    this.objects.push(n);
    this.lastText = n;
    return n;
  }
  // a line typed under an equation is checked against it, and lined up on its "="
  stepCheck(o, align) {
    if (o.type !== 'text' || !o.text || o.text.includes('\n')) return;
    if (this.role === 'notes') {
      const c = chemNote(o.text);
      if (c) { o.note = c.note; o.noteOk = c.ok; return; }
      // a sum with its answer: "7 + 5 = 12" gets a tick, a wrong one gets the right answer
      const sm = sumNote(o.text);
      if (sm) { o.note = sm.note; o.noteOk = sm.ok; return; }
    }
    const Q = parseLine(o.text);
    if (!Q) return;
    const prev = this.objects.filter((x) => x !== o && x.type === 'text' && x.text && !x.text.includes('\n') && x.y < o.y - o.size * 0.3 && x.y > o.y - o.size * 4.5 && parseLine(x.text))
      .sort((a, b) => b.y - a.y)[0];
    if (!prev) return;
    const P = parseLine(prev.text);
    const r = checkStep(prev.text.slice(P.off), o.text.slice(Q.off));
    if (!r) return;
    o.note = r.note; o.noteOk = r.ok;
    if (align) o.x = this.mathX(prev, P.eq) - this.mathCtx(o).measureText(o.text.slice(0, Q.eq)).width;
  }
  drawMathDrag() {
    const it = this.inter, o = it.o, mh = it.mh, ctx = this.ctx;
    const s = this.view.s;
    const box = (i0, i1, col, fill) => {
      const [x0, y0] = this.toScreen(this.mathX(o, i0), o.y);
      const [x1] = this.toScreen(this.mathX(o, i1), o.y);
      ctx.beginPath(); ctx.roundRect(x0 - 3, y0 - 2, x1 - x0 + 6, o.size * s * 1.25 + 4, 6);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (col) { ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke(); }
    };
    if (it.mode === 'scrub' && it.badge) {
      box(it.badge.start, it.badge.end, '#4aa3ff', 'rgba(74,163,255,0.18)');
      const [bx, by] = this.toScreen(this.mathX(o, it.badge.start), o.y);
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#4aa3ff'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText('↕ drag to change', bx, by - 4);
      return;
    }
    if (!mh.grab) {
      if (mh.num) box(mh.num.hs ?? mh.num.start, mh.num.he ?? mh.num.end, 'rgba(74,163,255,0.8)');
      return;
    }
    const g = mh.grab, P = mh.P;
    const r = g.part === 'coef' ? g.term.coefRange : g.part === 'den' ? g.term.denRange : [g.term.signAt >= 0 ? g.term.signAt : g.term.start, g.term.end];
    box(r[0], r[1], '#ffd23f', 'rgba(255,210,63,0.16)');
    if (it.mode !== 'move') return;
    // drop places
    for (const sl of dropSlots(P)) {
      const sx = this.mathX(o, sl.at) + (sl.end ? o.size * 0.25 : -o.size * 0.25);
      const [X, Y] = this.toScreen(sx, o.y);
      const on = it.drop && !it.drop.onTerm && it.drop.side === sl.side && it.drop.k === sl.k;
      ctx.strokeStyle = on ? '#3ddc97' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = on ? 3 : 1.5;
      ctx.beginPath(); ctx.moveTo(X, Y - 2); ctx.lineTo(X, Y + o.size * s * 1.25 + 2); ctx.stroke();
    }
    if (it.drop && it.drop.onTerm) {
      const t = it.drop.onTerm, like = g.part === 'term' && !t.opaque && !g.term.opaque && t.vars === g.term.vars;
      box(t.signAt >= 0 ? t.signAt : t.start, t.end, like ? '#3ddc97' : '#ff9f43', like ? 'rgba(61,220,151,0.15)' : 'rgba(255,159,67,0.15)');
    }
    // the "=" lights up when the piece is about to cross it
    const across = it.drop && it.drop.side !== g.side;
    if (across) box(P.eq, P.eq + 1, '#c08bff', 'rgba(192,139,255,0.25)');
    if (it.at) {
      const [X, Y] = this.toScreen(it.at[0], it.at[1]);
      const piece = o.text.slice(r[0], r[1]).trim();
      const what = g.part === 'coef' ? (across ? `÷${piece}` : piece) : g.part === 'den' ? (across ? `×${piece}` : piece) : across ? (piece.startsWith('-') ? '+' + piece.slice(1).trim() : '−' + piece.replace(/^\+\s*/, '')) : piece;
      ctx.font = `600 ${Math.max(14, o.size * s * 0.9)}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = across ? '#c08bff' : '#ffd23f'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(what, X, Y - 10);
    }
  }

  // ---------- object toolbars ----------
  setActive(id, rebuild) {
    if (this.active === id && !rebuild) return;
    this.active = id;
    this.overlay.querySelectorAll('.objbar:not(.selbar), .objpanel').forEach((n) => n.remove());
    const o = id && this.find(id);
    if (!o) { this.active = null; return; }
    if (o.type === 'solid') this.buildSolidBar(o);
    if (o.type === 'graph') this.buildGraphBar(o);
    this.dirty();
  }
  positionOverlays() {
    const o = this.active && this.find(this.active);
    const bar = this.overlay.querySelector('.objbar:not(.selbar)');
    if (o && bar) {
      const b = this.objBox(o);
      const [x0, y0] = this.toScreen(b.minX, b.minY), [x1, y1] = this.toScreen(b.maxX, b.maxY);
      const bw = bar.offsetWidth, bh = bar.offsetHeight;
      let left = (x0 + x1) / 2 - bw / 2, top = y1 + 10;
      if (top + bh > this.H - 70) top = Math.max(50, y0 - bh - 10);
      left = clamp(left, 8, this.W - bw - 8);
      bar.style.transform = `translate(${left}px, ${top}px)`;
      const panel = this.overlay.querySelector('.objpanel');
      if (panel) {
        const pw = panel.offsetWidth, ph = panel.offsetHeight;
        // beside the object if it fits, else above it, else below its toolbar, else docked top-left
        let pl = x1 + 14, pt = clamp(y0, 46, Math.max(46, this.H - ph - 70));
        if (pl + pw > this.W - 56) {
          pl = x0 - pw - 14;
          if (pl < 8) {
            pl = clamp((x0 + x1) / 2 - pw / 2, 8, this.W - pw - 56);
            if (y0 - ph - 12 >= 46) pt = y0 - ph - 12;
            else if (top + bh + 6 + ph <= this.H - 64) pt = top + bh + 6;
            else { pl = 8; pt = 46; }
          }
        }
        if (o.type === 'graph') { pl = clamp(x0, 8, this.W - pw - 8); pt = top + bh + 6; if (pt + ph > this.H - 64) pt = Math.max(46, y0 - ph - bh - 16); }
        panel.style.transform = `translate(${pl}px, ${pt}px)`;
      }
    } else if (bar) bar.remove();
    const sb = this.overlay.querySelector('.selbar');
    if (sb && this.selScreen) {
      const s = this.selScreen;
      sb.style.transform = `translate(${clamp((s.x0 + s.x1) / 2 - sb.offsetWidth / 2, 8, this.W - sb.offsetWidth - 8)}px, ${Math.max(46, s.y0 - sb.offsetHeight - 10)}px)`;
    }
  }
  bar(html, onClick) {
    const bar = document.createElement('div');
    bar.className = 'objbar';
    bar.innerHTML = html;
    bar.addEventListener('pointerdown', (e) => e.stopPropagation());
    bar.addEventListener('click', onClick);
    this.overlay.appendChild(bar);
    return bar;
  }
  panel(html) {
    this.overlay.querySelectorAll('.objpanel').forEach((n) => n.remove());
    if (!html) return null;
    const p = document.createElement('div');
    p.className = 'objpanel';
    p.innerHTML = html;
    p.addEventListener('pointerdown', (e) => e.stopPropagation());
    p.addEventListener('wheel', (e) => e.stopPropagation());
    this.overlay.appendChild(p);
    return p;
  }
  addMoveGrip(bar, o) {
    const grip = bar.querySelector('[data-a="move"]');
    grip.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.checkpoint();
      let lx = e.clientX, ly = e.clientY;
      const mv = (ev) => {
        if (o.type === 'solid' || o.type === 'graph') { o.x += (ev.clientX - lx) / this.view.s; o.y += (ev.clientY - ly) / this.view.s; }
        lx = ev.clientX; ly = ev.clientY;
        this.dirty();
      };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); this.changed(); };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    });
  }

  buildSolidBar(o) {
    const curved = ['cylinder', 'cone', 'sphere', 'frustum'].includes(o.kind);
    const bar = this.bar(`
      <button data-a="move" class="grip" title="Drag to move">✥</button>
      <button data-a="spin" title="Auto-rotate">⟳</button>
      <button data-a="section" title="Cross-section 截面">◩ Section</button>
      <button data-a="pts" title="Tap 3 points on the edges to cut through them 取点截面" ${curved ? 'disabled' : ''}>⦁ Points</button>
      <button data-a="split" title="Split along the section plane">✂</button>
      <button data-a="unfold" title="Unfold into a net 展开图" ${o.kind === 'sphere' ? 'disabled' : ''}>⧉ Net</button>
      <button data-a="labels" title="Vertex labels" ${curved && o.kind !== 'sphere' ? 'disabled' : ''}>A</button>
      <button data-a="style" title="Wireframe / solid">◐</button>
      <button data-a="insphere" title="Inscribed sphere 内切球" ${['cube', 'cuboid'].includes(o.kind) ? '' : 'disabled'}>◯</button>
      <button data-a="info" title="Measurements">ⓘ</button>
      <button data-a="kind" title="Change solid">⇄</button>
      <button data-a="reset" title="Reset view">⌂</button>
      <button data-a="del" title="Delete">🗑</button>`, (e) => {
      const b = e.target.closest('[data-a]');
      if (!b || b.disabled) return;
      const a = b.dataset.a;
      if (a === 'move') return;
      if (a !== 'spin' && a !== 'info' && a !== 'kind') this.checkpoint();
      switch (a) {
        case 'spin': o.spin = !o.spin; if (o.spin) this.anim.add(o.id); break;
        case 'insphere': o.inscribed = !o.inscribed; break;
        case 'section': o.section.on = !o.section.on; o.secPts = []; if (!o.section.on) o.split = false; this.panelMode = o.section.on ? 'section' : null; break;
        case 'pts':
          this.ptsFor = this.ptsFor === o.id ? null : o.id;
          if (this.ptsFor) { o.secPts = []; o.spin = false; o.unfold.target = 0; this.toast('Tap three points on the edges — the section goes through them'); }
          break;
        case 'split': if (!o.section.on) { o.section.on = true; } o.split = !o.split; this.panelMode = 'section'; break;
        case 'unfold': o.unfold.target = o.unfold.target ? 0 : 1; if (o.unfold.target) { o.section.on = false; o.split = false; } this.anim.add(o.id); break;
        case 'labels': o.labels = !o.labels; break;
        case 'style': o.style = o.style === 'solid' ? 'wire' : 'solid'; break;
        case 'info': this.panelMode = this.panelMode === 'info' ? null : 'info'; break;
        case 'kind': this.panelMode = this.panelMode === 'kind' ? null : 'kind'; break;
        case 'reset': o.q = DEFAULT_Q.slice(); o.spin = false; o.unfold.target = 0; this.anim.add(o.id); break;
        case 'del': this.page.objects = this.objects.filter((x) => x !== o); this.setActive(null); this.changed(); return;
      }
      this.syncSolidBar(o);
      this.refreshPanels(o);
      this.changed();
    });
    this.addMoveGrip(bar, o);
    // the section panel opens by itself only for hand-made sections on a normal board; the playground stays clean like the video
    const autoSec = o.section.on && this.role !== 'playground' && !(o.secPts && o.secPts.length === 3);
    this.panelMode = this.wantPanel === 'none' ? null : this.wantPanel || (autoSec ? 'section' : null);
    this.wantPanel = null;
    this.syncSolidBar(o);
    this.refreshPanels(o);
  }
  syncSolidBar(o) {
    const bar = this.overlay.querySelector('.objbar:not(.selbar)');
    if (!bar) return;
    const on = { pts: this.ptsFor === o.id, insphere: !!o.inscribed, spin: o.spin, section: o.section.on, split: o.split, unfold: o.unfold.target > 0, labels: o.labels, style: o.style === 'solid', info: this.panelMode === 'info', kind: this.panelMode === 'kind' };
    bar.querySelectorAll('[data-a]').forEach((b) => b.classList.toggle('on', !!on[b.dataset.a]));
  }
  refreshPanels(o, light) {
    if (!o || this.active !== o.id) return;
    if (o.type === 'graph') return this.refreshGraphPanel(o, light);
    const mode = this.panelMode;
    const existing = this.overlay.querySelector('.objpanel');
    if (existing && existing.dataset.mode === mode && mode === 'section') {
      // live update values only
      existing.querySelectorAll('input[data-k]').forEach((inp) => { if (document.activeElement !== inp) inp.value = o.section[inp.dataset.k]; });
      const nm = existing.querySelector('.secname');
      if (nm) nm.textContent = o._secName || '';
      return;
    }
    if (!mode) { this.panel(null); return; }
    let html = '';
    const g = this.geom(o);
    if (mode === 'section') {
      const presets = [3, 4, 5, 6].map((k) => ({ k, p: findSectionPreset(g.P, k) })).filter((x) => x.p);
      const pname = { 3: '△ Triangle', 4: '▭ Quad', 5: '⬠ Pentagon', 6: '⬡ Hexagon' };
      html = `<div class="ph">Cross-section 截面 <span class="secname">${o._secName || ''}</span></div>
        <label>Position<input type="range" min="0.001" max="0.999" step="0.001" data-k="d" value="${o.section.d}"></label>
        <label>Tilt<input type="range" min="-1.5707" max="1.5707" step="0.01" data-k="el" value="${o.section.el}"></label>
        <label>Turn<input type="range" min="-3.1416" max="3.1416" step="0.01" data-k="az" value="${o.section.az}"></label>
        <div class="row">${presets.map((x) => `<button data-preset="${x.k}">${pname[x.k]}</button>`).join('')}
        <button data-preset="h">— Horizontal</button><button data-preset="v">| Vertical</button></div>
        <div class="hint">Drag the green dot on the solid to slide the plane.</div>`;
    } else if (mode === 'info') {
      const m = measure(o.kind, o.dims), c = counts(g.P);
      const dims = Object.keys(o.dims).map((k) => `<label>${DIM_LABELS[k] || k}<input type="range" min="0.4" max="5" step="0.1" data-dim="${k}" value="${o.dims[k]}"><b>${o.dims[k]}</b></label>`).join('');
      html = `<div class="ph">${SOLID_KINDS[o.kind].name} ${SOLID_KINDS[o.kind].zh}</div>${dims}
        <table><tr><td>Volume V</td><td>${m.Vf}</td><td>${fmtNum(Math.round(m.V * 1000) / 1000)}</td></tr>
        <tr><td>Surface S</td><td>${m.Sf}</td><td>${fmtNum(Math.round(m.S * 1000) / 1000)}</td></tr>
        ${g.P.smooth ? '' : `<tr><td>V − E + F</td><td>${c.V} − ${c.E} + ${c.F}</td><td>${c.V - c.E + c.F}</td></tr>`}</table>`;
    } else if (mode === 'kind') {
      html = `<div class="ph">Change solid</div><div class="grid">${Object.entries(SOLID_KINDS).map(([k, v]) => `<button data-kind="${k}" class="${k === o.kind ? 'on' : ''}">${v.name}<small>${v.zh}</small></button>`).join('')}</div>`;
    }
    const p = this.panel(html);
    p.dataset.mode = mode;
    p.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.k) { o.secPts = []; o.section[t.dataset.k] = +t.value; this.dirty(); this.refreshPanels(o); }
      if (t.dataset.dim) { o.secPts = []; o.dims[t.dataset.dim] = +t.value; t.nextElementSibling.textContent = t.value; this.dirty(); }
    });
    p.addEventListener('change', () => this.changed());
    p.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.preset) {
        this.checkpoint();
        const k = b.dataset.preset;
        o.secPts = [];
        if (k === 'h') Object.assign(o.section, { el: Math.PI / 2, az: 0, d: 0.5 });
        else if (k === 'v') Object.assign(o.section, { el: 0, az: 0, d: 0.5 });
        else Object.assign(o.section, findSectionPreset(g.P, +k));
        this.refreshPanels(o);
        this.changed();
      }
      if (b.dataset.kind) {
        this.checkpoint();
        o.kind = b.dataset.kind;
        o.secPts = [];
        o.dims = defaultDims(o.kind);
        o.unfold = { t: 0, target: 0 };
        this.setActive(o.id, true);
        this.changed();
      }
    });
  }

  buildGraphBar(o) {
    const bar = this.bar(`
      <button data-a="move" class="grip" title="Drag to move">✥</button>
      <button data-a="panel" title="Curves &amp; parameters">☰</button>
      <button data-a="add" title="Type an equation">＋ Equation</button>
      <button data-a="keys" title="Roots, extrema, intercepts, intersections">⌖ Points</button>
      <button data-a="grid" title="Grid">#</button>
      <button data-a="fit" title="Reset view">⤢</button>
      <button data-a="zin" title="Zoom in">＋</button>
      <button data-a="zout" title="Zoom out">−</button>
      <button data-a="del" title="Delete graph">🗑</button>`, (e) => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      const a = b.dataset.a;
      switch (a) {
        case 'add': {
          if (!this.graphPanel) { this.graphPanel = true; this.refreshGraphPanel(o); bar.querySelector('[data-a="panel"]').classList.add('on'); }
          const inp = this.overlay.querySelector('.objpanel input.neweq');
          if (inp) inp.focus();
          return;
        }
        case 'panel':
          this.graphPanel = !this.graphPanel;
          b.classList.toggle('on', this.graphPanel);
          if (this.graphPanel) this.refreshGraphPanel(o); else this.panel(null);
          return;
        case 'keys': o.keyPoints = !o.keyPoints; break;
        case 'grid': o.grid = !o.grid; break;
        case 'fit': o.view = { cx: 0, cy: 0, ppu: 0 }; break;
        case 'zin': o.view.ppu = ppuOf(o, o.w) * 1.4; break;
        case 'zout': o.view.ppu = ppuOf(o, o.w) / 1.4; break;
        case 'del':
          this.checkpoint();
          this.page.objects = this.objects.filter((x) => x !== o && !(x.type === 'tag' && x.graphId === o.id));
          this.setActive(null);
          this.changed();
          return;
      }
      bar.querySelector('[data-a="keys"]').classList.toggle('on', o.keyPoints);
      bar.querySelector('[data-a="grid"]').classList.toggle('on', o.grid);
      this.changed();
    });
    bar.querySelector('[data-a="keys"]').classList.toggle('on', o.keyPoints);
    bar.querySelector('[data-a="grid"]').classList.toggle('on', o.grid);
    this.addMoveGrip(bar, o);
    bar.querySelector('[data-a="panel"]').classList.toggle('on', !!this.graphPanel);
    // like the video: just the small toolbar; the curve list opens from ☰
    if (this.graphPanel) this.refreshGraphPanel(o);
  }
  refreshGraphPanel(o, light) {
    const existing = this.overlay.querySelector('.objpanel');
    if (light && existing) {
      existing.querySelectorAll('input[data-p]').forEach((inp) => {
        const p = o.params[inp.dataset.p];
        if (p) { inp.value = p.v; inp.parentElement.querySelector('b').textContent = fmtNum(Math.round(p.v * 100) / 100); }
      });
      return;
    }
    const curves = o.curves.map((c) => {
      const eq = getEq(c.src);
      return `<div class="curve"><button data-vis="${c.id}" class="dot ${c.visible ? 'on' : ''}" style="--c:${c.color}" title="Show/hide"></button>
        <span class="eq" data-edit="${c.id}" title="Click to edit">${eq.ok ? eq.html : escapeHtml(c.src)}</span>
        <button data-rm="${c.id}" class="x" title="Remove">✕</button></div>`;
    }).join('');
    const params = Object.entries(o.params).map(([k, p]) => `
      <label class="param"><i>${k}</i><input type="range" data-p="${k}" min="${p.min}" max="${p.max}" step="${p.step}" value="${p.v}">
      <b>${fmtNum(Math.round(p.v * 100) / 100)}</b><button data-play="${k}" class="${p.play ? 'on' : ''}" title="Animate">${p.play ? '❚❚' : '▶'}</button></label>`).join('');
    const p = this.panel(`${curves}${params ? `<div class="params">${params}</div>` : ''}
      <form class="addeq"><input class="neweq" placeholder="Type: y = 2sin(x) + 1,  x² + y² = 9,  f(x) = …" spellcheck="false"><button>Plot</button></form>`);
    p.dataset.mode = 'graph';
    p.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.p) { o.params[t.dataset.p].v = +t.value; t.parentElement.querySelector('b').textContent = fmtNum(Math.round(+t.value * 100) / 100); this.dirty(); }
    });
    p.addEventListener('change', () => this.changed());
    p.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = p.querySelector('.neweq');
      const v = inp.value.trim();
      if (!v) return;
      const eq = getEq(v);
      if (!eq.ok) { inp.classList.add('bad'); this.toast('Could not read that equation: ' + escapeHtml(eq.error)); return; }
      this.checkpoint();
      addCurve(o, v);
      this.refreshGraphPanel(o);
      this.changed();
      setTimeout(() => this.overlay.querySelector('.objpanel input.neweq')?.focus(), 0);
    });
    p.addEventListener('keydown', (e) => e.stopPropagation());
    p.addEventListener('click', (e) => {
      const b = e.target.closest('[data-vis],[data-rm],[data-play],[data-edit]');
      if (!b) return;
      if (b.dataset.vis) { const c = o.curves.find((c) => c.id === b.dataset.vis); c.visible = !c.visible; }
      if (b.dataset.rm) {
        this.checkpoint();
        o.curves = o.curves.filter((c) => c.id !== b.dataset.rm);
        this.page.objects = this.objects.filter((x) => !(x.type === 'tag' && x.curveId === b.dataset.rm));
        syncParams(o);
      }
      if (b.dataset.play) {
        const pr = o.params[b.dataset.play];
        pr.play = !pr.play;
        if (pr.play) this.anim.add(o.id);
      }
      if (b.dataset.edit) {
        const c = o.curves.find((c) => c.id === b.dataset.edit);
        const tag = this.objects.find((t) => t.type === 'tag' && t.curveId === c.id);
        return this.editCurve(o, c, tag, b);
      }
      this.refreshGraphPanel(o);
      this.changed();
    });
  }
  editCurve(g, c, tag, anchor) {
    const inp = document.createElement('input');
    inp.className = 'eqedit';
    inp.value = c.src;
    anchor.replaceWith(inp);
    inp.focus();
    inp.select();
    const done = (save) => {
      if (save) {
        const eq = getEq(inp.value);
        if (eq.ok) {
          this.checkpoint();
          c.src = eq.text;
          syncParams(g);
          if (tag) Object.assign(tag, { src: eq.text, label: eq.label });
        } else this.toast('Could not read that equation');
      }
      this.refreshGraphPanel(g);
      this.changed();
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { inp.onblur = null; done(true); } if (e.key === 'Escape') { inp.onblur = null; done(false); } });
    inp.onblur = () => done(true);
  }
  editTag(t) {
    // popover: recognized text, alternatives, edit
    this.overlay.querySelectorAll('.tagpop').forEach((n) => n.remove());
    const [X, Y] = this.toScreen(t.x, t.y);
    const pop = document.createElement('div');
    pop.className = 'tagpop';
    const alts = (t.alts || []).filter((a) => getEq(a).ok && a !== t.src).slice(0, 4);
    pop.innerHTML = `<div class="ph">Recognized as</div>
      <form><input value="${escapeHtml(t.src)}" spellcheck="false"><button>Apply</button></form>
      ${alts.length ? `<div class="alts">Did you mean: ${alts.map((a) => `<button data-alt="${escapeHtml(a)}">${getEq(a).html}</button>`).join('')}</div>` : ''}
      <div class="row"><button data-x="teach">✍ Teach my handwriting</button><button data-x="rm">Remove curve</button><button data-x="close">Close</button></div>`;
    pop.style.transform = `translate(${clamp(X, 8, this.W - 340)}px, ${clamp(Y + 18, 46, this.H - 200)}px)`;
    pop.addEventListener('pointerdown', (e) => e.stopPropagation());
    pop.addEventListener('keydown', (e) => e.stopPropagation());
    this.overlay.appendChild(pop);
    const apply = (src) => {
      const eq = getEq(src);
      if (!eq.ok) { this.toast('Could not read that equation'); return; }
      const H = this.host;
      this.checkpoint(); if (H !== this) { H.checkpoint(); this.markPaired(); }
      const g = H.find(t.graphId);
      const c = g && g.curves.find((c) => c.id === t.curveId);
      if (c) { c.src = eq.text; syncParams(g); }
      Object.assign(t, { src: eq.text, label: eq.label });
      pop.remove();
      if (g) { if (H === this) this.setActive(g.id, true); else { this.app.follow.focus(g); H.changed(); } }
      this.changed();
    };
    pop.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); apply(pop.querySelector('input').value); });
    pop.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.alt) apply(b.dataset.alt);
      if (b.dataset.x === 'close') pop.remove();
      if (b.dataset.x === 'teach') { pop.remove(); this.app.openTeach(); }
      if (b.dataset.x === 'rm') {
        const H = this.host;
        this.checkpoint(); if (H !== this) { H.checkpoint(); this.markPaired(); }
        const g = H.find(t.graphId);
        if (g) { g.curves = g.curves.filter((c) => c.id !== t.curveId); syncParams(g); }
        this.page.objects = this.objects.filter((x) => x !== t);
        pop.remove();
        if (g) { if (H === this) this.setActive(g.id, true); else H.changed(); }
        this.changed();
      }
    });
    setTimeout(() => pop.querySelector('input').focus(), 0);
  }

  // ---------- in-graph sliders ----------
  syncGraphSliders() {
    const graphs = this.objects.filter((o) => o.type === 'graph' && Object.keys(o.params || {}).length);
    const keep = new Set();
    for (const g of graphs) {
      keep.add(g.id);
      let el = this.overlay.querySelector(`.gsl[data-gid="${g.id}"]`);
      const names = Object.keys(g.params);
      const sig = names.join(',');
      if (!el || el.dataset.sig !== sig) {
        if (el) el.remove();
        el = document.createElement('div');
        el.className = 'gsl'; el.dataset.gid = g.id; el.dataset.sig = sig;
        el.innerHTML = names.map((p) => `<label><span>${p}=<b></b></span><input type="range" data-p="${p}"></label>`).join('');
        el.addEventListener('pointerdown', (e) => e.stopPropagation());
        el.addEventListener('input', (e) => {
          const p = e.target.dataset.p; if (!p || !g.params[p]) return;
          g.params[p].v = +e.target.value; this.dirty();
          clearTimeout(this._gslT); this._gslT = setTimeout(() => this.changed(), 400);
        });
        this.overlay.appendChild(el);
      }
      el.querySelectorAll('input').forEach((inp) => {
        const P = g.params[inp.dataset.p];
        if (document.activeElement !== inp) Object.assign(inp, { min: P.min, max: P.max, step: P.step, value: P.v });
        inp.previousElementSibling.querySelector('b').textContent = (Math.round(P.v * 10) / 10).toString();
      });
      const [x, y, w, h] = this.screenRect(g);
      const vis = x + w > 0 && x < this.W && y + h > 0 && y < this.H && w > 160 && h > 90;
      el.style.display = vis ? '' : 'none';
      el.style.transform = `translate(${Math.round(x + w - 138)}px, ${Math.round(y + 8)}px)`;
    }
    this.overlay.querySelectorAll('.gsl').forEach((el) => { if (!keep.has(el.dataset.gid)) el.remove(); });
  }

  // ---------- radial menu ----------
  setupOrb() {
    const orb = this.orb;
    let drag = null;
    orb.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      orb.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, l: orb.offsetLeft, t: orb.offsetTop, moved: false };
    });
    orb.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.moved) {
        orb.style.left = clamp(drag.l + dx, 4, this.W - 60) + 'px';
        orb.style.top = clamp(drag.t + dy, 44, this.H - 60) + 'px';
        orb.style.bottom = 'auto';
        this.closeRadial();
      }
    });
    orb.addEventListener('pointerup', () => {
      if (drag && !drag.moved) this.toggleRadial();
      drag = null;
    });
  }
  toggleRadial(sub) {
    const r = this.radial;
    if (!r.classList.contains('hidden') && !sub) return this.closeRadial();
    // the toolkit's kinds on the wheel; each opens its card of tools
    const kit = toolkit();
    const mine = myTools(kit);
    const items = [...(mine.length ? [{ id: 'cat:mine', label: '★ Mine', zh: '我的' }] : []), ...kit.map((c) => ({ id: 'cat:' + c.id, label: c.icon + ' ' + c.label, zh: c.zh })), { id: 'search', label: '🔍 Search', zh: `${kit.reduce((n, c) => n + c.items.length, 0)} tools` }];
    const ob = this.orb.getBoundingClientRect(), eb = this.el.getBoundingClientRect();
    const n = items.length, R = n > 12 ? 162 : 150, m = 40;
    // too small a board for the wheel: straight to the card
    // (clear of the header, the colour bar on the right and the toolbar along the bottom)
    const top = 52, right = 58, bottom = 78;
    if (this.W < 2 * (R + m) + right || this.H < 2 * (R + m) + top + bottom) return this.openToolCard(null);
    // a full ring round the orb, slid in from the edges until it fits
    const cx = clamp(ob.left - eb.left + ob.width / 2, R + m, this.W - R - m - right), cy = clamp(ob.top - eb.top + ob.height / 2, R + m + top, this.H - R - m - bottom);
    r.innerHTML = '';
    const hub = document.createElement('button');
    hub.className = 'ritem rhub';
    hub.innerHTML = 'Tools<small>工具</small>';
    hub.style.left = cx + 'px'; hub.style.top = cy + 'px';
    hub.onclick = (e) => { e.stopPropagation(); this.closeRadial(); };
    r.appendChild(hub);
    items.forEach((it, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
      const b = document.createElement('button');
      b.className = 'ritem';
      b.innerHTML = `${escapeHtml(it.label)}${it.zh ? `<small>${escapeHtml(it.zh)}</small>` : ''}`;
      b.style.left = cx + Math.cos(a) * R + 'px';
      b.style.top = cy + Math.sin(a) * R + 'px';
      b.style.transitionDelay = i * 14 + 'ms';
      b.onclick = (e) => { e.stopPropagation(); this.openToolCard(it.id === 'search' ? null : it.id.slice(4)); };
      r.appendChild(b);
    });
    r.classList.remove('hidden');
    requestAnimationFrame(() => r.classList.add('open'));
  }
  // a card of tools: one kind, or all of them to search through
  openToolCard(cat) {
    const kit0 = toolkit();
    // "Mine": pinned and most used tools, as their own tab when there are any
    const mineItems = myTools(kit0);
    const kit = mineItems.length ? [{ id: 'mine', icon: '★', label: 'Mine', zh: '我的', items: mineItems }, ...kit0] : kit0;
    if (cat === 'mine' && !mineItems.length) cat = null;
    const r = this.radial;
    r.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'toolcard';
    const ob = this.orb.getBoundingClientRect(), eb = this.el.getBoundingClientRect();
    const cx = ob.left - eb.left + ob.width / 2, cy = ob.top - eb.top + ob.height / 2;
    const w = Math.min(420, this.W - 24), h = Math.min(460, this.H - 90);
    card.style.width = w + 'px';
    card.style.maxHeight = h + 'px';
    card.style.left = clamp(cx < this.W / 2 ? cx + 30 : cx - 30 - w, 12, this.W - w - 12) + 'px';
    card.style.top = clamp(cy < this.H / 2 ? cy - 20 : cy - h + 20, 46, this.H - h - 12) + 'px';
    const tabs = kit.map((c) => `<button class="tc-tab${c.id === cat ? ' on' : ''}" data-cat="${c.id}" title="${escapeHtml(c.label)}">${c.icon}</button>`).join('');
    card.innerHTML = `<div class="tc-head"><input class="tc-search" type="search" placeholder="Search all tools… 搜索" aria-label="Search tools"><button class="tc-x" title="Close">✕</button></div>
      <div class="tc-tabs">${tabs}</div><div class="tc-title"></div><div class="tc-grid"></div>`;
    r.appendChild(card);
    const grid = card.querySelector('.tc-grid'), title = card.querySelector('.tc-title'), q = card.querySelector('.tc-search');
    const show = (list, head) => {
      title.textContent = head;
      grid.innerHTML = '';
      if (!list.length) { grid.innerHTML = '<div class="tc-none">No tool by that name — try a word like “graph”, “cat” or “H2O”.</div>'; return; }
      for (const t of list) {
        const b = document.createElement('button');
        b.className = 'tc-item';
        b.title = t.hint || t.label;
        const cid = t.cat ? t.cat.id : curCat;
        const key = toolKey(cid, t), pinned = toolMem().pins.includes(key);
        b.innerHTML = (t.swatch ? `<i class="tc-sw" style="--c:${t.swatch}"></i>` : '') + `<span>${escapeHtml(t.label)}</span>${t.zh ? `<small>${escapeHtml(t.zh)}</small>` : ''}`
          + `<b class="tc-pin${pinned ? ' on' : ''}" role="button" title="${pinned ? 'Unpin' : 'Pin to ★ Mine'}">${pinned ? '★' : '☆'}</b>`;
        b.onclick = (e) => {
          e.stopPropagation();
          if (e.target.closest('.tc-pin')) {
            const m = toolMem();
            m.pins = m.pins.includes(key) ? m.pins.filter((k) => k !== key) : [...m.pins, key];
            saveToolMem(m);
            const pin = b.querySelector('.tc-pin'), on = m.pins.includes(key);
            pin.classList.toggle('on', on); pin.textContent = on ? '★' : '☆'; pin.title = on ? 'Unpin' : 'Pin to ★ Mine';
            return;
          }
          const m = toolMem(), u = m.uses[key] || [0, 0];
          m.uses[key] = [u[0] + 1, Date.now()];
          saveToolMem(m);
          this.closeRadial();
          try { t.run(this.app, this); } catch (err) { this.toast(`That tool couldn't run here: ${escapeHtml(err.message || String(err))}`, 4000); }
        };
        grid.appendChild(b);
      }
    };
    let curCat = null;
    const pick = (id) => {
      const c = kit.find((k) => k.id === id) || kit[0];
      curCat = c.id;
      card.querySelectorAll('.tc-tab').forEach((t) => t.classList.toggle('on', t.dataset.cat === c.id));
      show(c.items, c.id === 'mine' ? '★ Mine 我的 · pinned and most used' : `${c.icon} ${c.label} ${c.zh} · ${c.items.length}`);
    };
    // every tool once, the ones used most first
    const uses = toolMem().uses;
    const all = kit0.flatMap((c) => c.items.map((t) => ({ ...t, cat: c })))
      .map((t, i) => ({ t, i, n: (uses[toolKey(t.cat.id, t)] || [0])[0] })).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.t);
    const search = () => {
      const s = q.value.trim().toLowerCase();
      if (!s) return pick(card.querySelector('.tc-tab.on')?.dataset.cat || cat || kit[0].id);
      card.querySelectorAll('.tc-tab').forEach((t) => t.classList.remove('on'));
      const hits = all.filter((t) => [t.label, t.zh, t.hint, t.cat.label, t.cat.zh].some((v) => v && String(v).toLowerCase().includes(s)));
      show(hits, `${hits.length} found`);
    };
    card.querySelector('.tc-tabs').onclick = (e) => { const t = e.target.closest('.tc-tab'); if (t) { e.stopPropagation(); q.value = ''; pick(t.dataset.cat); } };
    card.querySelector('.tc-x').onclick = (e) => { e.stopPropagation(); this.closeRadial(); };
    q.oninput = search;
    q.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') this.closeRadial(); if (e.key === 'Enter') grid.querySelector('.tc-item')?.click(); };
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    if (cat) pick(cat); else { show(all, `All ${all.length} tools`); card.querySelectorAll('.tc-tab').forEach((t) => t.classList.remove('on')); }
    r.classList.remove('hidden');
    r.classList.add('open');
    if (!cat || matchMedia('(pointer: fine)').matches) setTimeout(() => q.focus(), 30);
  }
  closeRadial() { this.radial.classList.add('hidden'); this.radial.classList.remove('open'); }
  radialAction(id) {
    if (id === 'solids' || id === 'bg' || id === 'files') return this.toggleRadial(id);
    this.closeRadial();
    if (id.startsWith('solid:')) return this.insertSolid(id.slice(6));
    if (id.startsWith('bg:')) { this.page.bg = id.slice(3); this.changed(); return; }
    if (id.startsWith('pat:')) { this.page.pattern = id.slice(4); this.changed(); return; }
    switch (id) {
      case 'graph': this.insertGraph(); break;
      case 'text': this.setTool('text'); this.toast('Click anywhere to type'); break;
      case 'png': this.exportPNG(); break;
      case 'print': this.app.paper.print(this); break;
      case 'read': this.app.paper.pick(this); break;
      case 'teach': this.app.openTeach(); break;
      case 'fit': this.fitAll(); break;
      case 'help': this.app.openHelp(); break;
    }
  }
  fitAll() {
    if (!this.objects.length) { this.view = { s: 1, tx: 0, ty: 0 }; this.dirty(); return; }
    const b = unionBox(this.objects.map((o) => this.objBox(o)));
    const s = clamp(Math.min((this.W - 120) / (b.w || 1), (this.H - 160) / (b.h || 1)), 0.15, 3);
    this.view = { s, tx: this.W / 2 - b.cx * s, ty: this.H / 2 - b.cy * s };
    this.changed();
  }
  exportPNG() {
    const objs = this.objects;
    if (!objs.length) { this.toast('Page is empty'); return; }
    const b = unionBox(objs.map((o) => this.objBox(o)));
    const pad = 40, scale = 2;
    const W = Math.min(8000, (b.w + pad * 2) * scale), H = Math.min(8000, (b.h + pad * 2) * scale);
    const saved = { view: this.view, W: this.W, H: this.H, ctx: this.ctx, dpr: this.dpr, canvas: this.canvas };
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    this.ctx = cv.getContext('2d');
    this.dpr = 1;
    this.W = W; this.H = H;
    this.view = { s: scale, tx: (pad - b.minX) * scale, ty: (pad - b.minY) * scale };
    const sel = this.sel; this.sel = new Set();
    const ov = this.positionOverlays; this.positionOverlays = () => {};
    this.render(performance.now());
    this.positionOverlays = ov;
    this.sel = sel;
    Object.assign(this, saved);
    cv.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `inklab-${this.name.replace(/\W+/g, '')}-p${this.doc.page + 1}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
    this.dirty();
  }
}

function densifyPts(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.ceil(d / Math.max(step, 0.5));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
export { CURVE_COLORS };
