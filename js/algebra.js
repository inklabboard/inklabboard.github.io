// Movable math. A typed equation line can be worked with the hands:
//  • drag a number up/down to change it (the playground follows live),
//  • drag a term across "=" and it lands with the right sign on the other side,
//  • drag a coefficient (the 2 of 2x) across "=" to divide both sides by it,
//    or a denominator (the 3 of x/3) to multiply both sides,
//  • drop a term on a like term to combine them, or between terms to reorder.
// Every move is written out as a neat new step with a note of what happened, and
// steps typed by hand are checked: "−3 on both sides ✓" or "✗ doesn't follow".
// Single-unknown equations also get a balance scale on the playground.

import { isChemLine } from './chem.js';

// ---------- exact fractions ----------
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export function F(n, d = 1) {
  if (typeof n === 'string') {
    const m = n.match(/^(-?)(\d*)(?:\.(\d+))?$/);
    if (!m) return null;
    const dec = m[3] || '';
    return F((m[1] ? -1 : 1) * parseInt((m[2] || '0') + dec, 10), Math.pow(10, dec.length));
  }
  if (d < 0) { n = -n; d = -d; }
  if (!Number.isInteger(n) || !Number.isInteger(d)) { // floats: approximate
    const k = 1e6; return F(Math.round(n / d * k), k);
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}
const fadd = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d);
const fsub = (a, b) => F(a.n * b.d - b.n * a.d, a.d * b.d);
const fmul = (a, b) => F(a.n * b.n, a.d * b.d);
const fdiv = (a, b) => F(a.n * b.d, a.d * b.n);
const fneg = (a) => ({ n: -a.n, d: a.d });
const feq = (a, b) => a.n === b.n && a.d === b.d;
const fnum = (a) => a.n / a.d;
function fstr(a, dec) {
  if (a.d === 1) return String(a.n);
  if (dec) { const v = a.n / a.d; return String(+v.toFixed(4)); }
  return `${a.n}/${a.d}`;
}

// ---------- reading a line ----------
const MINUS = /[−–—]/g;
export function numbersIn(text) {
  const out = [];
  for (const m of text.matchAll(/\d+(?:\.\d+)?/g)) {
    const prev = text[m.index - 1];
    if (prev && /[a-zA-Z_]/.test(prev)) continue; // x2, a1 — part of a name
    out.push({ start: m.index, end: m.index + m[0].length, txt: m[0], dec: (m[0].split('.')[1] || '').length });
  }
  return out;
}

const TERM_RE = /^(\s*)(\d+(?:\.\d+)?)?\s*[*·×]?\s*((?:[a-zA-Zα-ωθ](?:\^\d+)?\s*)*?)\s*(?:\/\s*(\d+(?:\.\d+)?))?\s*$/d;
function parseSide(text, off) {
  const terms = [];
  let depth = 0, start = 0, sign = 1, signAt = -1;
  const push = (end) => {
    const raw = text.slice(start, end);
    if (!raw.trim()) return raw.trim() === '' && terms.length === 0 && start === 0 ? true : false;
    const t = { sign, signAt: signAt >= 0 ? off + signAt : -1, start: off + start, end: off + end, raw: raw.trim() };
    t.start += raw.length - raw.trimStart().length;
    t.end -= raw.length - raw.trimEnd().length;
    const m = raw.match(TERM_RE);
    if (m && (m[2] || m[3].trim())) {
      t.coef = m[2] ? F(m[2]) : F(1);
      t.vars = normVars(m[3]);
      t.den = m[4] ? F(m[4]) : null;
      if (m[2]) t.coefRange = [off + start + m.indices[2][0], off + start + m.indices[2][1]];
      if (m[4]) t.denRange = [off + start + m.indices[4][0], off + start + m.indices[4][1]];
      if (t.den && feq(t.den, F(0))) t.opaque = true;
    } else t.opaque = true;
    terms.push(t);
    return true;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if ((c === '+' || c === '-') && depth === 0) {
      const before = text.slice(0, i).trim();
      const last = before[before.length - 1];
      if (!before.length) { sign = c === '-' ? -1 : 1; signAt = i; start = i + 1; continue; }
      if (/[\^*/(×÷·e]/.test(last)) continue; // exponent or unary inside a product
      if (!push(i)) return null;
      sign = c === '-' ? -1 : 1; signAt = i; start = i + 1;
    }
  }
  if (depth !== 0) return null;
  if (!push(text.length) || !terms.length) return null;
  return terms;
}
function normVars(s) {
  const parts = (s || '').replace(/\s+/g, '').match(/[a-zA-Zα-ωθ](?:\^\d+)?/g) || [];
  const pow = {};
  for (const p of parts) { const [v, e] = p.split('^'); pow[v] = (pow[v] || 0) + (e ? +e : 1); }
  return Object.keys(pow).sort().map((v) => (pow[v] === 1 ? v : v + '^' + pow[v])).join('');
}

// equation line → { sides: [terms, terms], eq: index of "=", dec } or null
export function parseLine(text) {
  if (!text || text.includes('\n') || isChemLine(text)) return null;
  const t = text.replace(MINUS, '-');
  const eqs = [...t.matchAll(/=/g)];
  if (eqs.length !== 1 || /[<>≤≥]/.test(t)) return null;
  const e = eqs[0].index;
  // a leading label like "Step 2:" is left alone
  const lab = t.slice(0, e).match(/^[^=:]*:\s*/);
  const off = lab && /[a-z]{3,}/i.test(lab[0]) ? lab[0].length : 0;
  const L = parseSide(t.slice(off, e), off), R = parseSide(t.slice(e + 1), e + 1);
  if (!L || !R) return null;
  const all = [...L, ...R];
  if (!all.some((x) => x.vars || x.opaque) && all.length < 2) return null;
  // reject prose: long runs of letters that are not a single variable product
  if (all.some((x) => !x.opaque && x.vars.replace(/\^\d+/g, '').length > 3)) return null;
  return { text, sides: [L, R], eq: e, off, dec: /\d\.\d/.test(t) };
}

// ---------- writing a side back out ----------
function termStr(t, dec) {
  if (t.opaque) return t.raw.replace(/^[+-]\s*/, '');
  const c = t.den ? fdiv(t.coef, t.den) : t.coef;
  if (!t.vars) return fstr(c, dec);
  if (c.d === 1 || dec) return (c.n === 1 && c.d === 1 ? '' : fstr(c, dec)) + t.vars;
  return (c.n === 1 ? '' : c.n) + t.vars + '/' + c.d;
}
function sideStr(terms, dec) {
  if (!terms.length) return '0';
  return terms.map((t, i) => {
    const s = termStr(t, dec);
    if (i === 0) return (t.sign < 0 ? '-' : '') + s;
    return (t.sign < 0 ? ' - ' : ' + ') + s;
  }).join('');
}
const lineStr = (L, R, dec) => sideStr(L, dec) + ' = ' + sideStr(R, dec);
// signed value of a term's coefficient (den folded in)
const sval = (t) => { const c = t.den ? fdiv(t.coef, t.den) : t.coef; return t.sign < 0 ? fneg(c) : c; };
const mk = (vars, v) => ({ sign: v.n < 0 ? -1 : 1, coef: { n: Math.abs(v.n), d: v.d }, vars, den: null });
const clone = (t) => ({ ...t });
function simplify(terms) {
  const out = [];
  const idx = new Map();
  for (const t of terms) {
    if (t.opaque) { out.push(t); continue; }
    if (idx.has(t.vars)) { const i = idx.get(t.vars); out[i] = mk(t.vars, fadd(sval(out[i]), sval(t))); }
    else { idx.set(t.vars, out.length); out.push(mk(t.vars, sval(t))); }
  }
  return out.filter((t) => t.opaque || t.coef.n !== 0);
}
const describe = (t, dec) => { // "3", "2x", "(x+1)" with its sign
  const s = termStr(t, dec);
  return t.opaque && /[+-]/.test(s) ? '(' + s + ')' : s;
};

// ---------- what a press grabbed ----------
export function hitTerm(P, idx) {
  for (let s = 0; s < 2; s++) for (const t of P.sides[s]) {
    if (t.coefRange && t.vars && idx >= t.coefRange[0] && idx < t.coefRange[1]) return { side: s, term: t, part: 'coef' };
    if (t.denRange && idx >= t.denRange[0] - 1 && idx < t.denRange[1]) return { side: s, term: t, part: 'den' };
    if (idx >= Math.min(t.start, t.signAt >= 0 ? t.signAt : t.start) && idx < t.end) return { side: s, term: t, part: 'term' };
  }
  return null;
}
// drop slots between terms: [{side, k, at (char index)}]
export function dropSlots(P) {
  const out = [];
  P.sides.forEach((ts, s) => {
    ts.forEach((t, k) => out.push({ side: s, k, at: t.signAt >= 0 && k > 0 ? t.signAt : t.start }));
    out.push({ side: s, k: ts.length, at: ts[ts.length - 1].end, end: true });
  });
  return out;
}

// ---------- applying a move ----------
// grab: {side, term, part}; drop: {side, k} | {side, onTerm}
export function applyMove(P, grab, drop) {
  const dec = P.dec;
  const S = [P.sides[0].map(clone), P.sides[1].map(clone)];
  const gi = P.sides[grab.side].indexOf(grab.term);
  const src = grab.side, dst = drop.side;
  const T = S[src][gi];
  const name = describe(T, dec);
  // coefficient or denominator: divide / multiply both sides
  if (grab.part === 'coef' || grab.part === 'den') {
    const c = grab.part === 'coef' ? T.coef : T.den;
    const cs = fstr(c, dec);
    if (dst === src) return { ok: false, why: grab.part === 'coef' ? `Drag the ${cs} across the = to divide both sides by ${cs}` : `Drag the ${cs} across the = to multiply both sides by ${cs}` };
    if (S[src].length > 1) {
      const others = S[src].filter((x) => x !== T).map((x) => describe(x, dec)).join(' and ');
      return { ok: false, why: grab.part === 'coef'
        ? `The ${cs} only multiplies ${termStr(T, dec)}, not ${others}. Move ${others} to the other side first, then divide.`
        : `The ${cs} only divides ${termStr(T, dec)}. Move ${others} away first, then multiply.` };
    }
    let k = grab.part === 'coef' ? fdiv(F(1), T.sign < 0 ? fneg(c) : c) : c; // multiply both sides by k
    const kname = grab.part === 'coef' ? (T.sign < 0 ? `÷(−${cs})` : `÷${cs}`) : `×${cs}`;
    const scaled = S[dst].map((x) => {
      if (x.opaque) return { ...x, raw: `(${x.raw})` + (grab.part === 'coef' ? '/' + fstr(c, dec) : '·' + fstr(c, dec)) };
      return mk(x.vars, fmul(sval(x), k));
    });
    const lone = { sign: 1, coef: F(1), vars: T.vars, den: null };
    if (grab.part === 'den') { lone.coef = T.coef; lone.sign = T.sign; }
    S[src] = [lone]; S[dst] = simplify(scaled);
    return finish(S, `${kname} on both sides`, dec, true);
  }
  // a whole term
  if (dst === src) {
    if (drop.onTerm && drop.onTerm !== grab.term) {
      const U = S[src][P.sides[src].indexOf(drop.onTerm)];
      if (T.opaque || U.opaque || T.vars !== U.vars) {
        const what = (x) => (x.opaque ? describe(x, dec) : x.vars || 'plain numbers');
        return { ok: false, why: `${describe(T, dec)} and ${describe(U, dec)} aren’t like terms (${what(T)} vs ${what(U)}), so they can’t be combined` };
      }
      const sum = mk(T.vars, fadd(sval(T), sval(U)));
      const before = sideStr([U, T], dec).replace(/^-/, '−');
      const rest = S[src].map((x) => (x === U ? sum : x)).filter((x) => x !== T && (x.opaque || x.coef.n !== 0));
      S[src] = rest;
      return finish(S, `combined like terms: ${before} = ${sum.coef.n === 0 ? '0' : sideStr([sum], dec)}`, dec, false);
    }
    // reorder
    const arr = S[src].filter((x) => x !== T);
    let k = drop.k > gi ? drop.k - 1 : drop.k;
    arr.splice(Math.max(0, Math.min(arr.length, k)), 0, T);
    if (arr.every((x, i) => x === S[src][i])) return { ok: false, why: '', silent: true };
    S[src] = arr;
    return finish(S, 'reordered — a sum is the same in any order', dec, false);
  }
  // across the = : change its sign
  const moved = { ...T, sign: -T.sign };
  S[src] = S[src].filter((x) => x !== T);
  const before = sideStr([...S[dst].slice(0, drop.k), moved, ...S[dst].slice(drop.k)], dec);
  S[dst] = [...S[dst].slice(0, drop.k), moved, ...S[dst].slice(drop.k)];
  const op = T.sign > 0 ? `−${name}` : `+${name}`;
  const simp = simplify(S[dst]);
  let note = `${op} on both sides`;
  const after = sideStr(simp, dec);
  if (after !== before) note += ` · ${before.replace(/-/g, '−')} = ${after.replace(/-/g, '−')}`;
  S[dst] = simp;
  return finish(S, note, dec, true);
}
function finish(S, note, dec, newLine) {
  let [L, R] = S;
  const isVar1 = (ts) => ts.length === 1 && !ts[0].opaque && ts[0].vars && feq(ts[0].coef, F(1)) && ts[0].sign > 0 && !ts[0].den;
  const isConst = (ts) => ts.every((t) => !t.opaque && !t.vars);
  // organize: the unknown goes on the left once it stands alone
  if (isVar1(R) && isConst(L) && !isVar1(L)) { [L, R] = [R, L]; note += ' · sides swapped'; }
  if (isVar1(L) && isConst(R)) note += ` · ✓ solved: ${L[0].vars} = ${sideStr(R, dec)}`;
  return { ok: true, text: lineStr(L, R, dec), note, newLine };
}

// ---------- linear forms: a·x + b per side (one unknown) ----------
export function linearInfo(text) {
  const P = parseLine(text);
  if (!P) return null;
  let v = null;
  const form = (ts) => {
    let a = F(0), b = F(0);
    for (const t of ts) {
      if (t.opaque) return null;
      if (!t.vars) { b = fadd(b, sval(t)); continue; }
      if (!/^[a-zA-Zα-ωθ]$/.test(t.vars)) return null;
      if (v && v !== t.vars) return null;
      v = t.vars; a = fadd(a, sval(t));
    }
    return { a, b };
  };
  const L = form(P.sides[0]), R = form(P.sides[1]);
  if (!L || !R || !v) return null;
  const A = fsub(L.a, R.a), B = fsub(R.b, L.b);
  let sol = null, kind = 'one';
  if (A.n === 0) kind = B.n === 0 ? 'all' : 'none';
  else sol = fdiv(B, A);
  return { v, L, R, sol, kind, P };
}

// how did the student get from one line to the next?
export function checkStep(prevText, text) {
  const a = linearInfo(prevText), b = linearInfo(text);
  if (!a || !b || a.v !== b.v) return null;
  const dec = a.P.dec || b.P.dec;
  const same = (x, y) => feq(x.a, y.a) && feq(x.b, y.b);
  const fs = (x) => sideStr(simplify([mk(a.v, x.a), mk('', x.b)]), dec);
  const equiv = (() => {
    if (a.kind !== b.kind) return false;
    if (a.kind !== 'one') return true;
    return feq(a.sol, b.sol);
  })();
  if (!equiv) {
    const hint = a.kind === 'one' ? ` — the line above gives ${a.v} = ${fstr(a.sol, dec)}` : '';
    return { ok: false, note: `✗ doesn’t follow${hint}` };
  }
  const solved = b.kind === 'one' && ((feq(b.L.a, F(1)) && b.L.b.n === 0 && b.R.a.n === 0) || (feq(b.R.a, F(1)) && b.R.b.n === 0 && b.L.a.n === 0));
  const tail = solved ? ` · solved: ${a.v} = ${fstr(b.sol, dec)}` : '';
  if (same(b.L, a.R) && same(b.R, a.L) && !(same(b.L, a.L))) return { ok: true, note: '✓ sides swapped' + tail };
  if (same(b.L, a.L) && same(b.R, a.R)) return { ok: true, note: '✓ simplified' + tail };
  const dL = { a: fsub(b.L.a, a.L.a), b: fsub(b.L.b, a.L.b) }, dR = { a: fsub(b.R.a, a.R.a), b: fsub(b.R.b, a.R.b) };
  if (same(dL, dR)) {
    const neg = dL.a.n < 0 || (dL.a.n === 0 && dL.b.n < 0);
    const mag = neg ? { a: fneg(dL.a), b: fneg(dL.b) } : dL;
    let s = fs(mag);
    if (mag.a.n && mag.b.n) s = '(' + s + ')';
    return { ok: true, note: `✓ ${neg ? '−' : '+'}${s.replace(/-/g, '−')} on both sides` + tail };
  }
  // scaling
  const pairs = [[b.L.a, a.L.a], [b.L.b, a.L.b], [b.R.a, a.R.a], [b.R.b, a.R.b]];
  let k = null, okk = true;
  for (const [y, x] of pairs) {
    if (x.n === 0) { if (y.n !== 0) okk = false; continue; }
    const r = fdiv(y, x);
    if (!k) k = r; else if (!feq(k, r)) okk = false;
  }
  if (okk && k && !feq(k, F(1))) {
    const neg = (s, n) => (n < 0 ? '(−' + s + ')' : s);
    const note = Math.abs(k.n) === 1 && k.d > 1
      ? `✓ ÷${neg(String(k.d), k.n)} on both sides`
      : `✓ ×${neg(fstr({ n: Math.abs(k.n), d: k.d }, dec), k.n)} on both sides`;
    return { ok: true, note: note + tail };
  }
  return { ok: true, note: '✓ correct (a few steps at once)' + tail };
}

// ---------- balance scale ----------
export function drawBalance(ctx, o, x, y, w, h, now) {
  const info = linearInfo(o.eq || '');
  ctx.save();
  const born = Math.min(1, (now - (o._born || 0)) / 400);
  ctx.globalAlpha = born;
  ctx.fillStyle = 'rgba(12,17,22,0.92)'; ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill(); ctx.stroke();
  const font = (s, wgt = '') => `${wgt} ${s}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = '#e9eef2'; ctx.font = font(15, '700'); ctx.textAlign = 'left';
  ctx.fillText('Balance', x + 14, y + 24);
  ctx.font = font(15, '600'); ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'right';
  ctx.fillText(o.eq || '', x + w - 14, y + 24);
  if (!info) { ctx.restore(); return; }
  const { v, sol, kind, P } = info;
  // tilt: level when it balances; leans toward the heavier side when it can't
  const xv = kind === 'one' ? fnum(sol) : 1;
  const side = (ts) => ts.reduce((s, t) => s + fnum(sval(t)) * (t.vars ? xv : 1), 0);
  const diff = side(P.sides[0]) - side(P.sides[1]);
  const target = kind === 'none' ? Math.max(-0.22, Math.min(0.22, diff * 0.05)) : 0;
  o._tilt = (o._tilt || 0) + (target - (o._tilt || 0)) * 0.12;
  const cx = x + w / 2, py = y + h * 0.36, beam = w * 0.29;
  const ang = o._tilt;
  // stand
  ctx.fillStyle = '#56636d';
  ctx.beginPath(); ctx.moveTo(cx, py); ctx.lineTo(cx - 26, y + h - 58); ctx.lineTo(cx + 26, y + h - 58); ctx.closePath(); ctx.fill();
  ctx.fillRect(cx - 60, y + h - 60, 120, 6);
  // beam
  const ex = Math.cos(ang) * beam, ey = Math.sin(ang) * beam;
  ctx.strokeStyle = '#c9d3da'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - ex, py - ey); ctx.lineTo(cx + ex, py + ey); ctx.stroke();
  ctx.fillStyle = '#c9d3da'; ctx.beginPath(); ctx.arc(cx, py, 6, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 1;
  const pan = (px, ppy, ts, label) => {
    const pw = Math.min(w * 0.3, 220), drop = h * 0.22;
    ctx.strokeStyle = 'rgba(201,211,218,0.6)';
    ctx.beginPath(); ctx.moveTo(px, ppy); ctx.lineTo(px - pw / 2, ppy + drop); ctx.moveTo(px, ppy); ctx.lineTo(px + pw / 2, ppy + drop); ctx.stroke();
    ctx.strokeStyle = '#c9d3da'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px - pw / 2, ppy + drop); ctx.quadraticCurveTo(px, ppy + drop + 14, px + pw / 2, ppy + drop); ctx.stroke();
    ctx.lineWidth = 1;
    // items: x boxes, unit weights; negatives are balloons pulling up
    const items = [];
    for (const t of ts) {
      const val = sval(t), n = fnum(val), neg = n < 0, an = Math.abs(n);
      const many = Number.isInteger(an) && an <= (t.vars ? 6 : 10) && an > 0;
      const count = many ? an : 1;
      for (let i = 0; i < count; i++) items.push({ x: !!t.vars, neg, lab: many ? (t.vars ? v : '1') : (t.vars ? fstr({ n: Math.abs(val.n), d: val.d }, P.dec) + v : fstr({ n: Math.abs(val.n), d: val.d }, P.dec)) });
    }
    const up = items.filter((i) => i.neg), dn = items.filter((i) => !i.neg);
    let ix = px - pw / 2 + 8, row = 0;
    const base = ppy + drop - 2;
    dn.forEach((it) => {
      const bw = it.x ? 30 : 16, bh = it.x ? 30 : 16;
      ctx.font = font(it.x ? 14 : 10, '700');
      const ww = Math.max(bw, ctx.measureText(it.lab).width + 10);
      if (ix + ww > px + pw / 2 - 6) { ix = px - pw / 2 + 8; row++; }
      const by = base - bh - row * 32;
      ctx.fillStyle = it.x ? '#8b5cf6' : '#ffd23f';
      ctx.beginPath(); ctx.roundRect(ix, by, ww, bh, 4); ctx.fill();
      ctx.fillStyle = it.x ? '#fff' : '#3b2f00'; ctx.textAlign = 'center';
      ctx.fillText(it.lab, ix + ww / 2, by + bh / 2 + (it.x ? 5 : 4));
      ix += ww + 4;
    });
    up.forEach((it, i) => {
      const bx = px - pw / 2 + 24 + i * 30, by = ppy - 30 - (i % 2) * 14 + Math.sin(now / 500 + i) * 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(bx, by + 12); ctx.lineTo(bx + 4, ppy + drop - 4); ctx.stroke();
      ctx.fillStyle = '#ff5a5f'; ctx.beginPath(); ctx.ellipse(bx, by, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = font(10, '700'); ctx.textAlign = 'center';
      ctx.fillText('−' + it.lab, bx, by + 4);
    });
    ctx.fillStyle = '#94a2ad'; ctx.font = font(12, '600'); ctx.textAlign = 'center';
    ctx.fillText(label, px, ppy + drop + 30);
  };
  pan(cx - ex, py - ey, P.sides[0], 'left side');
  pan(cx + ex, py + ey, P.sides[1], 'right side');
  // what it says
  ctx.textAlign = 'left'; ctx.font = font(13, '600');
  let msg, col = '#ffd23f';
  if (kind === 'one') {
    const sv = fstr(sol, P.dec);
    const check = (ts) => ts.map((t, i) => { const c = fnum(sval(t)); const s = t.vars ? (Math.abs(c) === 1 ? (fnum(sol) < 0 ? '(' + sv + ')' : sv) : fmt(Math.abs(c)) + '·' + (fnum(sol) < 0 ? '(' + sv + ')' : sv)) : fmt(Math.abs(c)); return (i ? (c < 0 ? ' − ' : ' + ') : c < 0 ? '−' : '') + s; }).join('');
    msg = `Balanced when ${v} = ${sv}   ·   check: ${check(P.sides[0])} = ${fmt(side(P.sides[0]))} and ${check(P.sides[1])} = ${fmt(side(P.sides[1]))}`;
  } else if (kind === 'none') { msg = 'No value of ' + v + ' balances it — no solution'; col = '#ff9f43'; }
  else { msg = 'Always balanced — every ' + v + ' works'; col = '#3ddc97'; }
  ctx.fillStyle = col; ctx.fillText(msg, x + 14, y + h - 16, w - 28);
  ctx.restore();
}
const fmt = (v) => String(+v.toFixed(4));
