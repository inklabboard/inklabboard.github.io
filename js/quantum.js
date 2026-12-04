// Quantum physics on the playground. Talking about a quantum idea or writing quantum
// math in the notes opens a live simulation:
//   particle in a box · harmonic oscillator · wave packet (Schrödinger equation) ·
//   tunnelling · double slit · qubit / superposition / measurement · entanglement ·
//   hydrogen orbitals · energy levels and photons · uncertainty · any ψ(x) = …
// Every panel is interactive (tap to measure, drag, chips along the bottom).
// Units are natural (ħ = m = 1); the pictures are qualitative but the physics is real:
// the wave packets are integrated with Crank–Nicolson, orbitals use the hydrogen
// wavefunctions, and measurements are sampled from |ψ|².

import { parseExpr, compile, fmtNum } from './mathparse.js';
import { uid } from './util.js';
import { findElectro, ELECTRO_KINDS } from './electro.js';
import { phase, holdMath, skipIntro, revealCaption } from './reveal.js';

const TAU = Math.PI * 2;
const C = { re: '#5fb6ff', im: '#ff7ac6', prob: '#ffd23f', pot: '#8fa1ae', level: '#3ddc97', text: '#e9eef2', muted: '#94a2ad' };

// ---------- reading the notes ----------
const norm = (s) => s.replace(/\bpsi\b/gi, 'ψ').replace(/\bPsi\b/g, 'Ψ').replace(/\bhbar\b/gi, 'ħ')
  .replace(/\|([^|<>⟨⟩\s]{1,3})>/g, '|$1⟩').replace(/<([^|<>⟨⟩\s]{1,3})\|/g, '⟨$1|').replace(/[−–—]/g, '-');

const ORB = /\b([1-7])\s*([spdf])\b(?:\s*[-_]?\s*orbitals?)?|\b([spdf])[-\s]orbitals?\b/i;

export function findQuantum(raw) {
  // electrostatics (charges, fields, Gauss, capacitors) uses the same panels: see electro.js
  const el = findElectro(raw);
  if (el) return el;
  const line = norm(raw);
  const low = line.toLowerCase();
  const num = (re, d) => { const m = line.match(re); return m ? parseFloat(m[1]) : d; };
  const nVal = num(/\bn\s*=\s*(\d+)/i, null);
  // quantum math first: kets
  const kets = [...line.matchAll(/\|([^|⟩]{1,3})⟩/g)];
  if (kets.length) {
    const st = parseKets(line);
    if (st && st.n === 2) return { kind: 'entangle', p: { amps: st.amps, src: st.src, norm: st.norm }, title: 'Entanglement' };
    if (st && st.n === 1) return { kind: 'qubit', p: { a: st.a, b: st.b, src: st.src, norm: st.norm, spin: /spin|↑|↓/i.test(line) }, title: 'Qubit' };
  }
  // ψ(x) = …
  const wf = line.match(/[ψΨφ]\s*(?:_?\s*\w)?\s*\(\s*x\s*\)\s*=\s*(.+)$/);
  if (wf) {
    const body = wf[1].trim();
    if (/sin\s*\(?\s*(\d+|n)?\s*[πp]/i.test(body) && /L/.test(body) && !/e\^/.test(body)) return { kind: 'box', p: { n: nVal || num(/sin\s*\(?\s*(\d+)\s*[πp]/i, 1) }, title: 'Particle in a box' };
    return { kind: 'wavefn', p: { src: body }, title: 'Wavefunction' };
  }
  // concepts and equations by name
  if (/entangle|bell\s+state|\bepr\b|spooky/.test(low)) return { kind: 'entangle', p: { amps: [Math.SQRT1_2, 0, 0, Math.SQRT1_2], src: '(|00⟩ + |11⟩)/√2' }, title: 'Entanglement' };
  if (/particle\s+in\s+a\s+(1d\s+|one[-\s]dimensional\s+)?box|infinite\s+(square\s+)?(potential\s+)?well|square\s+well|potential\s+well|quantum\s+well|particle\s+in\s+a\s+well/.test(low)) return { kind: 'box', p: { n: nVal || 1 }, title: 'Particle in a box' };
  if (/harmonic\s+oscillator|quantum\s+oscillator|ladder\s+operator|zero[-\s]point\s+energy/.test(low) || /\(\s*n\s*\+\s*(1\/2|½)\s*\)\s*ħ\s*ω/.test(line)) return { kind: 'osc', p: { n: nVal != null ? nVal : 0 }, title: 'Harmonic oscillator' };
  if (/tunn?ell?ing|potential\s+barrier|barrier\s+penetration|alpha\s+decay/.test(low)) return { kind: 'tunnel', p: {}, title: 'Quantum tunnelling' };
  if (/double[-\s]slit|two[-\s]slit|single[-\s]slit|young'?s\s+(slit|experiment)|interference\s+pattern|wave[-\s]particle\s+duality|diffraction\s+of\s+electrons/.test(low)) return { kind: 'slit', p: { slits: /single[-\s]slit/.test(low) ? 1 : 2 }, title: 'Double-slit experiment' };
  if (/uncertainty\s+principle|heisenberg|Δ\s*x\s*·?\s*Δ\s*p|delta\s*x\s*delta\s*p|uncertainty/.test(low) || /Δx\s*Δp/.test(line)) return { kind: 'uncert', p: {}, title: 'Uncertainty principle' };
  const om = line.match(ORB);
  if (om || /orbitals?\b|electron\s+cloud|hydrogen\s+(atom|wave\s*function)|quantum\s+numbers|probability\s+cloud|atomic\s+orbital/.test(low)) {
    let n = 2, l = 1;
    if (om && om[1]) { n = +om[1]; l = 'spdf'.indexOf(om[2].toLowerCase()); }
    else if (om && om[3]) { l = 'spdf'.indexOf(om[3].toLowerCase()); n = l + 1 + (l === 0 ? 0 : 1); }
    else if (/hydrogen/.test(low)) { n = 1; l = 0; }
    if (l >= n) n = l + 1;
    return { kind: 'orbital', p: { n: Math.min(n, 5), l: Math.max(0, l) }, title: 'Hydrogen orbital' };
  }
  if (/energy\s+levels?|bohr\s+model|spectral\s+lines?|emission\s+spectrum|absorption\s+spectrum|line\s+spectrum|balmer|lyman|paschen|electron\s+(jumps?|transitions?)|photons?\b|quantum\s+leap|\bexcited\s+state|ground\s+state/.test(low)
    || /E\s*=\s*h\s*[fν]|E\s*=\s*-?\s*13\.6|E_?n\s*=/.test(line)) return { kind: 'levels', p: {}, title: 'Energy levels & photons' };
  if (/de\s*broglie|matter\s+waves?|λ\s*=\s*h\s*\/\s*p/.test(low) || /λ\s*=\s*h\s*\/\s*p/.test(line)) return { kind: 'packet', p: { k: 90, lambda: true }, title: 'Matter wave (de Broglie)' };
  if (/schr[oö]dinger|wave\s*packet|wave\s*function|wavefunction|free\s+particle|probability\s+(density|amplitude)|born\s+rule/.test(low)
    || /iħ\s*∂|ĥ\s*ψ|Hψ\s*=\s*Eψ|∂ψ\s*\/\s*∂t/i.test(line)) {
    if (/cat\b/.test(low)) return { kind: 'qubit', p: { a: [Math.SQRT1_2, 0], b: [Math.SQRT1_2, 0], src: '(|awake⟩ + |asleep⟩)/√2', cat: true }, title: 'Schrödinger’s cat (a sleepy version)' };
    return { kind: 'packet', p: { k: 70 }, title: 'Wave packet · Schrödinger equation' };
  }
  if (/qubit|superposition|bloch|quantum\s+(bit|computer|computing|gate)|measurement|wave\s*function\s+collapse|collapse|spin[-\s]?(up|down|½|1\/2)|stern[-\s]gerlach/.test(low)) {
    return { kind: 'qubit', p: { a: [Math.SQRT1_2, 0], b: [Math.SQRT1_2, 0], src: '(|0⟩ + |1⟩)/√2', spin: /spin|stern/.test(low) }, title: 'Qubit' };
  }
  if (/\bquantum\s+(physics|mechanics|theory|world)\b/.test(low)) return { kind: 'slit', p: { slits: 2 }, title: 'Double-slit experiment' };
  // a bare parameter line changes the current panel: "n = 3", "now l = 2"
  const up = {};
  if (nVal != null && /^\s*(now|let|set|try|with)?\s*n\s*=\s*\d+\s*[.!]?\s*$/i.test(line)) up.n = nVal;
  const lm = line.match(/^\s*(now|let|set|try)?\s*l\s*=\s*(\d)\s*$/i);
  if (lm) up.l = +lm[2];
  return Object.keys(up).length ? { update: up } : null;
}

// "0.6|0⟩ + 0.8|1⟩", "1/√2(|0⟩ + |1⟩)", "(|00⟩+|11⟩)/√2", "|+⟩", "i/√2|1⟩"
function parseKets(line) {
  let s = line.replace(/^.*?(?:⟩|ψ|Ψ|\))\s*=\s*/, (m) => (/=/.test(m) ? '' : m));
  if (!/\|[^|⟩]+⟩/.test(s)) return null;
  s = s.replace(/[.;]\s*$/, '').trim();
  // common factor: k(… ) or (…)/k
  let common = 1;
  const pre = s.match(/^([^(|]+?)\s*\((.*)\)\s*$/);
  if (pre && /\|/.test(pre[2])) { common = evalC(pre[1]); s = pre[2]; }
  const post = s.match(/^\((.*)\)\s*\/\s*(.+)$/);
  if (post && /\|/.test(post[1])) { common = 1 / Math.abs(evalC(post[2])[0] || 1); s = post[1]; common = [common, 0]; }
  if (typeof common === 'number') common = [common, 0];
  const terms = [];
  const re = /([^|]*?)\|([^|⟩]{1,6})⟩/g;
  let m, last = 0;
  while ((m = re.exec(s))) {
    let c = m[1].trim();
    if (c === '' || c === '+') c = '1';
    else if (c === '-') c = '-1';
    else c = c.replace(/^\+/, '').replace(/[·*×]\s*$/, '');
    terms.push({ c: cmul(evalC(c), common), k: m[2] });
    last = re.lastIndex;
  }
  if (!terms.length || s.slice(last).trim().replace(/[)\s]/g, '')) return null;
  const SPECIAL = { '+': [[1, 0], [1, 0]], '-': [[1, 0], [-1, 0]], '−': [[1, 0], [-1, 0]], '↑': [[1, 0], [0, 0]], '↓': [[0, 0], [1, 0]], 'i': [[1, 0], [0, 1]], '-i': [[1, 0], [0, -1]] };
  const one = terms.every((t) => /^[01]$/.test(t.k) || SPECIAL[t.k] || /^(awake|asleep|alive|up|down)$/i.test(t.k));
  const two = terms.every((t) => /^[01]{2}$/.test(t.k));
  if (one) {
    let a = [0, 0], b = [0, 0];
    for (const t of terms) {
      if (t.k === '0' || /^(up|awake|alive)$/i.test(t.k)) a = cadd(a, t.c);
      else if (t.k === '1' || /^(down|asleep)$/i.test(t.k)) b = cadd(b, t.c);
      else { const [u, v] = SPECIAL[t.k]; const k = 1 / Math.hypot(u[0], u[1], v[0], v[1]); a = cadd(a, cmul(t.c, [u[0] * k, u[1] * k])); b = cadd(b, cmul(t.c, [v[0] * k, v[1] * k])); }
    }
    const nn = Math.hypot(a[0], a[1], b[0], b[1]);
    if (!(nn > 1e-9)) return null;
    return { n: 1, a: [a[0] / nn, a[1] / nn], b: [b[0] / nn, b[1] / nn], src: line.trim(), norm: Math.abs(nn * nn - 1) < 0.02 };
  }
  if (two) {
    const amps = [0, 0, 0, 0];
    const ph = [[0, 0], [0, 0], [0, 0], [0, 0]];
    for (const t of terms) { const i = parseInt(t.k, 2); ph[i] = cadd(ph[i], t.c); }
    const nn = Math.hypot(...ph.flat());
    if (!(nn > 1e-9)) return null;
    for (let i = 0; i < 4; i++) amps[i] = Math.hypot(...ph[i]) / nn;
    return { n: 2, amps, src: line.trim(), norm: Math.abs(nn * nn - 1) < 0.02 };
  }
  return null;
}
// a coefficient like "0.6", "1/√2", "-i/√2", "e^(iπ/4)/√2", "√3/2" → [re, im]
function evalC(txt) {
  let s = txt.replace(/\s+/g, '').replace(/[()]/g, (c) => c);
  let phase = 0;
  s = s.replace(/e\^\(?i([^)]*)\)?/g, (m, a) => { try { phase += compile(parseExpr(a || '1'))({}); } catch { /* ignore */ } return '1'; });
  let imag = false;
  if (/(^|[^a-z])i(?![a-z])/.test(s)) {
    imag = true;
    s = s.replace(/(^|[^a-z])i(?![a-z])/, '$1').replace(/[*·]$/, '').replace(/^([+-]?)[*·]/, '$1');
    if (s === '' || s === '+') s = '1'; else if (s === '-') s = '-1';
    else if (/^[+-]?\//.test(s)) s = s.replace(/^([+-]?)\//, '$11/');
  }
  let v = 1;
  try { v = compile(parseExpr(s || '1'))({}); } catch { v = 1; }
  if (!Number.isFinite(v)) v = 1;
  let re = v * Math.cos(phase), im = v * Math.sin(phase);
  if (imag) [re, im] = [-im, re];
  return [re, im];
}
const cadd = (a, b) => [a[0] + b[0], a[1] + b[1]];
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];

export function newQuantum(spec) {
  return { type: 'quantum', id: uid(), kind: spec.kind, p: { ...spec.p }, title: spec.title, x: 0, y: 0, w: 520, h: 400, _born: performance.now() };
}
export function updateQuantum(o, up) {
  Object.assign(o.p, up);
  if (o.kind === 'orbital' && o.p.l >= o.p.n) o.p.n = o.p.l + 1;
  o._sim = null;
}

// ---------- drawing ----------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,17,22,0.92)';
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
}
function label(ctx, txt, x, y, size, color, weight = '', align = 'left') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(txt, x, y);
}
function chips(ctx, o, list, x, y, w) {
  // list: [label, act, on?]
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  const pad = 10, gap = 6, hgt = 24;
  const widths = list.map(([t]) => ctx.measureText(t).width + pad * 2);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (list.length - 1);
  let cx = x + Math.max(0, (w - total) / 2);
  o._chips = [];
  list.forEach(([t, act, on], i) => {
    const cw = widths[i];
    ctx.fillStyle = on ? '#2f6fb5' : '#24303a';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.roundRect(cx, y, cw, hgt, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#eef3f6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(t, cx + cw / 2, y + hgt / 2 + 0.5);
    o._chips.push({ x: cx - o._ox, y: y - o._oy, w: cw, h: hgt, act });
    cx += cw + gap;
  });
  ctx.textBaseline = 'alphabetic';
}

export function drawQuantum(ctx, o, x, y, w, h, now) {
  const dt = Math.min(0.05, o._last ? (now - o._last) / 1000 : 0.016);
  o._last = now;
  const grow = Math.min(1, (now - (o._born || 0)) / 400);
  ctx.save();
  ctx.globalAlpha = grow;
  panel(ctx, x, y, w, h);
  o._ox = x; o._oy = y;
  label(ctx, o.title || 'Quantum', x + 14, y + 24, 15, C.text, '700');
  const area = { x: x + 14, y: y + 40, w: w - 28, h: h - 40 - 46 };
  const fn = KINDS[o.kind];
  if (fn) {
    if (!o._sim) o._sim = fn.init(o);
    const ph = phase(o, now);
    o._ph = ph;
    const undo = holdMath(ctx, ph.math);
    try { fn.draw(ctx, o, o._sim, area, now / 1000, dt); } finally { undo(); }
    chips(ctx, o, fn.chips(o, o._sim), x + 10, y + h - 36, w - 20);
    revealCaption(ctx, ph, x, y, w, fn.watch ? fn.watch(o, o._sim) : WATCH_TXT[o.kind]);
  }
  ctx.restore();
}

// press inside the panel (local px); returns true if it started a drag
export function quantumPress(o, lx, ly, w, h) {
  const S = o._sim;
  if (!S) return false;
  skipIntro(o); // a tap while watching brings the math in now
  for (const c of o._chips || []) {
    if (lx >= c.x && lx <= c.x + c.w && ly >= c.y && ly <= c.y + c.h) { KINDS[o.kind].act(o, S, c.act); return 'chip'; }
  }
  const area = { x: 14, y: 40, w: w - 28, h: h - 40 - 46 };
  if (lx < area.x || lx > area.x + area.w || ly < area.y || ly > area.y + area.h) return false;
  const k = KINDS[o.kind];
  return k.press ? k.press(o, S, lx - area.x, ly - area.y, area) : false;
}
export function quantumDrag(o, lx, ly, w, h) {
  const S = o._sim, k = KINDS[o.kind];
  const area = { x: 14, y: 40, w: w - 28, h: h - 40 - 46 };
  if (S && k.drag) k.drag(o, S, lx - area.x, ly - area.y, area);
}
export function quantumRelease(o) {
  const S = o._sim, k = KINDS[o.kind];
  if (S && k.release) k.release(o, S);
}

// ---------- shared helpers ----------
function sampleFrom(pdf) {
  // index sampled from a discrete pdf array
  let tot = 0;
  for (const v of pdf) tot += v;
  let r = Math.random() * tot;
  for (let i = 0; i < pdf.length; i++) { r -= pdf[i]; if (r <= 0) return i; }
  return pdf.length - 1;
}
function hist(ctx, bins, x, y, w, h, color) {
  const m = Math.max(1, ...bins);
  const bw = w / bins.length;
  ctx.fillStyle = color;
  bins.forEach((v, i) => { const bh = (v / m) * h; if (bh > 0) ctx.fillRect(x + i * bw + 0.5, y + h - bh, Math.max(1, bw - 1), bh); });
}
function hermite(n, x) {
  let h0 = 1, h1 = 2 * x;
  if (n === 0) return h0;
  for (let k = 1; k < n; k++) { const h2 = 2 * x * h1 - 2 * k * h0; h0 = h1; h1 = h2; }
  return h1;
}
function factorial(n) { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
export function wavelengthColor(nm) {
  let r = 0, g = 0, b = 0;
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else if (nm <= 750) { r = 1; }
  else return nm < 380 ? '#b59cff' : '#ff8a7a'; // ultraviolet / infrared shown faintly
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
}

// ---------- 1. particle in a box & harmonic oscillator (exact stationary states) ----------
function stationary(isOsc) {
  const NX = 220;
  const xs = Array.from({ length: NX }, (_, i) => (isOsc ? -4.6 + (9.2 * i) / (NX - 1) : i / (NX - 1)));
  const phi = (k, x) => {
    if (isOsc) return hermite(k, x) * Math.exp(-x * x / 2) / Math.sqrt(Math.pow(2, k) * factorial(k) * Math.sqrt(Math.PI));
    return Math.SQRT2 * Math.sin((k * Math.PI) * x);
  };
  const E = (k) => (isOsc ? k + 0.5 : k * k);
  return {
    init(o) { return { bins: new Array(44).fill(0), flash: null, sup: false, count: 0 }; },
    psi(o, S, t) {
      const n = o.p.n, w0 = isOsc ? 1.6 : 2.1 / 1; // time scale so the ground state turns in a few seconds
      const ks = S.sup ? [n, n + 1] : [n];
      const amp = 1 / Math.sqrt(ks.length);
      const re = new Float64Array(NX), im = new Float64Array(NX);
      for (const k of ks) {
        const ph = -E(k) * t * w0 / (isOsc ? 1 : Math.max(1, n));
        const c = Math.cos(ph), s = Math.sin(ph);
        for (let i = 0; i < NX; i++) { const v = amp * phi(k, xs[i]); re[i] += v * c; im[i] += v * s; }
      }
      return { re, im };
    },
    draw(ctx, o, S, A, t) {
      const n = o.p.n;
      const histH = Math.min(46, A.h * 0.18);
      const P = { x: A.x, y: A.y + 18, w: A.w, h: A.h - histH - 26 };
      label(ctx, isOsc ? 'Eₙ = (n + ½)ħω · ψₙ = Hₙ(x)e^(−x²/2)' : 'ψₙ(x) = √(2/L) sin(nπx/L) · Eₙ = n²h² / 8mL²', A.x, A.y + 8, 12, C.muted);
      const top = Math.max(n + 2, isOsc ? 4 : 3);
      const Emax = E(top) * 1.08, Emin = isOsc ? 0 : 0;
      const yOf = (e) => P.y + P.h - ((e - Emin) / (Emax - Emin)) * P.h;
      const xOf = (i) => P.x + (i / (NX - 1)) * P.w;
      // potential
      ctx.strokeStyle = C.pot; ctx.lineWidth = 2;
      ctx.beginPath();
      if (isOsc) xs.forEach((x, i) => { const v = 0.5 * x * x; const Y = yOf(Math.min(Emax, v)); i ? ctx.lineTo(xOf(i), Y) : ctx.moveTo(xOf(i), Y); });
      else { ctx.moveTo(P.x, P.y); ctx.lineTo(P.x, P.y + P.h); ctx.lineTo(P.x + P.w, P.y + P.h); ctx.lineTo(P.x + P.w, P.y); }
      ctx.stroke();
      if (!isOsc) { ctx.fillStyle = 'rgba(143,161,174,0.15)'; ctx.fillRect(P.x - 10, P.y, 10, P.h); ctx.fillRect(P.x + P.w, P.y, 10, P.h); }
      // levels
      ctx.setLineDash([4, 5]); ctx.lineWidth = 1;
      for (let k = isOsc ? 0 : 1; k <= top; k++) {
        const Y = yOf(E(k));
        if (Y < P.y) break;
        const on = k === n || (S.sup && k === n + 1);
        ctx.strokeStyle = on ? 'rgba(61,220,151,0.8)' : 'rgba(255,255,255,0.18)';
        ctx.beginPath(); ctx.moveTo(P.x, Y); ctx.lineTo(P.x + P.w, Y); ctx.stroke();
        label(ctx, 'n=' + k, P.x + P.w - 4, Y - 4, 11, on ? C.level : C.muted, '', 'right');
      }
      ctx.setLineDash([]);
      // the state, drawn on its energy
      const { re, im } = this.psi(o, S, t);
      const base = S.sup ? (yOf(E(n)) + yOf(E(n + 1))) / 2 : yOf(E(n));
      const gap = Math.abs(yOf(E(isOsc ? 1 : 2)) - yOf(E(isOsc ? 0 : 1)));
      const amp = Math.min(gap * 0.42, P.h * 0.2);
      let pm = 0;
      const pd = new Float64Array(NX);
      for (let i = 0; i < NX; i++) { pd[i] = re[i] * re[i] + im[i] * im[i]; pm = Math.max(pm, pd[i]); }
      ctx.fillStyle = 'rgba(255,210,63,0.35)';
      ctx.beginPath(); ctx.moveTo(xOf(0), base);
      for (let i = 0; i < NX; i++) ctx.lineTo(xOf(i), base - (pd[i] / pm) * amp * 1.6);
      ctx.lineTo(xOf(NX - 1), base); ctx.closePath(); ctx.fill();
      const curve = (arr, col) => {
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
        for (let i = 0; i < NX; i++) { const Y = base - (arr[i] / Math.sqrt(pm)) * amp; i ? ctx.lineTo(xOf(i), Y) : ctx.moveTo(xOf(i), Y); }
        ctx.stroke();
      };
      curve(im, 'rgba(255,122,198,0.7)');
      curve(re, C.re);
      // measurement flash
      if (S.flash && t - S.flash.t < 1.2) {
        const a = 1 - (t - S.flash.t) / 1.2;
        const X = xOf(S.flash.i);
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath(); ctx.arc(X, base, 7 + 10 * (1 - a), 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${a * 0.5})`; ctx.beginPath(); ctx.moveTo(X, P.y); ctx.lineTo(X, P.y + P.h); ctx.stroke();
      }
      // measurements so far
      const hy = A.y + A.h - histH;
      ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(A.x, hy, A.w, histH);
      hist(ctx, S.bins, A.x, hy, A.w, histH, 'rgba(255,210,63,0.85)');
      label(ctx, S.count ? `${S.count} measurements of position — they pile up where |ψ|² is big` : 'Tap the wave to measure where the particle is', A.x + 4, hy - 6, 11, C.muted);
      label(ctx, `E = ${isOsc ? fmtNum(n + 0.5) + ' ħω' : n * n + ' E₁'}`, A.x + 4, A.y + 26, 12, C.level, '600');
      S._P = P; S._t = t;
    },
    measure(o, S, k = 1) {
      for (let j = 0; j < k; j++) {
        const { re, im } = this.psi(o, S, S._t || 0);
        const pd = Array.from(re, (v, i) => v * v + im[i] * im[i]);
        const i = sampleFrom(pd);
        S.bins[Math.min(S.bins.length - 1, Math.floor((i / NX) * S.bins.length))]++;
        S.count++;
        S.flash = { i, t: S._t || 0 };
      }
    },
    press(o, S) { this.measure(o, S, 1); return 'chip'; },
    chips(o, S) { return [['n −', 'dn'], ['n = ' + o.p.n, 'none'], ['n +', 'up'], ['Superposition', 'sup', S.sup], ['Measure ×50', 'm50'], ['Clear', 'clear']]; },
    act(o, S, a) {
      const lo = isOsc ? 0 : 1;
      if (a === 'dn') o.p.n = Math.max(lo, o.p.n - 1);
      if (a === 'up') o.p.n = Math.min(isOsc ? 7 : 8, o.p.n + 1);
      if (a === 'sup') S.sup = !S.sup;
      if (a === 'm50') this.measure(o, S, 50);
      if (a === 'clear' || a === 'dn' || a === 'up' || a === 'sup') { S.bins.fill(0); S.count = 0; }
    },
  };
}

// ---------- 2. wave packets: Crank–Nicolson on a grid ----------
const NG = 360;
function cnInit(o) {
  const tunnel = o.kind === 'tunnel';
  const S = { N: NG, dx: 1 / (NG - 1), re: new Float64Array(NG), im: new Float64Array(NG), V: new Float64Array(NG), t: 0, k: o.p.k || (tunnel ? 110 : 70), V0: 0, bw: 0.025, run: true, age: 0 };
  if (tunnel) { S.V0 = (o.p.ratio || 1.25) * S.k * S.k / 2; }
  setPotential(o, S);
  resetPacket(S);
  return S;
}
function setPotential(o, S) {
  S.V.fill(0);
  if (o.kind === 'tunnel') for (let i = 0; i < S.N; i++) { const x = i * S.dx; if (x >= 0.55 && x <= 0.55 + S.bw) S.V[i] = S.V0; }
  S.ready = false;
}
function resetPacket(S) {
  const x0 = 0.22, sg = 0.04;
  let nn = 0;
  for (let i = 0; i < S.N; i++) {
    const x = i * S.dx, g = Math.exp(-((x - x0) ** 2) / (2 * sg * sg));
    S.re[i] = g * Math.cos(S.k * x); S.im[i] = g * Math.sin(S.k * x);
    nn += g * g;
  }
  nn = Math.sqrt(nn * S.dx);
  for (let i = 0; i < S.N; i++) { S.re[i] /= nn; S.im[i] /= nn; }
  S.peak = 0; for (let i = 0; i < S.N; i++) S.peak = Math.max(S.peak, S.re[i] ** 2 + S.im[i] ** 2);
  S.t = 0; S.age = 0;
}
function cnStep(S, dt) {
  const { N, dx, re, im, V } = S;
  const r = dt / (4 * dx * dx); // off-diagonal magnitude
  // A = I + i dt/2 H ; B = I − i dt/2 H ; H = −½ d² + V
  const cR = S.cR || (S.cR = new Float64Array(N)), cI = S.cI || (S.cI = new Float64Array(N));
  const dR = S.dR || (S.dR = new Float64Array(N)), dI = S.dI || (S.dI = new Float64Array(N));
  // right-hand side d = B ψ
  for (let j = 1; j < N - 1; j++) {
    const h = dt / 2 * (1 / (dx * dx) + V[j]);
    // (1 − i h) ψj + i r (ψj−1 + ψj+1)
    const sR = re[j - 1] + re[j + 1], sI = im[j - 1] + im[j + 1];
    dR[j] = re[j] + h * im[j] - r * sI;
    dI[j] = im[j] - h * re[j] + r * sR;
  }
  // Thomas: diag a_j = 1 + i h_j, off = −i r
  const oR = 0, oI = -r;
  let pR = 0, pI = 0; // previous c'
  let qR = 0, qI = 0; // previous d'
  for (let j = 1; j < N - 1; j++) {
    const h = dt / 2 * (1 / (dx * dx) + V[j]);
    // m = a_j − off * c'_{j−1}
    let mR = 1 - (oR * pR - oI * pI), mI = h - (oR * pI + oI * pR);
    const den = mR * mR + mI * mI;
    // c'_j = off / m
    const ncR = (oR * mR + oI * mI) / den, ncI = (oI * mR - oR * mI) / den;
    // d'_j = (d_j − off * d'_{j−1}) / m
    const tR = dR[j] - (oR * qR - oI * qI), tI = dI[j] - (oR * qI + oI * qR);
    const ndR = (tR * mR + tI * mI) / den, ndI = (tI * mR - tR * mI) / den;
    cR[j] = ncR; cI[j] = ncI; dR[j] = ndR; dI[j] = ndI;
    pR = ncR; pI = ncI; qR = ndR; qI = ndI;
  }
  re[N - 1] = 0; im[N - 1] = 0; re[0] = 0; im[0] = 0;
  let nR = 0, nI = 0;
  for (let j = N - 2; j >= 1; j--) {
    const vR = dR[j] - (cR[j] * nR - cI[j] * nI), vI = dI[j] - (cR[j] * nI + cI[j] * nR);
    re[j] = vR; im[j] = vI; nR = vR; nI = vI;
  }
  S.t += dt;
}
const packetKind = {
  init: cnInit,
  draw(ctx, o, S, A, t, dt) {
    const tunnel = o.kind === 'tunnel';
    if (S.run) {
      const steps = 5, h = 1.2e-5;
      for (let i = 0; i < steps; i++) cnStep(S, h);
      S.age += dt;
    }
    const { N, re, im } = S;
    let right = 0, left = 0;
    for (let i = 0; i < N; i++) { const p = (re[i] ** 2 + im[i] ** 2) * S.dx; if (i * S.dx > (tunnel ? 0.55 + S.bw : 0.8)) right += p; else left += p; }
    // start over once the packet has done its thing
    if (S.run && (S.age > 6 || (!tunnel && right > 0.5))) resetPacket(S);
    const E = S.k * S.k / 2;
    label(ctx, tunnel ? 'A wave packet meets a barrier higher than its energy' : o.p.lambda ? 'λ = h / p — faster particles have shorter waves' : 'iħ ∂ψ/∂t = −(ħ²/2m) ∂²ψ/∂x² + Vψ', A.x, A.y + 8, 12, C.muted);
    const P = { x: A.x, y: A.y + 24, w: A.w, h: A.h - 44 };
    const base = P.y + P.h * 0.78;
    const xOf = (i) => P.x + (i / (N - 1)) * P.w;
    const pk = S.peak || 1;
    const amp = P.h * 0.62;
    // potential
    if (tunnel) {
      const Vs = Math.max(S.V0, E) * 1.25;
      const bx0 = P.x + 0.55 * P.w, bx1 = P.x + (0.55 + S.bw) * P.w;
      const vy = base - (S.V0 / Vs) * amp;
      ctx.fillStyle = 'rgba(143,161,174,0.35)'; ctx.fillRect(bx0, vy, bx1 - bx0, base - vy);
      ctx.strokeStyle = C.pot; ctx.strokeRect(bx0, vy, bx1 - bx0, base - vy);
      const ey = base - (E / Vs) * amp;
      ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(61,220,151,0.7)'; ctx.beginPath(); ctx.moveTo(P.x, ey); ctx.lineTo(P.x + P.w, ey); ctx.stroke(); ctx.setLineDash([]);
      label(ctx, 'energy E', P.x + 2, ey - 4, 11, C.level);
      label(ctx, 'barrier V₀ = ' + fmtNum(S.V0 / E) + ' E (drag its top)', bx1 + 6, vy + 12, 11, C.pot);
      S._bar = { x0: bx0 - P.x - 12, x1: bx1 - P.x + 12, vy: vy - A.y, Vs, amp, base: base - A.y };
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.moveTo(P.x, base); ctx.lineTo(P.x + P.w, base); ctx.stroke();
    ctx.fillStyle = 'rgba(255,210,63,0.45)';
    ctx.beginPath(); ctx.moveTo(xOf(0), base);
    for (let i = 0; i < N; i++) ctx.lineTo(xOf(i), base - ((re[i] ** 2 + im[i] ** 2) / pk) * amp * 0.9);
    ctx.lineTo(xOf(N - 1), base); ctx.closePath(); ctx.fill();
    const sq = Math.sqrt(pk);
    for (const [arr, col] of [[im, 'rgba(255,122,198,0.55)'], [re, C.re]]) {
      ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let i = 0; i < N; i++) { const Y = base - (arr[i] / sq) * amp * 0.45; i ? ctx.lineTo(xOf(i), Y) : ctx.moveTo(xOf(i), Y); }
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    if (o.p.lambda) {
      const lam = TAU / S.k;
      // mark one wavelength near the packet's centre
      let c = 0, w = 0;
      for (let i = 0; i < N; i++) { const p = re[i] ** 2 + im[i] ** 2; c += p * i; w += p; }
      const ci = c / w, X0 = xOf(ci), X1 = X0 + lam * P.w;
      ctx.strokeStyle = C.level; ctx.beginPath(); ctx.moveTo(X0, P.y + 10); ctx.lineTo(X1, P.y + 10); ctx.moveTo(X0, P.y + 5); ctx.lineTo(X0, P.y + 15); ctx.moveTo(X1, P.y + 5); ctx.lineTo(X1, P.y + 15); ctx.stroke();
      label(ctx, 'λ', (X0 + X1) / 2, P.y + 4, 13, C.level, '700', 'center');
    }
    const legend = tunnel ? `reflected ${Math.round(left * 100)}%  ·  tunnelled through ${Math.round(right * 100)}%` : `momentum p = ${S.k}  ·  λ = ${fmtNum(TAU / S.k)}  ·  the packet spreads as it moves`;
    label(ctx, legend, A.x, A.y + A.h - 4, 12, tunnel ? C.prob : C.muted, '600');
    label(ctx, 'Re ψ', A.x + A.w - 92, A.y + 8, 11, C.re, '600');
    label(ctx, 'Im ψ', A.x + A.w - 58, A.y + 8, 11, C.im, '600');
    label(ctx, '|ψ|²', A.x + A.w - 24, A.y + 8, 11, C.prob, '600');
  },
  press(o, S, lx, ly) {
    const b = S._bar;
    if (o.kind === 'tunnel' && b && lx >= b.x0 && lx <= b.x1) { S.dragBar = true; return 'drag'; }
    return false;
  },
  drag(o, S, lx, ly) {
    const b = S._bar;
    if (!S.dragBar || !b) return;
    const E = S.k * S.k / 2;
    const v = Math.max(0.2, Math.min(2.4, ((b.base - ly) / b.amp) * b.Vs / E));
    S.V0 = v * E; o.p.ratio = v; setPotential(o, S); resetPacket(S);
  },
  release(o, S) { S.dragBar = false; },
  chips(o, S) {
    return o.kind === 'tunnel'
      ? [['Restart', 'reset'], ['Lower', 'lo'], ['Higher', 'hi'], ['Thinner', 'thin'], ['Thicker', 'thick'], [S.run ? 'Pause' : 'Play', 'run']]
      : [['Restart', 'reset'], ['Slower', 'slow'], ['Faster', 'fast'], [S.run ? 'Pause' : 'Play', 'run']];
  },
  act(o, S, a) {
    const E = S.k * S.k / 2;
    if (a === 'run') { S.run = !S.run; return; }
    if (a === 'lo') S.V0 = Math.max(0.2 * E, S.V0 - 0.15 * E);
    if (a === 'hi') S.V0 = Math.min(2.4 * E, S.V0 + 0.15 * E);
    if (a === 'thin') S.bw = Math.max(0.006, S.bw - 0.005);
    if (a === 'thick') S.bw = Math.min(0.08, S.bw + 0.005);
    if (a === 'slow') { S.k = Math.max(30, S.k - 15); o.p.k = S.k; }
    if (a === 'fast') { S.k = Math.min(160, S.k + 15); o.p.k = S.k; }
    o.p.ratio = S.V0 / (S.k * S.k / 2);
    setPotential(o, S); resetPacket(S);
  },
};

// ---------- 3. double slit ----------
const sinc = (x) => (Math.abs(x) < 1e-6 ? 1 : Math.sin(x) / x);
const slitKind = {
  init(o) { return { hits: [], bins: new Array(70).fill(0), slits: o.p.slits || 2, det: false, acc: 0, rate: 14 }; },
  I(S, y) {
    const env = sinc(2.6 * y) ** 2;
    if (S.slits === 1) return env;
    if (S.det) return 0.5 * (sinc(3.2 * (y - 0.22)) ** 2 + sinc(3.2 * (y + 0.22)) ** 2);
    return env * Math.cos(9 * y) ** 2;
  },
  fire(S, k) {
    for (let j = 0; j < k; j++) {
      let y;
      for (let tries = 0; tries < 200; tries++) { y = Math.random() * 2 - 1; if (Math.random() < this.I(S, y)) break; }
      S.hits.push([y, Math.random()]);
      S.bins[Math.min(S.bins.length - 1, Math.floor(((y + 1) / 2) * S.bins.length))]++;
    }
    if (S.hits.length > 4000) S.hits.splice(0, S.hits.length - 4000);
  },
  draw(ctx, o, S, A, t, dt) {
    S.acc += dt * S.rate;
    if (S.acc >= 1) { const k = Math.floor(S.acc); S.acc -= k; this.fire(S, k); }
    const midY = A.y + A.h / 2, H = A.h * 0.86;
    const sx = A.x + A.w * 0.06, wx = A.x + A.w * 0.36, scx = A.x + A.w * 0.8;
    const slitY = S.slits === 1 ? [0] : [-0.22, 0.22];
    // waves
    ctx.save();
    ctx.beginPath(); ctx.rect(A.x, A.y, A.w, A.h); ctx.clip();
    const lam = 16, ph = (t * 40) % lam;
    for (let r = ph; r < wx - sx; r += lam) {
      ctx.strokeStyle = `rgba(95,182,255,${0.35 * (1 - r / (wx - sx))})`;
      ctx.beginPath(); ctx.arc(sx, midY, r, -0.6, 0.6); ctx.stroke();
    }
    for (const sy of slitY) {
      const cy = midY + sy * H / 2;
      for (let r = ph; r < scx - wx; r += lam) {
        ctx.strokeStyle = `rgba(95,182,255,${(S.det ? 0.1 : 0.28) * (1 - r / (scx - wx))})`;
        ctx.beginPath(); ctx.arc(wx, cy, r, -1.2, 1.2); ctx.stroke();
      }
    }
    ctx.restore();
    // source, wall, screen
    const g = ctx.createRadialGradient(sx, midY, 0, sx, midY, 16);
    g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(95,182,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, midY, 16, 0, TAU); ctx.fill();
    label(ctx, 'electron gun', sx - 4, midY + 30, 11, C.muted);
    ctx.fillStyle = '#56636d';
    const gapH = 10;
    let yy = midY - H / 2;
    for (const sy of [...slitY].sort((a, b) => a - b)) {
      const cy = midY + sy * H / 2;
      ctx.fillRect(wx - 3, yy, 6, cy - gapH / 2 - yy);
      yy = cy + gapH / 2;
      if (S.det) { ctx.fillStyle = '#ff9f43'; ctx.beginPath(); ctx.arc(wx + 10, cy, 4, 0, TAU); ctx.fill(); ctx.fillStyle = '#56636d'; }
    }
    ctx.fillRect(wx - 3, yy, 6, midY + H / 2 - yy);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(scx - 5, midY - H / 2, 10, H);
    // hits on the screen
    ctx.fillStyle = 'rgba(255,230,140,0.85)';
    for (const [y, r] of S.hits) ctx.fillRect(scx - 5 + r * 10, midY + y * H / 2, 1.6, 1.6);
    // histogram to the right of the screen
    const hx = scx + 10, hw = A.x + A.w - hx;
    const m = Math.max(1, ...S.bins);
    ctx.fillStyle = 'rgba(255,210,63,0.75)';
    S.bins.forEach((v, i) => { const bh = H / S.bins.length; ctx.fillRect(hx, midY - H / 2 + i * bh, (v / m) * hw, Math.max(1, bh - 0.5)); });
    label(ctx, `${S.hits.length} electrons`, scx - 6, A.y + 10, 11, C.muted, '600', 'right');
    const msg = S.slits === 1 ? 'One slit: a single bright band' : S.det ? 'Watching which slit → the stripes vanish' : 'One electron at a time still makes stripes';
    label(ctx, msg, A.x, A.y + A.h - 2, 12, S.det ? '#ff9f43' : C.prob, '600');
  },
  chips(o, S) { return [[S.slits === 2 ? 'Two slits' : 'One slit', 'slits'], ['Detector', 'det', S.det], ['Fire ×200', 'f200'], ['Clear', 'clear']]; },
  act(o, S, a) {
    if (a === 'slits') S.slits = S.slits === 2 ? 1 : 2;
    if (a === 'det') S.det = !S.det;
    if (a === 'f200') { this.fire(S, 200); return; }
    S.hits = []; S.bins.fill(0);
  },
  press(o, S) { this.fire(S, 1); return 'chip'; },
};

// ---------- 4. qubit ----------
const qubitKind = {
  init(o) {
    const a = o.p.a || [1, 0], b = o.p.b || [0, 0];
    return { a: a.slice(), b: b.slice(), tally: [0, 0], flash: 0, last: null };
  },
  bloch(S) {
    const ra = Math.hypot(...S.a), rb = Math.hypot(...S.b);
    const th = 2 * Math.atan2(rb, ra);
    const ph = Math.atan2(S.b[1], S.b[0]) - Math.atan2(S.a[1], S.a[0]);
    return [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
  },
  draw(ctx, o, S, A, t) {
    const L0 = o.p.cat ? '😺 awake' : o.p.spin ? '↑ spin up' : '|0⟩';
    const L1 = o.p.cat ? '💤 asleep' : o.p.spin ? '↓ spin down' : '|1⟩';
    label(ctx, (o.p.src || '') + (o.p.norm === false ? '   (scaled so the chances add to 1)' : ''), A.x, A.y + 8, 12, C.muted);
    const R = Math.min(A.h * 0.36, A.w * 0.24);
    const cx = A.x + R + 18, cy = A.y + A.h / 2 + 6;
    // sphere
    const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
    g.addColorStop(0, 'rgba(95,182,255,0.25)'); g.addColorStop(1, 'rgba(95,182,255,0.05)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.3, 0, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.stroke();
    const proj = ([x, y, z]) => [cx + R * (y * 0.94 - x * 0.34), cy - R * (z * 0.94 - x * 0.2)];
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([3, 4]);
    for (const v of [[0, 0, 1], [1, 0, 0], [0, 1, 0]]) { const [x0, y0] = proj(v.map((c) => -c)), [x1, y1] = proj(v); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    ctx.setLineDash([]);
    label(ctx, L0, cx, cy - R - 8, 13, C.text, '600', 'center');
    label(ctx, L1, cx, cy + R + 18, 13, C.text, '600', 'center');
    // state arrow (eases toward the true state)
    const target = this.bloch(S);
    S.v = S.v || target.slice();
    for (let i = 0; i < 3; i++) S.v[i] += (target[i] - S.v[i]) * 0.18;
    const [ex, ey] = proj(S.v);
    ctx.strokeStyle = C.prob; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.fillStyle = C.prob; ctx.beginPath(); ctx.arc(ex, ey, 6, 0, TAU); ctx.fill();
    ctx.lineWidth = 1;
    if (S.flash && t - S.flash < 0.8) { const a = 1 - (t - S.flash) / 0.8; ctx.fillStyle = `rgba(255,255,255,${a * 0.6})`; ctx.beginPath(); ctx.arc(ex, ey, 10 + 26 * (1 - a), 0, TAU); ctx.fill(); }
    // probabilities and what measuring gave
    const bx = cx + R + 40, bw = A.x + A.w - bx;
    const p0 = S.a[0] ** 2 + S.a[1] ** 2, p1 = 1 - p0;
    const bar = (y, p, name, n, col) => {
      label(ctx, name, bx, y - 6, 13, C.text, '600');
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(bx, y, bw, 16);
      ctx.fillStyle = col; ctx.fillRect(bx, y, bw * p, 16);
      label(ctx, Math.round(p * 100) + '%', bx + bw - 2, y + 13, 12, '#fff', '700', 'right');
      const tot = S.tally[0] + S.tally[1];
      if (tot) label(ctx, `measured ${n} time${n === 1 ? '' : 's'} (${Math.round((n / tot) * 100)}%)`, bx, y + 32, 11, C.muted);
    };
    bar(A.y + 46, p0, 'chance of ' + L0, S.tally[0], C.re);
    bar(A.y + 46 + Math.min(80, A.h * 0.36), p1, 'chance of ' + L1, S.tally[1], C.im);
    const msg = S.last == null ? 'Measuring forces a definite answer' : `Got ${S.last ? L1 : L0} — the superposition collapsed. Measure again: same answer. Reset to try again.`;
    label(ctx, msg, A.x, A.y + A.h - 2, 12, S.last == null ? C.muted : C.prob, '600');
  },
  measure(o, S, many) {
    if (many) {
      const a = o.p.a || [1, 0];
      const p0 = a[0] ** 2 + a[1] ** 2;
      for (let i = 0; i < many; i++) S.tally[Math.random() < p0 ? 0 : 1]++;
      return;
    }
    const p0 = S.a[0] ** 2 + S.a[1] ** 2;
    const r = Math.random() < p0 ? 0 : 1;
    S.tally[r]++;
    S.last = r;
    S.a = r ? [0, 0] : [1, 0]; S.b = r ? [1, 0] : [0, 0];
    S.flash = performance.now() / 1000;
  },
  chips(o, S) { return [['Measure', 'm'], ['×100 fresh', 'm100'], ['H', 'H'], ['X', 'X'], ['Z', 'Z'], ['Reset', 'reset']]; },
  act(o, S, a) {
    const k = Math.SQRT1_2;
    if (a === 'm') this.measure(o, S);
    if (a === 'm100') this.measure(o, S, 100);
    if (a === 'H') { const A0 = S.a, B0 = S.b; S.a = [k * (A0[0] + B0[0]), k * (A0[1] + B0[1])]; S.b = [k * (A0[0] - B0[0]), k * (A0[1] - B0[1])]; S.last = null; }
    if (a === 'X') { [S.a, S.b] = [S.b, S.a]; S.last = null; }
    if (a === 'Z') { S.b = [-S.b[0], -S.b[1]]; S.last = null; }
    if (a === 'reset') { const s = this.init(o); Object.assign(S, s, { tally: [0, 0] }); }
  },
  press(o, S) { this.measure(o, S); return 'chip'; },
};

// ---------- 5. entanglement ----------
const entKind = {
  init(o) { return { tally: [0, 0, 0, 0], res: null, at: 0 }; },
  draw(ctx, o, S, A, t) {
    const amps = o.p.amps || [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    const ent = Math.abs(amps[0] * amps[3] - amps[1] * amps[2]) > 1e-3;
    label(ctx, o.p.src || '', A.x, A.y + 8, 12, C.muted);
    const cy = A.y + A.h * 0.36, r = Math.min(34, A.h * 0.16);
    const xa = A.x + A.w * 0.2, xb = A.x + A.w * 0.8;
    if (ent && S.res == null) {
      ctx.strokeStyle = 'rgba(192,139,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath();
      for (let X = xa + r; X <= xb - r; X += 3) { const Y = cy + Math.sin((X - xa) / 9 - t * 5) * 6; X === xa + r ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); }
      ctx.stroke(); ctx.lineWidth = 1;
      label(ctx, 'entangled', (xa + xb) / 2, cy - 14, 12, '#c08bff', '600', 'center');
    }
    const ball = (x, name, bit) => {
      const g = ctx.createRadialGradient(x - r * 0.3, cy - r * 0.3, 2, x, cy, r);
      g.addColorStop(0, bit == null ? '#c08bff' : bit ? '#ff7ac6' : '#5fb6ff'); g.addColorStop(1, 'rgba(30,40,50,0.9)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, r, 0, TAU); ctx.fill();
      label(ctx, bit == null ? '?' : String(bit), x, cy + 8, 24, '#fff', '700', 'center');
      label(ctx, name, x, cy + r + 18, 12, C.muted, '600', 'center');
    };
    const res = S.res;
    ball(xa, 'particle A', res == null ? null : res >> 1);
    ball(xb, 'particle B (far away)', res == null ? null : res & 1);
    // tallies
    const by = A.y + A.h * 0.66, bw = A.w / 4 - 10, tot = S.tally.reduce((a, b) => a + b, 0) || 1;
    ['00', '01', '10', '11'].forEach((k, i) => {
      const x = A.x + i * (bw + 10) + 5, p = amps[i] ** 2;
      ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(x, by, bw, 14);
      ctx.fillStyle = C.prob; ctx.fillRect(x, by, bw * (S.tally[i] / tot), 14);
      label(ctx, `|${k}⟩  ${Math.round(p * 100)}%  · seen ${S.tally[i]}`, x, by - 5, 11, C.text, '600');
    });
    const msg = ent ? 'Measure A and B is decided at once — the results always match their pairing' : 'Not entangled: A and B are independent';
    label(ctx, msg, A.x, A.y + A.h - 2, 12, C.prob, '600');
  },
  measure(o, S, k = 1) {
    const amps = o.p.amps || [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    for (let j = 0; j < k; j++) { const r = sampleFrom(amps.map((a) => a * a)); S.tally[r]++; S.res = r; }
  },
  chips() { return [['Measure', 'm'], ['×100', 'm100'], ['Reset', 'reset']]; },
  act(o, S, a) {
    if (a === 'm') this.measure(o, S, 1);
    if (a === 'm100') this.measure(o, S, 100);
    if (a === 'reset') { S.res = null; S.tally = [0, 0, 0, 0]; }
  },
  press(o, S) { this.measure(o, S, 1); return 'chip'; },
};

// ---------- 6. hydrogen orbitals ----------
const orbCache = new Map();
function laguerre(k, a, x) {
  let L0 = 1, L1 = 1 + a - x;
  if (k === 0) return L0;
  for (let i = 1; i < k; i++) { const L2 = ((2 * i + 1 + a - x) * L1 - (i + a) * L0) / (i + 1); L0 = L1; L1 = L2; }
  return L1;
}
function legendre(l, x) {
  let P0 = 1, P1 = x;
  if (l === 0) return P0;
  for (let i = 1; i < l; i++) { const P2 = ((2 * i + 1) * x * P1 - i * P0) / (i + 1); P0 = P1; P1 = P2; }
  return P1;
}
function orbitalImage(n, l) {
  const key = n + ':' + l;
  if (orbCache.has(key)) return orbCache.get(key);
  const G = 180, ext = n * n * 2.2 + 3;
  const vals = new Float32Array(G * G);
  let mx = 0;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const x = ((i + 0.5) / G * 2 - 1) * ext, z = -((j + 0.5) / G * 2 - 1) * ext;
    const r = Math.hypot(x, z) || 1e-6, rho = 2 * r / n;
    const R = Math.pow(rho, l) * Math.exp(-rho / 2) * laguerre(n - l - 1, 2 * l + 1, rho);
    const v = R * legendre(l, z / r);
    vals[j * G + i] = v;
    mx = Math.max(mx, v * v);
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = G;
  const c2 = cv.getContext('2d');
  const img = c2.createImageData(G, G);
  const pts = [];
  for (let k = 0; k < G * G; k++) {
    const v = vals[k], d = Math.pow((v * v) / mx, 0.42);
    const pos = v >= 0;
    img.data[k * 4] = pos ? 95 : 255; img.data[k * 4 + 1] = pos ? 182 : 159; img.data[k * 4 + 2] = pos ? 255 : 67;
    img.data[k * 4 + 3] = Math.round(255 * Math.min(1, d * 1.15));
    if (pts.length < 500 && Math.random() < (v * v) / mx * 0.06) pts.push([(k % G) / G, Math.floor(k / G) / G]);
  }
  c2.putImageData(img, 0, 0);
  const out = { cv, ext, pts };
  orbCache.set(key, out);
  return out;
}
const orbitalKind = {
  init() { return {}; },
  draw(ctx, o, S, A, t) {
    const { n, l } = o.p;
    const name = n + 'spdf'[l];
    label(ctx, `${name} orbital · n = ${n}, l = ${l} · blue and orange are opposite signs of ψ`, A.x, A.y + 8, 12, C.muted);
    const sz = Math.min(A.w * 0.62, A.h - 24);
    const X = A.x + (A.w - sz) / 2, Y = A.y + 18 + (A.h - 24 - sz) / 2;
    const im = orbitalImage(n, l);
    ctx.save();
    ctx.globalAlpha *= 0.92 + 0.08 * Math.sin(t * 1.6);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(im.cv, X, Y, sz, sz);
    ctx.restore();
    // twinkling "where the electron might be" dots
    ctx.fillStyle = '#fff';
    im.pts.forEach(([u, v], i) => {
      const a = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7);
      if (a > 0.85) { ctx.globalAlpha = (a - 0.85) * 5; ctx.fillRect(X + u * sz, Y + v * sz, 2, 2); }
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff4f63'; ctx.beginPath(); ctx.arc(X + sz / 2, Y + sz / 2, 3, 0, TAU); ctx.fill();
    // scale bar
    const a0 = sz / (2 * im.ext);
    ctx.strokeStyle = C.muted; ctx.beginPath(); ctx.moveTo(X + 4, Y + sz - 6); ctx.lineTo(X + 4 + a0 * 5, Y + sz - 6); ctx.stroke();
    label(ctx, '5 Bohr radii', X + 4, Y + sz - 10, 10, C.muted);
    label(ctx, ['s: a sphere', 'p: two lobes', 'd: four lobes / a ring', 'f: six lobes'][l] + (n - l - 1 ? ` · ${n - l - 1} radial node${n - l - 1 > 1 ? 's' : ''}` : ''), A.x, A.y + A.h - 2, 12, C.prob, '600');
  },
  chips(o) { return [['n −', 'dn'], ['n +', 'up'], ['s', 's', o.p.l === 0], ['p', 'p', o.p.l === 1], ['d', 'd', o.p.l === 2], ['f', 'f', o.p.l === 3]]; },
  act(o, S, a) {
    if (a === 'dn') o.p.n = Math.max(o.p.l + 1, o.p.n - 1);
    if (a === 'up') o.p.n = Math.min(5, o.p.n + 1);
    const l = 'spdf'.indexOf(a);
    if (l >= 0) { o.p.l = l; if (o.p.n <= l) o.p.n = l + 1; }
  },
};

// ---------- 7. energy levels and photons (hydrogen) ----------
const levelsKind = {
  init() { return { n: 1, photons: [], lines: [], auto: true, next: 1 }; },
  E: (n) => -13.6 / (n * n),
  jump(S, to, t) {
    if (to === S.n) return;
    const dE = Math.abs(this.E(to) - this.E(S.n));
    const nm = 1240 / dE;
    S.photons.push({ t0: t, emit: to < S.n, nm, from: S.n, to });
    if (to < S.n) { S.lines.push(nm); if (S.lines.length > 60) S.lines.shift(); }
    S.n = to;
  },
  draw(ctx, o, S, A, t) {
    label(ctx, 'Eₙ = −13.6 eV / n²  ·  photon energy E = hf = hc/λ', A.x, A.y + 8, 12, C.muted);
    const L = { x: A.x, y: A.y + 22, w: A.w * 0.56, h: A.h - 70 };
    const yOf = (n) => L.y + L.h - ((this.E(n) + 13.6) / 13.6) * L.h * 0.97;
    for (let n = 1; n <= 6; n++) {
      const Y = yOf(n);
      ctx.strokeStyle = n === S.n ? C.level : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = n === S.n ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(L.x + 40, Y); ctx.lineTo(L.x + L.w, Y); ctx.stroke();
      if (n <= 3) label(ctx, `n=${n}   ${this.E(n).toFixed(2)} eV`, L.x, Y - 3, 10, n === S.n ? C.level : C.muted);
      else if (n === 4) label(ctx, 'n=4, 5, 6 …  → 0 eV', L.x, yOf(6) - 4, 10, S.n >= 4 ? C.level : C.muted);
    }
    ctx.lineWidth = 1;
    S._yOf = yOf; S._L = L;
    // automatic: absorb a photon, then fall back down step by step
    if (S.auto) {
      if (!S.wait) S.wait = t + 1.2;
      if (t > S.wait) {
        if (S.n === 1) this.jump(S, 3 + Math.floor(Math.random() * 3), t);
        else this.jump(S, Math.random() < 0.5 ? 1 : 1 + Math.floor(Math.random() * (S.n - 1)), t);
        S.wait = t + 1.4;
      }
    }
    // electron
    const ex = L.x + L.w * 0.62, ey = yOf(S.n);
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 12);
    g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(95,182,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ex, ey, 12, 0, TAU); ctx.fill();
    // photons
    S.photons = S.photons.filter((p) => t - p.t0 < 1.6);
    for (const p of S.photons) {
      const k = (t - p.t0) / 1.6, col = wavelengthColor(p.nm);
      const y0 = yOf(p.emit ? p.to : p.to);
      const x0 = p.emit ? ex + k * (A.x + A.w - ex) * 0.9 : A.x + A.w * 0.0 + k * (ex - A.x);
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 30; i++) { const X = x0 - 30 + i * 2, Y = y0 + Math.sin(i * 1.1 - t * 20) * 5; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      ctx.stroke(); ctx.lineWidth = 1;
      if (p.emit) label(ctx, `${Math.round(p.nm)} nm${p.nm < 380 ? ' (UV)' : p.nm > 750 ? ' (IR)' : ''}`, x0, y0 - 10, 11, col, '600', 'center');
    }
    // spectrum
    const sy = A.y + A.h - 40, sw = A.w, sx = A.x;
    const grad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
    for (let i = 0; i <= 10; i++) grad.addColorStop(i / 10, wavelengthColor(380 + i * 37));
    ctx.globalAlpha = 0.12; ctx.fillStyle = grad; ctx.fillRect(sx, sy, sw, 18); ctx.globalAlpha = 1;
    for (const nm of S.lines) {
      if (nm < 380 || nm > 750) continue;
      const X = sx + ((nm - 380) / 370) * sw;
      ctx.fillStyle = wavelengthColor(nm); ctx.fillRect(X - 1, sy, 3, 18);
    }
    label(ctx, '380 nm', sx, sy + 30, 10, C.muted);
    label(ctx, 'visible emission lines (Balmer series) build up here', sx + sw / 2, sy + 30, 10, C.muted, '', 'center');
    label(ctx, '750 nm', sx + sw, sy + 30, 10, C.muted, '', 'right');
  },
  press(o, S, lx, ly, A) {
    if (!S._yOf) return false;
    let best = 1, bd = 1e9;
    for (let n = 1; n <= 6; n++) { const d = Math.abs(S._yOf(n) - (ly + A.y)); if (d < bd) { bd = d; best = n; } }
    if (bd < 16) { S.auto = false; this.jump(S, best, performance.now() / 1000); return 'chip'; }
    return false;
  },
  chips(o, S) { return [['Excite', 'up'], ['Auto', 'auto', S.auto], ['Clear spectrum', 'clear']]; },
  act(o, S, a) {
    const t = performance.now() / 1000;
    if (a === 'up') { S.auto = false; this.jump(S, Math.min(6, S.n + 1 + Math.floor(Math.random() * 2)), t); }
    if (a === 'auto') { S.auto = !S.auto; S.wait = 0; }
    if (a === 'clear') S.lines = [];
  },
};

// ---------- 8. uncertainty ----------
const uncertKind = {
  init() { return { s: 0.5, hand: false }; },
  draw(ctx, o, S, A, t) {
    if (!S.hand) S.s = 0.55 + 0.35 * Math.sin(t * 0.7);
    const sx = S.s, sp = 1 / (2 * sx);
    label(ctx, 'Δx · Δp ≥ ħ/2  —  drag left/right to squeeze the particle', A.x, A.y + 8, 12, C.muted);
    const W = (A.w - 20) / 2, H = A.h - 92, top = A.y + 34;
    const plot = (x0, sig, col, name, sym) => {
      const base = top + H;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.moveTo(x0, base); ctx.lineTo(x0 + W, base); ctx.stroke();
      ctx.fillStyle = col; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.moveTo(x0, base);
      const peak = Math.min(sx, sp); // the narrower curve reaches the top
      for (let i = 0; i <= 100; i++) { const u = (i / 100) * 6 - 3; const v = Math.exp(-u * u / (2 * sig * sig)) / sig; ctx.lineTo(x0 + (i / 100) * W, base - (v * peak) * H * 0.9); }
      ctx.lineTo(x0 + W, base); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      const half = (sig / 6) * W;
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0 + W / 2 - half, base + 10); ctx.lineTo(x0 + W / 2 + half, base + 10); ctx.stroke(); ctx.lineWidth = 1;
      label(ctx, `${sym} = ${fmtNum(sig)}`, x0 + W / 2, base + 26, 12, col, '700', 'center');
      label(ctx, name, x0, top - 6, 13, C.text, '600');
    };
    plot(A.x, sx, C.re, 'Where it is (position)', 'Δx');
    plot(A.x + W + 20, sp, C.im, 'How it moves (momentum)', 'Δp');
    label(ctx, `Δx · Δp = ${fmtNum(sx * sp)} ħ  — never below ½ħ`, A.x, A.y + A.h - 2, 12, C.prob, '600');
  },
  press(o, S) { S.hand = true; return 'drag'; },
  drag(o, S, lx, ly, A) { S.s = Math.max(0.12, Math.min(1.4, 0.12 + (lx / A.w) * 1.3)); },
  chips(o, S) { return [['Narrower', 'n'], ['Wider', 'w'], ['Animate', 'a', !S.hand]]; },
  act(o, S, a) {
    if (a === 'n') { S.hand = true; S.s = Math.max(0.12, S.s * 0.75); }
    if (a === 'w') { S.hand = true; S.s = Math.min(1.4, S.s / 0.75); }
    if (a === 'a') S.hand = !S.hand;
  },
};

// ---------- 9. any ψ(x) ----------
const wavefnKind = {
  init(o) {
    const S = { a: 0.35, b: 0.65, err: null };
    try {
      let src = o.p.src.replace(/[ψΨ]/g, '').replace(/ħ/g, '1').replace(/·/g, '*');
      const f = compile(parseExpr(src));
      const hasL = /L/.test(src);
      S.x0 = hasL ? 0 : -4; S.x1 = hasL ? 1 : 4;
      const env = { n: 1, L: 1, a: 1, k: 1, A: 1, b: 1, c: 1, m: 1, w: 1, t: 0 };
      const N = 300, xs = [], ys = [];
      for (let i = 0; i < N; i++) { const x = S.x0 + (i / (N - 1)) * (S.x1 - S.x0); env.x = x; let v = f(env); if (!Number.isFinite(v)) v = 0; xs.push(x); ys.push(v); }
      let nn = 0; const dx = (S.x1 - S.x0) / (N - 1);
      for (const v of ys) nn += v * v * dx;
      if (!(nn > 0)) throw new Error('ψ is zero everywhere here');
      const k = 1 / Math.sqrt(nn);
      S.xs = xs; S.ys = ys.map((v) => v * k); S.dx = dx; S.Nconst = k;
    } catch (e) { S.err = e.message; }
    return S;
  },
  draw(ctx, o, S, A, t) {
    if (S.err) { label(ctx, 'Could not read ψ(x): ' + S.err, A.x, A.y + 20, 13, '#ff7a7a'); return; }
    label(ctx, `ψ(x) = ${o.p.src}   normalized: ∫|ψ|² dx = 1 (factor ${fmtNum(S.Nconst)})`, A.x, A.y + 8, 12, C.muted);
    const P = { x: A.x, y: A.y + 24, w: A.w, h: A.h - 50 };
    const ymax = Math.max(...S.ys.map(Math.abs)) || 1, pmax = ymax * ymax;
    const base = P.y + P.h * 0.62;
    const xOf = (i) => P.x + (i / (S.xs.length - 1)) * P.w;
    const ia = Math.round(S.a * (S.xs.length - 1)), ib = Math.round(S.b * (S.xs.length - 1));
    let prob = 0;
    for (let i = ia; i < ib; i++) prob += S.ys[i] ** 2 * S.dx;
    ctx.fillStyle = 'rgba(255,210,63,0.22)';
    ctx.beginPath(); ctx.moveTo(xOf(0), base);
    S.ys.forEach((v, i) => ctx.lineTo(xOf(i), base - (v * v / pmax) * P.h * 0.55));
    ctx.lineTo(xOf(S.ys.length - 1), base); ctx.fill();
    ctx.fillStyle = 'rgba(255,210,63,0.6)';
    ctx.beginPath(); ctx.moveTo(xOf(ia), base);
    for (let i = ia; i <= ib; i++) ctx.lineTo(xOf(i), base - (S.ys[i] ** 2 / pmax) * P.h * 0.55);
    ctx.lineTo(xOf(ib), base); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.moveTo(P.x, base); ctx.lineTo(P.x + P.w, base); ctx.stroke();
    ctx.strokeStyle = C.re; ctx.lineWidth = 2; ctx.beginPath();
    S.ys.forEach((v, i) => { const Y = base - (v / ymax) * P.h * 0.35; i ? ctx.lineTo(xOf(i), Y) : ctx.moveTo(xOf(i), Y); });
    ctx.stroke(); ctx.lineWidth = 1;
    for (const [f, nm] of [[S.a, 'a'], [S.b, 'b']]) {
      const X = P.x + f * P.w;
      ctx.strokeStyle = C.prob; ctx.beginPath(); ctx.moveTo(X, P.y); ctx.lineTo(X, base + 8); ctx.stroke();
      ctx.fillStyle = C.prob; ctx.beginPath(); ctx.arc(X, base + 12, 6, 0, TAU); ctx.fill();
      label(ctx, nm + ' = ' + fmtNum(S.x0 + f * (S.x1 - S.x0)), X, base + 32, 11, C.prob, '600', 'center');
    }
    label(ctx, `P(a ≤ x ≤ b) = ${fmtNum(prob)}  (${Math.round(prob * 100)}% chance)  — drag a or b`, A.x, A.y + A.h - 2, 12, C.prob, '600');
  },
  press(o, S, lx, ly, A) {
    if (S.err) return false;
    const f = lx / A.w;
    S.which = Math.abs(f - S.a) < Math.abs(f - S.b) ? 'a' : 'b';
    this.drag(o, S, lx, ly, A);
    return 'drag';
  },
  drag(o, S, lx, ly, A) {
    const f = Math.max(0, Math.min(1, lx / A.w));
    if (S.which === 'a') S.a = Math.min(f, S.b - 0.01); else S.b = Math.max(f, S.a + 0.01);
  },
  chips() { return [['Whole range', 'all'], ['Middle half', 'mid']]; },
  act(o, S, a) { if (a === 'all') { S.a = 0; S.b = 1; } if (a === 'mid') { S.a = 0.25; S.b = 0.75; } },
};

// what to look at while the panel plays, before its math appears
const WATCH_TXT = {
  box: 'Watch the wave in the box…', osc: 'Watch the wave in the well…', packet: 'Watch the packet move and spread…',
  tunnel: 'Watch the packet hit the wall…', slit: 'Watch where the electrons land…', qubit: 'Watch the state on the sphere…',
  entangle: 'Watch the two particles…', orbital: 'Watch where the electron can be…', levels: 'Watch the electron jump…',
  uncert: 'Watch one spread squeeze the other…', wavefn: 'Watch the wave…',
};
const KINDS = {
  box: stationary(false), osc: stationary(true), packet: packetKind, tunnel: packetKind,
  slit: slitKind, qubit: qubitKind, entangle: entKind, orbital: orbitalKind, levels: levelsKind,
  uncert: uncertKind, wavefn: wavefnKind, ...ELECTRO_KINDS,
};
for (const k of Object.values(KINDS)) if (!k.press) k.press = () => false;
export { panel, label, chips };
