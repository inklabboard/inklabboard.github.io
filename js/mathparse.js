// Expression / equation parser with implicit multiplication, function application
// without parentheses (sinx, Asinx+B, sin2x), compile-to-closure and pretty printing.

export const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  cot: (x) => 1 / Math.tan(x), sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x),
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  ln: Math.log, log: Math.log10, lg: Math.log10, exp: Math.exp,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, sign: Math.sign,
};
export const CONSTS = { pi: Math.PI, 'π': Math.PI, e: Math.E };
const NAMES = [...Object.keys(FUNCS), 'pi'].sort((a, b) => b.length - a.length);

function tokenize(src) {
  const s = src.replace(/\s+/g, '')
    .replace(/[×·∙*]/g, '*').replace(/[÷]/g, '/').replace(/[−–—]/g, '-')
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/∛/g, 'cbrt').replace(/√/g, 'sqrt').replace(/½/g, '(1/2)')
    .replace(/∑/g, 'Σ');
  // in an integral, "dx" closes it (no function name has a d in it)
  const S = s.includes('∫') ? s.replace(/d([a-z])(?![a-zA-Z(])/g, '§$1') : s;
  return lex(S);
}
function lex(s) {
  const toks = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const txt = s.slice(i, j);
      if ((txt.match(/\./g) || []).length > 1 || txt === '.') throw new Error('Bad number ' + txt);
      toks.push({ t: 'num', v: parseFloat(txt) });
      i = j;
    } else if (/[a-zA-Zπθ]/.test(c)) {
      let j = i;
      while (j < s.length && /[a-zA-Zπθ]/.test(s[j])) j++;
      splitIdent(s.slice(i, j)).forEach((n) => toks.push(n));
      i = j;
    } else if (c === '∫') { toks.push({ t: 'int' }); i++; }
    else if (c === 'Σ') { toks.push({ t: 'sum' }); i++; }
    else if (c === '§') { toks.push({ t: 'dvar', n: s[i + 1] }); i += 2; }
    else if ('+-*/^=(),|!'.includes(c)) {
      toks.push({ t: c });
      i++;
    } else if (c === '[' || c === '{') { toks.push({ t: '(' }); i++; }
    else if (c === ']' || c === '}') { toks.push({ t: ')' }); i++; }
    else throw new Error('Unexpected "' + c + '"');
  }
  return toks;
}
// "Asinx" -> A, sin, x ; "pi" -> const ; unknown letters are single-letter variables.
function splitIdent(run) {
  const out = [];
  let i = 0;
  while (i < run.length) {
    let hit = null;
    for (const n of NAMES) if (run.startsWith(n, i)) { hit = n; break; }
    if (hit) {
      out.push(hit === 'pi' ? { t: 'const', n: 'π' } : { t: 'fn', n: hit });
      i += hit.length;
    } else {
      const ch = run[i];
      if (ch === 'π') out.push({ t: 'const', n: 'π' });
      else if (ch === 'e') out.push({ t: 'const', n: 'e' });
      else out.push({ t: 'var', n: ch });
      i++;
    }
  }
  return out;
}

class Parser {
  constructor(toks) { this.toks = toks; this.i = 0; }
  peek(k = 0) { return this.toks[this.i + k]; }
  eat(t) {
    const tok = this.toks[this.i];
    if (!tok || (t && tok.t !== t)) throw new Error('Expected ' + (t || 'token'));
    this.i++;
    return tok;
  }
  startsPrimary(tok) { return tok && ['num', 'var', 'const', 'fn', '(', 'int', 'sum'].includes(tok.t); }
  expr() {
    let a = this.term();
    while (this.peek() && (this.peek().t === '+' || this.peek().t === '-')) {
      const op = this.eat().t;
      a = { k: 'bin', op, a, b: this.term() };
    }
    return a;
  }
  term() {
    let a = this.unary();
    for (;;) {
      const p = this.peek();
      if (p && (p.t === '*' || p.t === '/')) { this.eat(); a = { k: 'bin', op: p.t, a, b: this.unary() }; }
      else if (this.startsPrimary(p) || (p && p.t === '|' && this.absOpen === 0)) a = { k: 'bin', op: '*', a, b: this.power() };
      else break;
    }
    return a;
  }
  unary() {
    const p = this.peek();
    if (p && p.t === '-') { this.eat(); return { k: 'neg', a: this.unary() }; }
    if (p && p.t === '+') { this.eat(); return this.unary(); }
    return this.power();
  }
  power() {
    const base = this.postfix();
    if (this.peek() && this.peek().t === '^') {
      this.eat();
      return { k: 'pow', a: base, b: this.unary() };
    }
    return base;
  }
  postfix() {
    let a = this.primary();
    while (this.peek() && this.peek().t === '!') { this.eat(); a = { k: 'fn', n: 'fact', a }; }
    return a;
  }
  // argument of a function written without parentheses: chain of implicitly multiplied factors
  bareArg() {
    let a = this.power();
    for (;;) {
      const p = this.peek();
      if (p && (p.t === 'num' || p.t === 'var' || p.t === 'const') ) a = { k: 'bin', op: '*', a, b: this.power() };
      else break;
    }
    return a;
  }
  primary() {
    const tok = this.peek();
    if (!tok) throw new Error('Unexpected end');
    if (tok.t === 'num') { this.eat(); return { k: 'num', v: tok.v }; }
    if (tok.t === 'const') { this.eat(); return { k: 'const', n: tok.n }; }
    if (tok.t === 'var') { this.eat(); return { k: 'var', n: tok.n }; }
    if (tok.t === 'fn') {
      this.eat();
      let exp = null;
      if (this.peek() && this.peek().t === '^') { this.eat(); exp = this.postfix(); } // sin^2 x
      let arg;
      if (this.peek() && this.peek().t === '(') { this.eat('('); arg = this.expr(); this.eat(')'); }
      else arg = this.bareArg();
      const f = { k: 'fn', n: tok.n, a: arg };
      return exp ? { k: 'pow', a: f, b: exp } : f;
    }
    if (tok.t === '(') { this.eat('('); const e = this.expr(); this.eat(')'); return { k: 'paren', a: e }; }
    // ∫ f dx: the area under f from 0 to x, drawn as a curve of its own
    if (tok.t === 'int') {
      this.eat();
      if (!this.peek() || this.peek().t === 'dvar') throw new Error('∫ needs something to integrate, like ∫ x^2 dx');
      const a0 = this.expr(), a = a0.k === 'paren' ? a0.a : a0;
      let v = 'x';
      if (this.peek() && this.peek().t === 'dvar') v = this.eat().n;
      return { k: 'int', a, v };
    }
    // Σ(term, n, from, to)
    if (tok.t === 'sum') {
      this.eat();
      const bad = () => new Error('Σ needs what to add and a range, like Σ(n^2, n, 1, 10)');
      if (!this.peek() || this.peek().t !== '(') throw bad();
      this.eat('(');
      const a = this.expr();
      if (!this.peek() || this.peek().t !== ',') throw bad();
      this.eat(',');
      const vt = this.peek();
      if (!vt || vt.t !== 'var') throw bad();
      this.eat();
      if (!this.peek() || this.peek().t !== ',') throw bad();
      this.eat(',');
      const lo = this.expr();
      if (!this.peek() || this.peek().t !== ',') throw bad();
      this.eat(',');
      const hi = this.expr();
      this.eat(')');
      return { k: 'sum', a, v: vt.n, lo, hi };
    }
    if (tok.t === 'dvar') throw new Error('"d' + tok.n + '" needs a ∫ before it');
    if (tok.t === '|') {
      this.eat('|'); this.absOpen++;
      const e = this.expr();
      this.absOpen--; this.eat('|');
      return { k: 'fn', n: 'abs', a: e };
    }
    throw new Error('Unexpected "' + tok.t + '"');
  }
}

export function parseExpr(src) {
  const p = new Parser(tokenize(src));
  p.absOpen = 0;
  const e = p.expr();
  if (p.i < p.toks.length) throw new Error('Unexpected "' + p.toks[p.i].t + '"');
  return e;
}

function fact(n) {
  if (n < 0 || n > 170 || !Number.isFinite(n)) return NaN;
  n = Math.round(n);
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

// Compile AST into a closure f(env) where env = {x, y, ...params}
export function compile(node) {
  switch (node.k) {
    case 'num': { const v = node.v; return () => v; }
    case 'const': { const v = CONSTS[node.n]; return () => v; }
    case 'var': { const n = node.n; return (e) => e[n]; }
    case 'paren': return compile(node.a);
    case 'neg': { const a = compile(node.a); return (e) => -a(e); }
    case 'pow': {
      const a = compile(node.a), b = compile(node.b);
      return (e) => {
        const base = a(e), ex = b(e);
        if (base < 0 && !Number.isInteger(ex)) {
          // odd-root of negatives: x^(1/3)
          const inv = 1 / ex;
          if (Math.abs(inv - Math.round(inv)) < 1e-9 && Math.round(inv) % 2) return -Math.pow(-base, ex);
        }
        return Math.pow(base, ex);
      };
    }
    case 'bin': {
      const a = compile(node.a), b = compile(node.b);
      switch (node.op) {
        case '+': return (e) => a(e) + b(e);
        case '-': return (e) => a(e) - b(e);
        case '*': return (e) => a(e) * b(e);
        case '/': return (e) => a(e) / b(e);
      }
      break;
    }
    case 'fn': {
      const a = compile(node.a);
      const f = node.n === 'fact' ? fact : FUNCS[node.n];
      return (e) => f(a(e));
    }
    case 'int': {
      // Simpson's rule from 0 to x: smooth enough to draw, quick enough for every pixel of a graph
      const f = compile(node.a), v = node.v;
      return (e) => {
        const X = e[v];
        if (!Number.isFinite(X)) return NaN;
        if (X === 0) return 0;
        const N = 48, h = X / N, env = { ...e };
        let sum = 0;
        for (let i = 0; i <= N; i++) { env[v] = i * h; sum += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * f(env); }
        return (sum * h) / 3;
      };
    }
    case 'sum': {
      const f = compile(node.a), lo = compile(node.lo), hi = compile(node.hi), v = node.v;
      return (e) => {
        const a = Math.ceil(lo(e) - 1e-9), b = Math.floor(hi(e) + 1e-9);
        if (!Number.isFinite(a) || !Number.isFinite(b) || b - a > 100000) return NaN;
        const env = { ...e };
        let s = 0;
        for (let k = a; k <= b; k++) { env[v] = k; s += f(env); }
        return s;
      };
    }
  }
  throw new Error('bad node');
}

export function freeVars(node, set = new Set()) {
  if (!node) return set;
  if (node.k === 'sum') {
    const inner = freeVars(node.a);
    inner.delete(node.v);
    inner.forEach((x) => set.add(x));
    freeVars(node.lo, set); freeVars(node.hi, set);
    return set;
  }
  if (node.k === 'int') { freeVars(node.a, set); set.add(node.v); return set; }
  if (node.k === 'var') set.add(node.n);
  if (node.a) freeVars(node.a, set);
  if (node.b) freeVars(node.b, set);
  return set;
}

// ---------- printing ----------
const PREC = { '+': 1, '-': 1, '*': 2, '/': 2 };
export function toText(n) {
  switch (n.k) {
    case 'num': return fmtNum(n.v);
    case 'const': return n.n === 'π' ? 'pi' : n.n;
    case 'var': return n.n;
    case 'paren': return '(' + toText(n.a) + ')';
    case 'neg': return '-' + wrapT(n.a, 3);
    case 'pow': return wrapT(n.a, 4) + '^' + wrapT(n.b, 4);
    case 'fn': return n.n === 'fact' ? wrapT(n.a, 4) + '!' : n.n + '(' + toText(n.a) + ')';
    case 'int': return '∫(' + toText(n.a) + ')d' + n.v;
    case 'sum': return 'Σ(' + toText(n.a) + ',' + n.v + ',' + toText(n.lo) + ',' + toText(n.hi) + ')';
    case 'bin': {
      const p = PREC[n.op];
      const l = wrapT(n.a, p), r = wrapT(n.b, n.op === '-' || n.op === '/' ? p + 0.5 : p);
      if (n.op === '*') return l + (implicitOK(n) ? '' : '*') + r;
      return l + n.op + r;
    }
  }
}
function wrapT(n, p) {
  const s = toText(n);
  return nodePrec(n) < p ? '(' + s + ')' : s;
}
function nodePrec(n) {
  if (n.k === 'bin') return PREC[n.op];
  if (n.k === 'neg') return 3;
  if (n.k === 'pow') return 4;
  return 5;
}
function implicitOK(n) {
  const r = n.b;
  // "2x", "Ax", "2sin(x)", "x(…)"  — avoid "23" style ambiguity
  if (r.k === 'num') return false;
  if (n.a.k === 'num' || n.a.k === 'var' || n.a.k === 'const' || n.a.k === 'pow' || n.a.k === 'bin') return r.k !== 'num';
  return true;
}
export function fmtNum(v) {
  if (!Number.isFinite(v)) return String(v);
  if (Math.abs(v - Math.round(v)) < 1e-10) return String(Math.round(v));
  const s = v.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

// Pretty HTML (superscripts, π, ·)
export function toHTML(n) {
  switch (n.k) {
    case 'num': return fmtNum(n.v);
    case 'const': return n.n === 'π' ? 'π' : '<i>e</i>';
    case 'var': return '<i>' + n.n + '</i>';
    case 'paren': return '(' + toHTML(n.a) + ')';
    case 'neg': return '−' + wrapH(n.a, 3);
    case 'pow': return wrapH(n.a, 4) + '<sup>' + toHTML(n.b.k === 'paren' ? n.b.a : n.b) + '</sup>';
    case 'fn':
      if (n.n === 'fact') return wrapH(n.a, 4) + '!';
      if (n.n === 'sqrt') return '√<span class="ovl">' + toHTML(n.a) + '</span>';
      if (n.n === 'abs') return '|' + toHTML(n.a) + '|';
      return n.n + (simpleArg(n.a) ? ' ' + toHTML(n.a) : '(' + toHTML(n.a) + ')');
    case 'int': return '∫ ' + toHTML(n.a) + ' <i>d' + n.v + '</i>';
    case 'sum': return 'Σ(' + toHTML(n.a) + ', <i>' + n.v + '</i> = ' + toHTML(n.lo) + '…' + toHTML(n.hi) + ')';
    case 'bin': {
      const p = PREC[n.op];
      const l = wrapH(n.a, p), r = wrapH(n.b, n.op === '-' || n.op === '/' ? p + 0.5 : p);
      if (n.op === '*') return l + (implicitOK(n) ? '' : '·') + r;
      return l + ' ' + (n.op === '-' ? '−' : n.op) + ' ' + r;
    }
  }
}
function simpleArg(a) { return a.k === 'var' || a.k === 'num' || (a.k === 'bin' && a.op === '*' && a.a.k === 'num' && a.b.k === 'var'); }
function wrapH(n, p) {
  const s = toHTML(n);
  return nodePrec(n) < p ? '(' + s + ')' : s;
}

// Plain unicode label for canvas
export function toLabel(n) {
  return toHTML(n)
    .replace(/<sup>(.*?)<\/sup>/g, (_, s) => supify(s))
    .replace(/<[^>]+>/g, '');
}
const SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '−': '⁻', '+': '⁺', 'x': 'ˣ', 'n': 'ⁿ', '(': '⁽', ')': '⁾', ' ': '' };
function supify(s) {
  const plain = s.replace(/<[^>]+>/g, '');
  if ([...plain].every((c) => SUP[c] !== undefined)) return [...plain].map((c) => SUP[c]).join('');
  return '^(' + plain + ')';
}

// ---------- equations ----------
// Returns {ok, kind, lhs, rhs, fn, params, text, html, error}
// kind: 'y' (y=f(x)), 'x' (x=c / x=g(y)), 'implicit' (F(x,y)=0)
export function parseEquation(src) {
  try {
    let s = src.trim();
    if (!s) throw new Error('empty');
    // f(x)= / g(x)= notation
    const fm = s.match(/^([a-zA-Z])\s*\(\s*x\s*\)\s*=(.*)$/);
    let named = null;
    if (fm && fm[1] !== 'y') { named = fm[1]; s = 'y=' + fm[2]; }
    // inequalities: y < 2x+1, x^2+y^2 <= 9, y ≥ |x| → shaded region
    s = s.replace(/≤|=</g, '<=').replace(/≥|=>/g, '>=');
    const rel = s.match(/<=|>=|<|>/g);
    if (rel) {
      if (rel.length > 1) throw new Error('One inequality at a time');
      const op = rel[0];
      const [a, b] = s.split(op);
      if (b.includes('=') || a.includes('=')) throw new Error('Mixed = and inequality');
      const L0 = parseExpr(a), R0 = parseExpr(b);
      const vs = new Set([...freeVars(L0), ...freeVars(R0)]);
      if (!vs.has('x') && !vs.has('y')) throw new Error('No x or y');
      const L = compile(L0), R = compile(R0);
      const test = { '<': (d) => d < 0, '<=': (d) => d <= 0, '>': (d) => d > 0, '>=': (d) => d >= 0 }[op];
      const sym = { '<': '<', '<=': '≤', '>': '>', '>=': '≥' }[op];
      const esc = { '<': '&lt;', '<=': '≤', '>': '&gt;', '>=': '≥' }[op];
      return {
        ok: true, kind: 'ineq', op, strict: op.length === 1, lhs: L0, rhs: R0,
        fn: (e) => L(e) - R(e), test,
        params: [...vs].filter((v) => v !== 'x' && v !== 'y').sort(),
        text: toText(L0) + op + toText(R0),
        html: toHTML(L0) + ' ' + esc + ' ' + toHTML(R0),
        label: toLabel(L0) + ' ' + sym + ' ' + toLabel(R0),
      };
    }
    const parts = s.split('=');
    if (parts.length > 2) throw new Error('Too many "="');
    let lhs, rhs;
    if (parts.length === 1) { lhs = { k: 'var', n: 'y' }; rhs = parseExpr(parts[0]); }
    else { lhs = parseExpr(parts[0]); rhs = parseExpr(parts[1]); }
    const lv = freeVars(lhs), rv = freeVars(rhs);
    const all = new Set([...lv, ...rv]);
    const params = [...all].filter((v) => v !== 'x' && v !== 'y').sort();
    let kind, fn;
    if (lhs.k === 'var' && lhs.n === 'y' && !rv.has('y')) { kind = 'y'; fn = compile(rhs); }
    else if (rhs.k === 'var' && rhs.n === 'y' && !lv.has('y')) { kind = 'y'; fn = compile(lhs); [lhs, rhs] = [rhs, lhs]; }
    else if (lhs.k === 'var' && lhs.n === 'x' && !rv.has('x')) { kind = 'x'; fn = compile(rhs); }
    else {
      if (!all.has('x') && !all.has('y')) throw new Error('No x or y');
      kind = 'implicit';
      const L = compile(lhs), R = compile(rhs);
      fn = (e) => L(e) - R(e);
    }
    const lname = named ? named + '(x)' : null;
    const lhsH = lname ? '<i>' + named + '</i>(<i>x</i>)' : toHTML(lhs);
    const lhsT = lname || toText(lhs);
    const lhsL = lname || toLabel(lhs);
    return {
      ok: true, kind, lhs, rhs, fn, params,
      text: lhsT + '=' + toText(rhs),
      html: lhsH + ' = ' + toHTML(rhs),
      label: lhsL + ' = ' + toLabel(rhs),
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
