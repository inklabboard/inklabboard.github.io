// Electrostatics on the playground. Writing about charges, Coulomb's law, electric fields,
// potential, dipoles, Gauss's law or capacitors in the notes opens a live sandbox:
//   efield    point charges you can drag: field lines, a potential map with equipotentials,
//             the Coulomb force on every charge, and a probe that reads E and V anywhere
//   dipole    an electric dipole in a uniform field: forces, torque, potential energy; it swings
//   gauss     Gauss's law for a point charge, a shell, a solid sphere, a line and a sheet:
//             drag the Gaussian surface and watch q_enc, the flux and E(r)
//   capacitor a parallel-plate capacitor: drag the gap and the plate size, slide in a
//             dielectric, connect or remove the battery; C, Q, V, E and U update live
// SI units throughout (k = 8.99×10⁹ N·m²/C², ε₀ = 8.85×10⁻¹² F/m). The panels use the frame
// in quantum.js (title on top, chips along the bottom), so they move and save the same way.

const K = 8.9875517923e9, EPS0 = 8.8541878128e-12, TAU = Math.PI * 2;
const COL = {
  pos: '#ff6b6b', neg: '#4aa3ff', text: '#e9eef2', muted: '#94a2ad', probe: '#ffd23f',
  force: '#3ddc97', surf: '#c08bff', line: 'rgba(233,238,242,0.72)',
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function label(ctx, txt, x, y, size, color, weight = '', align = 'left') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(txt, x, y);
}
function arrow(ctx, x0, y0, x1, y1, color, width = 2, head = 7) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - Math.cos(a) * head * 0.6, y1 - Math.sin(a) * head * 0.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - Math.cos(a - 0.45) * head, y1 - Math.sin(a - 0.45) * head);
  ctx.lineTo(x1 - Math.cos(a + 0.45) * head, y1 - Math.sin(a + 0.45) * head);
  ctx.closePath(); ctx.fill(); ctx.lineWidth = 1;
}
// a translucent box behind lines of text so they read over field lines
function infoBox(ctx, lines, x, y, size = 12) {
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  const w = Math.max(...lines.map(([t]) => ctx.measureText(t).width)) + 14, h = lines.length * (size + 5) + 8;
  ctx.fillStyle = 'rgba(12,17,22,0.78)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  lines.forEach(([t, c], i) => label(ctx, t, x + 7, y + 4 + (i + 1) * (size + 5) - 4, size, c || COL.text, '600'));
  return h;
}

// ---------- numbers ----------
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export function sci(v, unit = '') {
  if (!Number.isFinite(v)) return ('∞ ' + unit).trim();
  if (v === 0) return ('0 ' + unit).trim();
  const a = Math.abs(v);
  if (a >= 0.01 && a < 1e4) return `${+v.toPrecision(3)} ${unit}`.trim();
  let e = Math.floor(Math.log10(a)), m = v / 10 ** e;
  if (Math.abs(+m.toFixed(2)) >= 10) { m /= 10; e++; }
  return `${+m.toFixed(2)} × 10${String(e).replace(/./g, (c) => SUP[c])} ${unit}`.trim();
}
const PRE = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
export function si(v, unit) {
  if (!Number.isFinite(v)) return '∞ ' + unit;
  if (v === 0) return '0 ' + unit;
  const a = Math.abs(v);
  for (const [f, p] of PRE) if (a >= f * 0.9995) return `${+(v / f).toPrecision(3)} ${p}${unit}`;
  return sci(v, unit);
}
const signed = (q, unit) => (q > 0 ? '+' : '') + si(q, unit);
const deg = (r) => Math.round((r * 180) / Math.PI);

// ---------- reading the notes ----------
const UNIT = { 'µ': 1e-6, u: 1e-6, micro: 1e-6, n: 1e-9, nano: 1e-9, p: 1e-12, pico: 1e-12, m: 1e-3, milli: 1e-3, '': 1 };
const LEN = { mm: 1e-3, cm: 1e-2, m: 1 };
const NUMW = { a: 1, an: 1, one: 1, single: 1, two: 2, pair: 2, three: 3, four: 4, five: 5, six: 6 };

function numSci(s) {
  s = s.replace(/\s+/g, '').replace(/[×x*]10\^?\(?([-+]?\d+)\)?/i, 'e$1');
  return parseFloat(s);
}

// "+2 µC", "q2 = -3 nC", "4 × 10^-6 C" → charges in coulombs (with the unit they were written in)
function readCharges(line) {
  const out = [];
  const re = /(?<![°\w.])([+-]?\s*\d+(?:\.\d+)?(?:\s*[×x*]\s*10\s*\^?\s*\(?\s*[-+]?\d+\s*\)?)?)\s*(µ|u|micro|nano|n|pico|p|milli|m)?\s*C\b/g;
  let m;
  while ((m = re.exec(line)) && out.length < 8) {
    const q = numSci(m[1]) * UNIT[m[2] || ''];
    if (Number.isFinite(q) && q !== 0) out.push({ q, unit: UNIT[m[2] || ''] });
  }
  return out;
}
// "+q and -q", "q, -2q, 3q" → relative charges
function readSymbolic(line) {
  const out = [];
  const re = /(?:^|[\s,(:=;])([+-])?\s*(\d+(?:\.\d+)?)?\s*q(?![\w₀-₉'’])/gi;
  let m;
  while ((m = re.exec(line)) && out.length < 8) {
    const v = (m[2] ? parseFloat(m[2]) : 1) * (m[1] === '-' ? -1 : 1);
    if (v) out.push(v);
  }
  return out;
}
function readLength(line, words) {
  const re = new RegExp(`(?:${words})[^\\d]{0,14}?(\\d+(?:\\.\\d+)?)\\s*(mm|cm|m)\\b`, 'i');
  const m = line.match(re) || line.match(/(\d+(?:\.\d+)?)\s*(mm|cm|m)\s+(?:apart|away|from\s+each\s+other)/i);
  return m ? parseFloat(m[1]) * LEN[m[2].toLowerCase()] : null;
}

const CONTEXT = /coulomb|electrostatic|electric(al)?\s+(field|force|potential|charges?|intensity|lines?)|equipotential|field\s+lines?|lines\s+of\s+force|point\s+charges?|test\s+charges?|like\s+charges|unlike\s+charges|opposite\s+charges|charges?\s+(attract|repel)|(attract|repel)\w*\s+(each\s+other\s+)?charges?|static\s+electricity|superposition\s+of\s+(electric\s+)?(forces|fields)|null\s+point|potential\s+due\s+to|\b(positive|negative|point|equal|identical)\s+(and\s+(a\s+)?(positive|negative)\s+)?charges\b|charges?\b[^.]*[+-]\s*\d*\s*q\b/;
const FORMULA = /\bF\s*=\s*k\s*\|?\s*q|\bE\s*=\s*k\s*\|?\s*q|\bV\s*=\s*k\s*q|1\s*\/\s*\(?\s*4\s*π\s*ε/i;

export function findElectro(raw) {
  const line = String(raw).replace(/[−–—]/g, '-').replace(/μ/g, 'µ').replace(/ε₀|epsilon\s*0|eps0|e0\b/gi, 'ε');
  const low = line.toLowerCase();
  if (/magnet|gravit|current\s+loop|solenoid/.test(low) && !/electric|charge/.test(low)) return null;

  // capacitors
  if (/capacit|parallel[-\s]plates?|dielectric/.test(low) || /\bC\s*=\s*(κ|k|K)?\s*ε\s*A/.test(line)) {
    return { kind: 'capacitor', p: capParams(line, low), title: 'Parallel-plate capacitor' };
  }
  // Gauss's law
  if (/gauss|electric\s+flux|flux\s+through|uniformly\s+charged|charged\s+(conducting\s+|insulating\s+|thin\s+|spherical\s+|solid\s+|hollow\s+)*(shell|sphere|sheet|plane|wire|rod|line|ball)|infinite(ly)?\s+(long\s+)?(line|wire|sheet|plane|rod)|line\s+charge|surface\s+charge|(linear|surface|volume)\s+charge\s+density/.test(low)
    || /[Φφ]\s*_?\s*E?\s*=\s*q/.test(line) || /∮\s*E/.test(line)) {
    return { kind: 'gauss', p: { src: gaussSource(low) }, title: 'Gauss’s law' };
  }
  // a dipole in a field
  if (/dipole/.test(low) && (/torque|uniform|external|in\s+an?\s+(electric\s+)?field|potential\s+energy|rotat|align|equilibrium/.test(low)) || /τ\s*=\s*p\s*[×x*·]?\s*E|\bU\s*=\s*-\s*p\s*[·.*]?\s*E/.test(line)) {
    const E = line.match(/E\s*=\s*(\d+(?:\.\d+)?(?:\s*[×x*]\s*10\s*\^?\s*\(?[-+]?\d+\)?)?)\s*(N\/C|V\/m)/);
    const th = line.match(/(?:θ|theta|angle)\s*(?:=|of|is)?\s*(\d+(?:\.\d+)?)\s*°?/i);
    return { kind: 'dipole', p: { E: E ? numSci(E[1]) : 1e5, theta: th ? parseFloat(th[1]) : 60 }, title: 'Dipole in a uniform field' };
  }
  if (/dipole/.test(low)) {
    const d = readLength(line, 'separation|separated\\s+by|apart|distance|length|2a\\s*=|d\\s*=');
    return { kind: 'efield', p: efieldParams([1e-6, -1e-6], 1e-6, d || 0.12), title: 'Electric dipole' };
  }

  // point charges
  const qs = readCharges(line);
  const tagged = /\bq\s*_?\s*\d?\s*=\s*[+-]?\s*\d/i.test(line) && qs.length;
  const smallUnit = qs.some((c) => c.unit < 1);
  if (!CONTEXT.test(low) && !FORMULA.test(line) && !tagged && !smallUnit) return null;

  const r = readLength(line, '\\br\\s*=|\\bd\\s*=|distance|separation|separated\\s+by|apart|\\bat\\b|side');
  let charges, unit = 1e-6;
  if (qs.length) { charges = qs.map((c) => c.q); unit = Math.min(...qs.map((c) => c.unit)); }
  else {
    const sym = readSymbolic(line);
    if (sym.length) charges = sym.map((v) => v * 1e-6);
    else charges = wordCharges(low).map((v) => v * 1e-6);
  }
  const title = charges.length === 2 && /coulomb|force|attract|repel/.test(low) ? 'Coulomb’s law'
    : /potential|equipotential/.test(low) ? 'Electric potential' : 'Electric field';
  return { kind: 'efield', p: efieldParams(charges, unit, r), title };
}

function wordCharges(low) {
  if (/equal\s+and\s+opposite|opposite\s+charges|unlike\s+charges|positive\s+and\s+(a\s+)?negative|negative\s+and\s+(a\s+)?positive|attract/.test(low)) return [1, -1];
  if (/like\s+charges|same\s+sign|repel/.test(low)) return /negative/.test(low) ? [-1, -1] : [1, 1];
  const m = low.match(/\b(a|an|one|single|two|pair|three|four|five|six)\s+(?:of\s+)?(?:equal\s+|identical\s+|positive\s+|negative\s+|point\s+)*charges?\b/);
  const sign = /negative/.test(low) && !/positive/.test(low) ? -1 : 1;
  if (m) return Array(NUMW[m[1]]).fill(sign);
  if (/coulomb|force/.test(low)) return [2, -1];
  if (/point\s+charge|test\s+charge|potential\s+due\s+to|E\s*=\s*k/.test(low)) return [sign];
  if (/static\s+electricity/.test(low)) return [1, -1];
  return [1, -1];
}

function efieldParams(qs, unit, r) {
  const n = qs.length;
  const sep = r || (n === 1 ? 0.2 : 0.3);
  let pos;
  if (n === 1) pos = [[0, 0]];
  else if (n === 2) pos = [[-sep / 2, 0], [sep / 2, 0]];
  else if (n === 3) { const h = sep * Math.sqrt(3) / 2; pos = [[-sep / 2, -h / 3], [sep / 2, -h / 3], [0, (2 * h) / 3]]; }
  else if (n === 4) pos = [[-sep / 2, -sep / 2], [sep / 2, -sep / 2], [sep / 2, sep / 2], [-sep / 2, sep / 2]];
  else pos = qs.map((_, i) => [Math.cos((i / n) * TAU) * sep * 0.6, Math.sin((i / n) * TAU) * sep * 0.6]);
  const Wm = n === 1 ? sep * 3 : n >= 4 ? sep * 2.6 : sep / 0.42;
  return { charges: qs.map((q, i) => ({ x: pos[i][0], y: pos[i][1], q })), unit, Wm, lines: true, pot: true };
}

function capParams(line, low) {
  const p = { A: 0.01, d: 0.002, k: 1, V: 12 };
  const A = line.match(/\bA\s*=\s*(\d+(?:\.\d+)?(?:\s*[×x*]\s*10\s*\^?\s*\(?[-+]?\d+\)?)?)\s*(cm\s*\^?\s*2|cm²|mm\s*\^?\s*2|mm²|m\s*\^?\s*2|m²)/);
  if (A) { const u = /cm/.test(A[2]) ? 1e-4 : /mm/.test(A[2]) ? 1e-6 : 1; p.A = clamp(numSci(A[1]) * u, 9e-4, 0.04); }
  const d = readLength(line, '\\bd\\s*=|separation|separated\\s+by|gap|apart|distance');
  if (d) p.d = clamp(d, 5e-4, 0.01);
  const k = line.match(/(?:κ|kappa|dielectric\s+constant|\bK)\s*(?:=|of|is)?\s*(\d+(?:\.\d+)?)/i);
  if (k) p.k = clamp(parseFloat(k[1]), 1, 10);
  else if (/dielectric/.test(low)) p.k = 4;
  const V = line.match(/(\d+(?:\.\d+)?)\s*(?:V|volts?)\b/);
  if (V) p.V = clamp(parseFloat(V[1]), 1, 1000);
  return p;
}

function gaussSource(low) {
  if (/sheet|plane|plate/.test(low)) return 'sheet';
  if (/wire|line|rod|cylinder/.test(low)) return 'wire';
  if (/shell|hollow|conducting\s+sphere/.test(low)) return 'shell';
  if (/sphere|ball/.test(low)) return 'sphere';
  return 'point';
}

// ---------- 1. charges, field lines and potential ----------
function fieldAt(ch, x, y) {
  let ex = 0, ey = 0, v = 0;
  for (const c of ch) {
    const dx = x - c.x, dy = y - c.y, r2 = dx * dx + dy * dy;
    if (r2 < 1e-12) continue;
    const r = Math.sqrt(r2), kq = K * c.q;
    ex += (kq * dx) / (r2 * r); ey += (kq * dy) / (r2 * r); v += kq / r;
  }
  return [ex, ey, v];
}
const geo = (S, A) => ({ ppm: A.w / S.Wm, cx: A.w / 2, cy: A.h / 2 + 8 });
const toL = (g, x, y) => [g.cx + x * g.ppm, g.cy - y * g.ppm];
const toW = (g, X, Y) => [(X - g.cx) / g.ppm, (g.cy - Y) / g.ppm];
const radius = (S, c) => 9 + 3 * Math.min(4, Math.abs(c.q) / S.unit);
const lineCount = (S, c) => Math.round(clamp((Math.abs(c.q) / S.unit) * 8, 6, 32));

function traceLine(S, g, A, x, y, dir) {
  const ch = S.ch, ds = 3.5 / g.ppm, pts = [toL(g, x, y)];
  for (let i = 0; i < 520; i++) {
    let [ex, ey] = fieldAt(ch, x, y), m = Math.hypot(ex, ey);
    if (!m) break;
    const mx = x + (dir * ex / m) * ds / 2, my = y + (dir * ey / m) * ds / 2;
    [ex, ey] = fieldAt(ch, mx, my); m = Math.hypot(ex, ey);
    if (!m) break;
    x += (dir * ex / m) * ds; y += (dir * ey / m) * ds;
    const P = toL(g, x, y);
    pts.push(P);
    if (P[0] < -30 || P[0] > A.w + 30 || P[1] < -30 || P[1] > A.h + 30) return { pts, end: -1 };
    for (let j = 0; j < ch.length; j++) {
      const c = ch[j];
      if (Math.sign(c.q) === -dir && Math.hypot(x - c.x, y - c.y) * g.ppm < radius(S, c) * 0.7) return { pts, end: j };
    }
  }
  return { pts, end: -1 };
}

function buildField(S, A) {
  const g = geo(S, A), ch = S.ch, out = { lines: [], contours: [], img: null };
  if (S.lines && ch.length) {
    const arrived = ch.map(() => 0);
    const seed = (i, dir, n, rot) => {
      const c = ch[i], r0 = (radius(S, c) + 1) / g.ppm;
      for (let k = 0; k < n; k++) {
        const a = ((k + rot) / n) * TAU;
        const t = traceLine(S, g, A, c.x + Math.cos(a) * r0, c.y + Math.sin(a) * r0, dir);
        if (t.end >= 0) arrived[t.end]++;
        out.lines.push(dir > 0 ? t.pts : t.pts.reverse());
      }
    };
    ch.forEach((c, i) => { if (c.q > 0) seed(i, 1, lineCount(S, c), 0.5); });
    ch.forEach((c, i) => {
      if (c.q >= 0) return;
      const need = lineCount(S, c) - arrived[i];
      if (need > 0) seed(i, -1, need, 0.25);
    });
  }
  if (S.pot && ch.length) {
    const step = 7, gx = Math.ceil(A.w / step) + 1, gy = Math.ceil(A.h / step) + 1;
    const V = new Float32Array(gx * gy);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
      const [x, y] = toW(g, i * step, j * step);
      V[j * gx + i] = fieldAt(ch, x, y)[2];
    }
    const Vref = (K * S.unit) / (0.12 * S.Wm);
    const cv = document.createElement('canvas');
    cv.width = gx; cv.height = gy;
    const c2 = cv.getContext('2d'), im = c2.createImageData(gx, gy);
    for (let k = 0; k < gx * gy; k++) {
      const v = V[k], t = Math.pow(clamp(Math.abs(v) / (Vref * 3), 0, 1), 0.55);
      const [r, gg, b] = v > 0 ? [255, 107, 107] : [74, 163, 255];
      im.data[k * 4] = r; im.data[k * 4 + 1] = gg; im.data[k * 4 + 2] = b; im.data[k * 4 + 3] = Math.round(t * 105);
    }
    c2.putImageData(im, 0, 0);
    out.img = { cv, w: (gx - 1) * step, h: (gy - 1) * step };
    const hasPos = ch.some((c) => c.q > 0), hasNeg = ch.some((c) => c.q < 0);
    const levels = [];
    for (const f of [0.35, 0.7, 1.4, 2.8, 5.6]) { if (hasPos) levels.push(Vref * f); if (hasNeg) levels.push(-Vref * f); }
    if (hasPos && hasNeg) levels.push(0);
    for (const L of levels) out.contours.push({ L, path: contour(V, gx, gy, step, L) });
  }
  return out;
}

// marching squares: one Path2D of segments where the potential crosses L
function contour(V, gx, gy, step, L) {
  const p = new Path2D();
  const lerp = (a, b) => (L - a) / (b - a);
  for (let j = 0; j < gy - 1; j++) for (let i = 0; i < gx - 1; i++) {
    const a = V[j * gx + i], b = V[j * gx + i + 1], c = V[(j + 1) * gx + i + 1], d = V[(j + 1) * gx + i];
    const pts = [];
    if ((a < L) !== (b < L)) pts.push([(i + lerp(a, b)) * step, j * step]);
    if ((b < L) !== (c < L)) pts.push([(i + 1) * step, (j + lerp(b, c)) * step]);
    if ((c < L) !== (d < L)) pts.push([(i + 1 - lerp(c, d)) * step, (j + 1) * step]);
    if ((d < L) !== (a < L)) pts.push([i * step, (j + 1 - lerp(d, a)) * step]);
    if (pts.length >= 2) { p.moveTo(pts[0][0], pts[0][1]); p.lineTo(pts[1][0], pts[1][1]); }
    if (pts.length === 4) { p.moveTo(pts[2][0], pts[2][1]); p.lineTo(pts[3][0], pts[3][1]); }
  }
  return p;
}

function netForces(ch) {
  return ch.map((c, i) => {
    let fx = 0, fy = 0;
    ch.forEach((d, j) => {
      if (i === j) return;
      const dx = c.x - d.x, dy = c.y - d.y, r2 = dx * dx + dy * dy;
      if (r2 < 1e-12) return;
      const f = (K * c.q * d.q) / r2, r = Math.sqrt(r2);
      fx += (f * dx) / r; fy += (f * dy) / r;
    });
    return [fx, fy];
  });
}

function niceLen(m) {
  const e = Math.floor(Math.log10(m)), b = m / 10 ** e;
  const n = (b >= 5 ? 5 : b >= 2 ? 2 : 1) * 10 ** e;
  return [n, n >= 1 ? `${+n.toPrecision(3)} m` : n >= 0.01 ? `${+(n * 100).toPrecision(3)} cm` : `${+(n * 1000).toPrecision(3)} mm`];
}

// watching: the charges are let go and move under their Coulomb forces (scaled so the motion
// shows in a few seconds), and little + test charges stream along the field; then everything
// glides back to where it was written and the numbers appear
function efieldIntro(S, A, g, ph, dt) {
  if (ph.intro && !S.drag) {
    if (!S.intro) {
      const F = netForces(S.ch).map(([x, y]) => Math.hypot(x, y));
      S.intro = { home: S.ch.map((c) => ({ ...c })), v: S.ch.map(() => [0, 0]), F0: Math.max(...F, 0), stop: false, back: 0 };
      S.dust = [];
    }
    const I = S.intro;
    if (S.ch.length >= 2 && I.F0 > 0 && !I.stop) {
      const F = netForces(S.ch), A0 = 0.05 * S.Wm;
      S.ch.forEach((c, i) => {
        I.v[i][0] += (F[i][0] / I.F0) * A0 * dt; I.v[i][1] += (F[i][1] / I.F0) * A0 * dt;
        c.x += I.v[i][0] * dt; c.y += I.v[i][1] * dt;
        const hw = A.w / 2 / g.ppm * 0.92, hh = A.h / 2 / g.ppm * 0.85;
        if (Math.abs(c.x) > hw || Math.abs(c.y) > hh) I.stop = true;
      });
      for (let i = 0; i < S.ch.length; i++) for (let j = i + 1; j < S.ch.length; j++) {
        const a = S.ch[i], b = S.ch[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) * g.ppm < (radius(S, a) + radius(S, b)) * 1.05) I.stop = true;
      }
    }
    // test charges
    const pos = S.ch.filter((c) => c.q > 0);
    while (S.dust.length < 36) {
      let x, y;
      if (pos.length) { const c = pos[Math.floor(Math.random() * pos.length)], a = Math.random() * TAU, r = (radius(S, c) + 3) / g.ppm; x = c.x + Math.cos(a) * r; y = c.y + Math.sin(a) * r; }
      else { const a = Math.random() * TAU; x = Math.cos(a) * S.Wm * 0.48; y = Math.sin(a) * (A.h / g.ppm) * 0.45; }
      S.dust.push({ x, y, age: Math.random() * 0.5, trail: [] });
    }
  } else if (S.intro) {
    // glide back home
    const I = S.intro;
    I.back = Math.min(1, I.back + dt / 0.6);
    const e = 1 - Math.pow(1 - I.back, 3);
    S.ch.forEach((c, i) => { const h = I.home[i]; if (!h) return; c.x += (h.x - c.x) * e; c.y += (h.y - c.y) * e; });
    if (I.back >= 1) { S.ch = I.home.map((c) => ({ ...c })); S.intro = null; }
  }
  if (S.dust && S.dust.length) {
    const sp = 110 / g.ppm;
    S.dust = S.dust.filter((d) => {
      const [ex, ey] = fieldAt(S.ch, d.x, d.y), m = Math.hypot(ex, ey);
      if (!m) return false;
      d.trail.push([d.x, d.y]); if (d.trail.length > 7) d.trail.shift();
      d.x += (ex / m) * sp * dt; d.y += (ey / m) * sp * dt; d.age += dt;
      const [X, Y] = toL(g, d.x, d.y);
      if (X < -5 || X > A.w + 5 || Y < -5 || Y > A.h + 5 || d.age > 5) return false;
      return !S.ch.some((c) => c.q < 0 && Math.hypot(d.x - c.x, d.y - c.y) * g.ppm < radius(S, c));
    });
    if (!S.intro) S.dust = S.dust.filter((d) => d.age < 5 && Math.random() > 0.04); // fade out after
  }
}
function drawDust(ctx, S, g) {
  if (!S.dust) return;
  for (const d of S.dust) {
    const pts = [...d.trail, [d.x, d.y]].map(([x, y]) => toL(g, x, y));
    ctx.strokeStyle = 'rgba(255,210,63,0.35)'; ctx.lineWidth = 2; ctx.beginPath();
    pts.forEach(([X, Y], i) => (i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y))); ctx.stroke(); ctx.lineWidth = 1;
    const [X, Y] = pts[pts.length - 1];
    ctx.fillStyle = COL.probe; ctx.beginPath(); ctx.arc(X, Y, 2.6, 0, TAU); ctx.fill();
  }
}

const efieldKind = {
  init(o) {
    const p = o.p;
    if (!p.charges) Object.assign(p, efieldParams([1e-6, -1e-6], 1e-6, null));
    return { ch: p.charges.map((c) => ({ ...c })), unit: p.unit || 1e-6, Wm: p.Wm || 0.7, lines: p.lines !== false, pot: p.pot !== false, sel: -1, probe: null, drag: null, cache: null };
  },
  save(o, S) { o.p.charges = S.ch.map((c) => ({ x: c.x, y: c.y, q: c.q })); o.p.lines = S.lines; o.p.pot = S.pot; },
  watch(o, S) { return S.ch.length >= 2 ? 'Watch how the charges push and pull…' : 'Watch where a small + test charge goes…'; },
  draw(ctx, o, S, A, t, dt) {
    const g = geo(S, A), ph = o._ph || { intro: false, math: 1 };
    efieldIntro(S, A, g, ph, dt || 0.016);
    const key = JSON.stringify([S.ch, A.w, A.h, S.Wm, S.lines, S.pot]);
    if (!S.cache || S.cache.key !== key) S.cache = { key, ...buildField(S, A) };
    const F = S.cache;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(A.x, A.y, A.w, A.h, 8); ctx.clip();
    ctx.translate(A.x, A.y);
    if (F.img) { ctx.imageSmoothingEnabled = true; ctx.drawImage(F.img.cv, 0, 0, F.img.w, F.img.h); }
    for (const c of F.contours) {
      ctx.setLineDash(c.L === 0 ? [] : [4, 4]);
      ctx.strokeStyle = c.L > 0 ? 'rgba(255,150,150,0.55)' : c.L < 0 ? 'rgba(130,190,255,0.55)' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = c.L === 0 ? 1.5 : 1;
      ctx.stroke(c.path);
    }
    ctx.setLineDash([]);
    // field lines, each with an arrow part-way along
    ctx.strokeStyle = COL.line; ctx.lineWidth = 1.3;
    for (const pts of F.lines) {
      if (pts.length < 2) continue;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
    ctx.fillStyle = COL.line;
    for (const pts of F.lines) {
      const n = pts.length;
      if (n < 12) continue;
      for (const f of n > 160 ? [0.22, 0.6] : [0.45]) {
        const i = Math.floor(n * f), [x1, y1] = pts[i], [x0, y0] = pts[i - 2];
        const a = Math.atan2(y1 - y0, x1 - x0);
        ctx.beginPath(); ctx.moveTo(x1 + Math.cos(a) * 4, y1 + Math.sin(a) * 4);
        ctx.lineTo(x1 + Math.cos(a + 2.5) * 5, y1 + Math.sin(a + 2.5) * 5);
        ctx.lineTo(x1 + Math.cos(a - 2.5) * 5, y1 + Math.sin(a - 2.5) * 5); ctx.fill();
      }
    }
    // Coulomb force on every charge (arrow length grows with the square root of F)
    const forces = netForces(S.ch), fm = Math.max(...forces.map(([x, y]) => Math.hypot(x, y)), 0);
    S.ch.forEach((c, i) => {
      const [fx, fy] = forces[i], f = Math.hypot(fx, fy);
      if (!fm || f < fm * 1e-3) return;
      const [X, Y] = toL(g, c.x, c.y), len = 18 + 46 * Math.sqrt(f / fm), r = radius(S, c);
      arrow(ctx, X + (fx / f) * r, Y - (fy / f) * r, X + (fx / f) * (r + len), Y - (fy / f) * (r + len), COL.force, 2.5, 9);
    });
    // charges
    S.ch.forEach((c, i) => {
      const [X, Y] = toL(g, c.x, c.y), r = radius(S, c), col = c.q > 0 ? COL.pos : COL.neg;
      const gr = ctx.createRadialGradient(X - r * 0.35, Y - r * 0.35, r * 0.1, X, Y, r);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, col); gr.addColorStop(1, c.q > 0 ? '#a52a2a' : '#1d4f8a');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.fill();
      if (i === S.sel) { ctx.strokeStyle = COL.probe; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(X, Y, r + 5, 0, TAU); ctx.stroke(); ctx.lineWidth = 1; }
      label(ctx, c.q > 0 ? '+' : '−', X, Y + 6, 17, '#fff', '800', 'center');
      const qt = signed(c.q, 'C');
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      const tw = ctx.measureText(qt).width + 8;
      ctx.fillStyle = 'rgba(12,17,22,0.75)'; ctx.beginPath(); ctx.roundRect(X - tw / 2, Y + r + 4, tw, 15, 7); ctx.fill();
      label(ctx, qt, X, Y + r + 15, 11, col, '700', 'center');
    });
    drawDust(ctx, S, g);
    // probe
    let info = [];
    if (S.probe) {
      const [px, py] = S.probe, [X, Y] = toL(g, px, py), [ex, ey, v] = fieldAt(S.ch, px, py), e = Math.hypot(ex, ey);
      const E0 = (K * S.unit) / (S.Wm * S.Wm);
      if (e > E0 * 1e-3) {
        const len = clamp(14 + 14 * Math.log10(1 + e / E0), 14, 70);
        arrow(ctx, X, Y, X + (ex / e) * len, Y - (ey / e) * len, COL.probe, 2.5, 9);
      }
      ctx.strokeStyle = COL.probe; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, 6, 0, TAU); ctx.stroke(); ctx.lineWidth = 1;
      label(ctx, 'P', X - 10, Y - 9, 12, COL.probe, '700', 'right');
      const ang = (Math.atan2(ey, ex) * 180) / Math.PI;
      info.push([`At P:  E = ${sci(e, 'N/C')}${e > 0 ? ` at ${Math.round(ang)}°` : ''}${e < E0 * 0.02 ? '  (almost zero: a null point)' : ''}`, COL.probe]);
      info.push([`V = ${sci(v, 'V')}   force on +1 µC there: ${sci(e * 1e-6, 'N')}`, COL.probe]);
    }
    if (S.sel >= 0 && S.ch[S.sel]) {
      const c = S.ch[S.sel], [fx, fy] = forces[S.sel], f = Math.hypot(fx, fy);
      info.push([`Selected q = ${signed(c.q, 'C')} · net force ${sci(f, 'N')}${f ? ` at ${Math.round((Math.atan2(fy, fx) * 180) / Math.PI)}°` : ''}`, COL.force]);
    } else if (S.ch.length === 2) {
      const [a, b] = S.ch, r = Math.hypot(a.x - b.x, a.y - b.y), f = (K * Math.abs(a.q * b.q)) / (r * r);
      info.push([`F = k|q₁q₂|/r² = ${sci(K, '')} × ${si(Math.abs(a.q), 'C')} × ${si(Math.abs(b.q), 'C')} / (${sci(r, 'm')})²`, COL.force]);
      info.push([`   = ${sci(f, 'N')} each, ${a.q * b.q < 0 ? 'attracting' : 'repelling'} (equal and opposite)`, COL.force]);
    } else if (S.ch.length > 2) {
      info.push(['Green arrows: the net Coulomb force on each charge (superposition)', COL.force]);
    }
    if (!info.length) info.push([S.ch.length ? 'Drag a charge · tap a charge to change it · tap empty space to probe E and V' : 'Add a charge with the buttons below', COL.muted]);
    if (ph.math > 0) { ctx.save(); ctx.globalAlpha *= ph.math; infoBox(ctx, info, 6, 6); ctx.restore(); }
    // scale bar
    const [n, txt] = niceLen(S.Wm / 5), bw = n * g.ppm;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, A.h - 10); ctx.lineTo(10 + bw, A.h - 10); ctx.moveTo(10, A.h - 14); ctx.lineTo(10, A.h - 6); ctx.moveTo(10 + bw, A.h - 14); ctx.lineTo(10 + bw, A.h - 6); ctx.stroke(); ctx.lineWidth = 1;
    label(ctx, txt, 10 + bw / 2, A.h - 16, 11, COL.muted, '600', 'center');
    if (S.pot) label(ctx, 'red: V > 0 · blue: V < 0 · dashed: equipotentials', A.w - 8, A.h - 8, 11, COL.muted, '', 'right');
    ctx.restore();
  },
  press(o, S, lx, ly, A) {
    const g = geo(S, A);
    if (S.intro) { S.ch = S.intro.home.map((c) => ({ ...c })); S.intro = null; S.dust = []; }
    for (let i = S.ch.length - 1; i >= 0; i--) {
      const [X, Y] = toL(g, S.ch[i].x, S.ch[i].y);
      if (Math.hypot(lx - X, ly - Y) < radius(S, S.ch[i]) + 5) { S.drag = { k: 'c', i, x0: lx, y0: ly, moved: false, out: false }; return 'drag'; }
    }
    S.sel = -1;
    S.probe = toW(g, lx, ly);
    S.drag = { k: 'p' };
    return 'drag';
  },
  drag(o, S, lx, ly, A) {
    const d = S.drag, g = geo(S, A);
    if (!d) return;
    if (d.k === 'p') { S.probe = toW(g, clamp(lx, 0, A.w), clamp(ly, 0, A.h)); return; }
    if (Math.hypot(lx - d.x0, ly - d.y0) > 4) d.moved = true;
    if (!d.moved) return;
    d.out = lx < -10 || lx > A.w + 10 || ly < -10 || ly > A.h + 10;
    const [x, y] = toW(g, clamp(lx, 0, A.w), clamp(ly, 0, A.h));
    S.ch[d.i].x = x; S.ch[d.i].y = y;
  },
  release(o, S) {
    const d = S.drag;
    S.drag = null;
    if (!d || d.k !== 'c') return;
    if (!d.moved) S.sel = S.sel === d.i ? -1 : d.i;
    else if (d.out) { S.ch.splice(d.i, 1); S.sel = -1; }
    efieldKind.save(o, S);
  },
  chips(o, S) {
    if (S.sel >= 0) return [['Bigger', 'big'], ['Smaller', 'small'], ['Flip sign', 'flip'], ['Remove', 'del'], ['Done', 'done']];
    const L = [['+ charge', 'addp'], ['− charge', 'addn'], ['Field lines', 'lines', S.lines], ['Potential', 'pot', S.pot]];
    if (S.probe) L.push(['Hide probe', 'noprobe']);
    return L;
  },
  act(o, S, a) {
    const c = S.ch[S.sel];
    if (a === 'addp' || a === 'addn') {
      if (S.ch.length >= 8) return;
      const H = S.Wm * 0.55;
      let best = [0, 0], bd = -1;
      for (let k = 0; k < 60; k++) {
        const x = (((k * 0.618) % 1) - 0.5) * S.Wm * 0.8, y = (((k * 0.382 + 0.17) % 1) - 0.5) * H;
        const d = Math.min(...S.ch.map((q) => Math.hypot(q.x - x, q.y - y)), 9);
        if (d > bd) { bd = d; best = [x, y]; }
      }
      S.ch.push({ x: best[0], y: best[1], q: (a === 'addp' ? 1 : -1) * S.unit });
    }
    if (c && a === 'big') c.q = Math.sign(c.q) * Math.min(9 * S.unit, Math.abs(c.q) + S.unit);
    if (c && a === 'small') c.q = Math.sign(c.q) * Math.max(S.unit, Math.abs(c.q) - S.unit);
    if (c && a === 'flip') c.q = -c.q;
    if (c && a === 'del') { S.ch.splice(S.sel, 1); S.sel = -1; }
    if (a === 'done') S.sel = -1;
    if (a === 'lines') S.lines = !S.lines;
    if (a === 'pot') S.pot = !S.pot;
    if (a === 'noprobe') S.probe = null;
    efieldKind.save(o, S);
  },
};

// ---------- 2. a dipole in a uniform field ----------
const dipoleKind = {
  watch() { return 'Watch the dipole in the field…'; },
  init(o) {
    return { th: ((o.p.theta ?? 60) * Math.PI) / 180, w: 0, hand: false, on: o.p.on !== false, E: o.p.E || 1e5, q: 1e-6, a: 0.01 };
  },
  draw(ctx, o, S, A, t, dt) {
    const fieldAng = S.E >= 0 ? 0 : Math.PI, Emag = Math.abs(S.E);
    // swing: θ'' = −Ω² sin(θ − φ) − γθ'  (Ω grows with √E)
    if (!S.hand && S.on) {
      const W2 = 9 * clamp(Emag / 1e5, 0.1, 6);
      for (let k = 0; k < 4; k++) {
        const h = dt / 4;
        S.w += (-W2 * Math.sin(S.th - fieldAng) - 0.35 * S.w) * h;
        S.th += S.w * h;
      }
    } else if (!S.hand) S.w *= 0.98, S.th += S.w * dt;
    const sw = A.w * 0.6, cx = A.x + sw / 2, cy = A.y + A.h / 2 + 6, L = Math.min(sw, A.h) * 0.3;
    // the uniform field
    if (S.on) {
      ctx.strokeStyle = 'rgba(233,238,242,0.35)'; ctx.fillStyle = 'rgba(233,238,242,0.45)';
      for (let y = A.y + 34; y < A.y + A.h - 8; y += 26) {
        ctx.beginPath(); ctx.moveTo(A.x + 6, y); ctx.lineTo(A.x + sw - 6, y); ctx.stroke();
        for (const fx of [0.25, 0.75]) {
          const X = A.x + sw * fx, d = S.E >= 0 ? 1 : -1;
          ctx.beginPath(); ctx.moveTo(X + d * 5, y); ctx.lineTo(X - d * 3, y - 4); ctx.lineTo(X - d * 3, y + 4); ctx.fill();
        }
      }
    }
    const ux = Math.cos(S.th), uy = -Math.sin(S.th);
    const P = [cx + ux * L, cy + uy * L], N = [cx - ux * L, cy - uy * L];
    ctx.strokeStyle = '#cfd8de'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(N[0], N[1]); ctx.lineTo(P[0], P[1]); ctx.stroke(); ctx.lineWidth = 1;
    arrow(ctx, cx - ux * L * 0.45, cy - uy * L * 0.45, cx + ux * L * 0.45, cy + uy * L * 0.45, COL.probe, 2.5, 9);
    label(ctx, 'p', cx + ux * L * 0.45 + 8, cy + uy * L * 0.45 - 6, 13, COL.probe, '700');
    if (S.on) {
      const fl = 26 + 20 * clamp(Math.log10(Emag / 1e4), 0, 2), d = S.E >= 0 ? 1 : -1;
      arrow(ctx, P[0], P[1], P[0] + d * fl, P[1], COL.force, 2.5, 9);
      arrow(ctx, N[0], N[1], N[0] - d * fl, N[1], COL.force, 2.5, 9);
      label(ctx, '+qE', P[0] + d * fl + (d > 0 ? 4 : -4), P[1] - 6, 11, COL.force, '700', d > 0 ? 'left' : 'right');
      label(ctx, '−qE', N[0] - d * fl - (d > 0 ? 4 : -4), N[1] - 6, 11, COL.force, '700', d > 0 ? 'right' : 'left');
    }
    for (const [X, Y, s, col] of [[P[0], P[1], '+', COL.pos], [N[0], N[1], '−', COL.neg]]) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X, Y, 11, 0, TAU); ctx.fill();
      label(ctx, s, X, Y + 5, 15, '#fff', '800', 'center');
    }
    // torque arc
    const rel = Math.atan2(Math.sin(S.th - fieldAng), Math.cos(S.th - fieldAng)); // −π..π
    const p = S.q * 2 * S.a, tau = S.on ? p * Emag * Math.sin(rel) : 0, U = S.on ? -p * Emag * Math.cos(rel) : 0;
    if (S.on && Math.abs(Math.sin(rel)) > 0.05) {
      const dir = rel > 0 ? 1 : -1; // turns back toward the field
      ctx.strokeStyle = COL.surf; ctx.lineWidth = 2.5; ctx.beginPath();
      const a0 = -S.th, a1 = -S.th + dir * 0.9;
      ctx.arc(cx, cy, L * 0.32, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke(); ctx.lineWidth = 1;
      const ex = cx + Math.cos(a1) * L * 0.32, ey = cy + Math.sin(a1) * L * 0.32;
      const tx = -Math.sin(a1) * dir, ty = Math.cos(a1) * dir; // the way the arc is turning
      arrow(ctx, ex - tx * 6, ey - ty * 6, ex + tx * 3, ey + ty * 3, COL.surf, 2, 8);
      label(ctx, 'τ', cx + L * 0.4, cy - L * 0.4, 14, COL.surf, '700');
    }
    // readouts and the U(θ) curve
    const rx = A.x + sw + 12, rw = A.w - sw - 12, th = Math.abs(deg(rel));
    const lines = [
      [`p = q·2a = ${sci(p, 'C·m')}`, COL.probe],
      [`E = ${S.on ? sci(Emag, 'N/C') : '0 (field off)'}`, COL.text],
      [`θ (p to E) = ${th}°`, COL.text],
      [`τ = pE sin θ = ${sci(Math.abs(tau), 'N·m')}`, COL.surf],
      [`U = −pE cos θ = ${sci(U, 'J')}`, COL.force],
      ['Net force = 0 (uniform field)', COL.muted],
    ];
    lines.forEach(([s, c], i) => label(ctx, s, rx, A.y + 18 + i * 19, 12, c, '600'));
    const gy = A.y + 18 + lines.length * 19 + 8, gh = A.y + A.h - gy - 18;
    if (gh > 50 && rw > 80) {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.strokeRect(rx, gy, rw, gh);
      ctx.strokeStyle = COL.force; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 90; i++) { const a = (i / 90) * TAU, X = rx + (i / 90) * rw, Y = gy + gh / 2 + Math.cos(a) * gh * 0.4; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      ctx.stroke(); ctx.lineWidth = 1;
      const a = ((rel % TAU) + TAU) % TAU, X = rx + (a / TAU) * rw, Y = gy + gh / 2 + Math.cos(a) * gh * 0.4;
      ctx.fillStyle = COL.probe; ctx.beginPath(); ctx.arc(X, Y, 5, 0, TAU); ctx.fill();
      label(ctx, 'U(θ)', rx + 4, gy + 13, 11, COL.force, '700');
      label(ctx, '0°', rx, gy + gh + 13, 10, COL.muted, '', 'left');
      label(ctx, '180°', rx + rw / 2, gy + gh + 13, 10, COL.muted, '', 'center');
      label(ctx, '360°', rx + rw, gy + gh + 13, 10, COL.muted, '', 'right');
      label(ctx, 'stable', rx + 4, gy + gh - 4, 10, COL.muted);
      label(ctx, 'unstable', rx + rw / 2, gy + 12, 10, COL.muted, '', 'center');
    }
    label(ctx, 'Drag the dipole to turn it, then let go', A.x + 6, A.y + 14, 12, COL.muted);
  },
  press(o, S, lx, ly, A) {
    if (lx > A.w * 0.6) return false;
    S.hand = true; S.w = 0;
    this.drag(o, S, lx, ly, A);
    return 'drag';
  },
  drag(o, S, lx, ly, A) {
    const cx = (A.w * 0.6) / 2, cy = A.h / 2 + 6;
    S.th = Math.atan2(-(ly - cy), lx - cx);
  },
  release(o, S) { S.hand = false; o.p.theta = deg(S.th); },
  chips(o, S) { return [['Field', 'on', S.on], ['Reverse field', 'rev'], ['Stronger E', 'up'], ['Weaker E', 'down'], ['Let go at 90°', 'r90']]; },
  act(o, S, a) {
    if (a === 'on') S.on = !S.on;
    if (a === 'rev') S.E = -S.E;
    if (a === 'up') S.E = Math.sign(S.E) * Math.min(1e6, Math.abs(S.E) * 2);
    if (a === 'down') S.E = Math.sign(S.E) * Math.max(1e4, Math.abs(S.E) / 2);
    if (a === 'r90') { S.th = (S.E >= 0 ? 0 : Math.PI) + Math.PI / 2; S.w = 0; }
    o.p.E = S.E; o.p.on = S.on;
  },
};

// ---------- 3. Gauss's law ----------
const GAUSS = {
  point: { name: 'Point charge Q', E: (S, r) => (K * S.Q) / (r * r), qenc: (S) => S.Q, law: () => 'E = kQ/r²: the same as a point charge' },
  shell: { name: 'Charged shell (radius R)', E: (S, r) => (r < S.R ? 0 : (K * S.Q) / (r * r)), qenc: (S, r) => (r < S.R ? 0 : S.Q), law: (S, r) => (r < S.R ? 'Inside: no charge enclosed, so E = 0' : 'Outside: E = kQ/r², as if all the charge sat at the centre') },
  sphere: { name: 'Solid charged sphere (radius R)', E: (S, r) => (r < S.R ? (K * S.Q * r) / S.R ** 3 : (K * S.Q) / (r * r)), qenc: (S, r) => (r < S.R ? S.Q * (r / S.R) ** 3 : S.Q), law: (S, r) => (r < S.R ? 'Inside: q_enc = Q·r³/R³, so E = kQr/R³ (grows with r)' : 'Outside: E = kQ/r²') },
  wire: { name: 'Infinite line charge λ', E: (S, r) => S.lam / (2 * Math.PI * EPS0 * r), qenc: (S) => S.lam * S.len, law: () => 'Cylinder: E·2πrℓ = λℓ/ε₀, so E = λ/(2πε₀r)' },
  sheet: { name: 'Infinite sheet σ', E: (S) => S.sig / (2 * EPS0), qenc: (S) => S.sig * S.cap, law: () => 'Pillbox: 2EA = σA/ε₀, so E = σ/(2ε₀), the same at any distance' },
};
const gaussKind = {
  watch() { return 'Watch E as the surface grows…'; },
  init(o) { return { src: o.p.src || 'point', r: o.p.r || 0.14, Q: 2e-9, R: 0.08, lam: 1e-9, sig: 1e-9, len: 0.2, cap: 0.01, max: 0.3 }; },
  draw(ctx, o, S, A) {
    const G = GAUSS[S.src], ph = o._ph || { intro: false, t: 99 };
    let rr = S.r;
    if (ph.intro) { // sweep out from the centre, then settle where it was
      const u = ph.t / 4.5, ease = (k) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(k, 0, 1));
      rr = u < 0.75 ? 0.015 + (S.max * 0.93 - 0.015) * ease(u / 0.75) : S.max * 0.93 + (S.r - S.max * 0.93) * ease((u - 0.75) / 0.25);
    }
    const side = Math.min(A.h - 26, A.w * 0.5), sx = A.x, sy = A.y + 22, cx = sx + side / 2, cy = sy + side / 2, ppm = side / 2 / S.max;
    S._side = side;
    const R = S.R * ppm, r = rr * ppm, E = G.E(S, rr);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.strokeRect(sx, sy, side, side);
    ctx.save(); ctx.beginPath(); ctx.rect(sx, sy, side, side); ctx.clip();
    // the charge
    ctx.fillStyle = COL.pos; ctx.strokeStyle = COL.pos;
    if (S.src === 'point') { ctx.beginPath(); ctx.arc(cx, cy, 8, 0, TAU); ctx.fill(); label(ctx, '+Q', cx, cy - 12, 12, COL.pos, '700', 'center'); }
    if (S.src === 'shell') {
      ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke(); ctx.lineWidth = 1;
      for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; label(ctx, '+', cx + Math.cos(a) * (R + 9), cy + Math.sin(a) * (R + 9) + 4, 12, COL.pos, '800', 'center'); }
    }
    if (S.src === 'sphere') {
      ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      for (let k = 0; k < 14; k++) { const a = k * 2.4, d = Math.sqrt((k + 0.5) / 14) * R * 0.85; label(ctx, '+', cx + Math.cos(a) * d, cy + Math.sin(a) * d + 4, 11, COL.pos, '800', 'center'); }
    }
    if (S.src === 'wire') {
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, sy); ctx.lineTo(cx, sy + side); ctx.stroke(); ctx.lineWidth = 1;
      label(ctx, 'λ', cx + 7, sy + 16, 13, COL.pos, '700');
    }
    if (S.src === 'sheet') {
      ctx.globalAlpha = 0.35; ctx.fillRect(cx - 4, sy, 8, side); ctx.globalAlpha = 1;
      for (let y = sy + 10; y < sy + side; y += 18) label(ctx, '+', cx, y + 4, 11, COL.pos, '800', 'center');
      label(ctx, 'σ', cx + 8, sy + 16, 13, COL.pos, '700');
    }
    // the Gaussian surface with E arrows on it
    ctx.strokeStyle = COL.surf; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    const Eref = G.E(S, S.src === 'point' || S.src === 'wire' ? 0.06 : S.R) || 1;
    const len = clamp(34 * (E / Eref), 0, 46);
    if (S.src === 'wire') {
      const h = side * 0.36;
      ctx.strokeRect(cx - r, cy - h, 2 * r, 2 * h);
      ctx.beginPath(); ctx.ellipse(cx, cy - h, r, r * 0.25, 0, 0, TAU); ctx.ellipse(cx, cy + h, r, r * 0.25, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      for (const y of [-0.6, -0.2, 0.2, 0.6]) for (const s of [-1, 1]) if (len > 2) arrow(ctx, cx + s * r, cy + y * h, cx + s * (r + len), cy + y * h, COL.probe, 2, 7);
    } else if (S.src === 'sheet') {
      const h = side * 0.12;
      ctx.strokeRect(cx - r, cy - h, 2 * r, 2 * h);
      ctx.setLineDash([]);
      for (const y of [-0.5, 0.5]) for (const s of [-1, 1]) arrow(ctx, cx + s * r, cy + y * h, cx + s * (r + len), cy + y * h, COL.probe, 2, 7);
      label(ctx, 'no flux through the sides', cx, cy + h + 16, 10, COL.muted, '', 'center');
    } else {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      if (len > 2) for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; arrow(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(a) * (r + len), cy + Math.sin(a) * (r + len), COL.probe, 2, 7); }
    }
    ctx.setLineDash([]); ctx.lineWidth = 1;
    // drag handle
    ctx.fillStyle = COL.surf; ctx.beginPath(); ctx.arc(cx + r, cy, 6, 0, TAU); ctx.fill();
    ctx.restore();
    label(ctx, G.name, sx, A.y + 12, 12, COL.muted, '600');
    // E(r) graph
    const gx = sx + side + 22, gw = A.w - side - 30, gyy = A.y + 118, gh = A.y + A.h - gyy - 18;
    const qenc = G.qenc(S, rr), flux = qenc / EPS0;
    const dist = S.src === 'sheet' || S.src === 'wire' ? 'distance' : 'r';
    const info = [
      [`${dist} = ${sci(rr * 100, 'cm')}`, COL.surf],
      [`q_enc = ${si(qenc, 'C')}`, COL.pos],
      [`Φ = q_enc/ε₀ = ${sci(flux, 'N·m²/C')}`, COL.text],
      [`E = ${sci(E, 'N/C')}`, COL.probe],
      [G.law(S, rr), COL.muted],
      ['Drag the purple surface (or along the graph)', COL.muted],
    ];
    info.forEach(([s, c], i) => label(ctx, s, gx, A.y + 14 + i * 17, i >= 4 ? 11 : 12, c, i >= 4 ? '' : '600'));
    if (gw > 80 && gh > 50) {
      const ymax = Math.max(...Array.from({ length: 60 }, (_, i) => G.E(S, ((i + 1) / 60) * S.max)).filter((v) => v < Eref * 2.5), Eref) * 1.1;
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.moveTo(gx, gyy); ctx.lineTo(gx, gyy + gh); ctx.lineTo(gx + gw, gyy + gh); ctx.stroke();
      if (S.src === 'shell' || S.src === 'sphere') {
        const X = gx + (S.R / S.max) * gw;
        ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(X, gyy); ctx.lineTo(X, gyy + gh); ctx.stroke(); ctx.setLineDash([]);
        label(ctx, 'R', X, gyy + gh + 13, 11, COL.muted, '700', 'center');
      }
      ctx.save(); ctx.beginPath(); ctx.rect(gx, gyy - 2, gw + 2, gh + 4); ctx.clip();
      ctx.strokeStyle = COL.probe; ctx.lineWidth = 2; ctx.beginPath();
      let started = false;
      for (let i = 1; i <= 120; i++) {
        const rr = (i / 120) * S.max, v = G.E(S, rr), X = gx + (rr / S.max) * gw, Y = gyy + gh - Math.min(v / ymax, 1.05) * gh;
        if (S.src === 'shell' && Math.abs(rr - S.R) < S.max / 120) { ctx.lineTo(X, gyy + gh); }
        started ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); started = true;
      }
      ctx.stroke(); ctx.lineWidth = 1; ctx.restore();
      const X = gx + (rr / S.max) * gw, Y = gyy + gh - Math.min(E / ymax, 1.05) * gh;
      ctx.fillStyle = COL.surf; ctx.beginPath(); ctx.arc(X, Y, 5, 0, TAU); ctx.fill();
      label(ctx, 'E', gx + 4, gyy + 12, 11, COL.probe, '700');
      label(ctx, dist, gx + gw, gyy + gh + 13, 11, COL.muted, '', 'right');
    }
  },
  press(o, S, lx, ly, A) {
    this.drag(o, S, lx, ly, A);
    return 'drag';
  },
  drag(o, S, lx, ly, A) {
    const side = S._side || Math.min(A.h - 26, A.w * 0.5);
    if (lx <= side) {
      const cx = side / 2, cy = 22 + side / 2, ppm = side / 2 / S.max;
      const d = S.src === 'wire' || S.src === 'sheet' ? Math.abs(lx - cx) : Math.hypot(lx - cx, ly - cy);
      S.r = clamp(d / ppm, 0.01, S.max * 0.97);
    } else {
      const gx = side + 22, gw = A.w - side - 30;
      S.r = clamp(((lx - gx) / gw) * S.max, 0.01, S.max);
    }
    o.p.r = S.r;
  },
  chips(o, S) { return [['Point', 'point', S.src === 'point'], ['Shell', 'shell', S.src === 'shell'], ['Solid sphere', 'sphere', S.src === 'sphere'], ['Line', 'wire', S.src === 'wire'], ['Sheet', 'sheet', S.src === 'sheet']]; },
  act(o, S, a) { S.src = a; o.p.src = a; },
};

// ---------- 4. parallel-plate capacitor ----------
const capKind = {
  watch(o, S) { return S.bat ? 'Watch the plates charge up…' : 'Watch the field between the plates…'; },
  init(o) { const p = o.p; return { A: p.A || 0.01, d: p.d || 0.002, k: p.k || 1, V0: p.V || 12, bat: p.bat !== false, Q: p.Q || null, drag: null }; },
  calc(S) {
    const C = (S.k * EPS0 * S.A) / S.d;
    if (S.bat || S.Q == null) { S.Qcur = C * S.V0; return { C, Q: C * S.V0, V: S.V0 }; }
    return { C, Q: S.Q, V: S.Q / C };
  },
  layout(S, A) {
    const sw = A.w * 0.56, mid = sw / 2;
    const gap = 30 + ((S.d - 5e-4) / 9.5e-3) * (sw * 0.62);
    const side = Math.sqrt(S.A), hp = (A.h - 84) * (0.3 + 0.7 * ((side - 0.03) / 0.17));
    const cy = 26 + (A.h - 84) / 2;
    return { sw, xl: mid - gap / 2, xr: mid + gap / 2, top: cy - hp / 2, bot: cy + hp / 2, cy };
  },
  draw(ctx, o, S, A) {
    const ph = o._ph || { intro: false, t: 99 };
    const fill = ph.intro ? 1 - Math.pow(1 - clamp(ph.t / 3.6, 0, 1), 2) : 1; // charging, while watching
    const c0 = this.calc(S), C = c0.C, Q = c0.Q * fill, V = c0.V * fill, E = V / S.d, U = 0.5 * Q * V;
    const Lr = this.layout(S, A), X = (x) => A.x + x, Y = (y) => A.y + y;
    // dielectric slab
    if (S.k > 1) {
      ctx.fillStyle = 'rgba(192,139,255,0.22)'; ctx.fillRect(X(Lr.xl + 4), Y(Lr.top), Lr.xr - Lr.xl - 8, Lr.bot - Lr.top);
      label(ctx, `κ = ${S.k}`, X((Lr.xl + Lr.xr) / 2), Y(Lr.top) - 6, 12, COL.surf, '700', 'center');
      const nb = 5;
      for (let i = 0; i < nb; i++) {
        const y = Y(Lr.top + ((i + 0.5) / nb) * (Lr.bot - Lr.top));
        label(ctx, '−', X(Lr.xl + 11), y + 4, 11, COL.surf, '800', 'center');
        label(ctx, '+', X(Lr.xr - 11), y + 4, 11, COL.surf, '800', 'center');
      }
    }
    // field lines between the plates (count follows E)
    const Eref = 6000, nf = Math.round(clamp((E / Eref) * 6, 1, 18));
    for (let i = 0; i < nf; i++) {
      const y = Y(Lr.top + ((i + 0.5) / nf) * (Lr.bot - Lr.top));
      arrow(ctx, X(Lr.xl + 6), y, X(Lr.xr - 6), y, 'rgba(255,210,63,0.75)', 1.4, 6);
    }
    // plates
    ctx.fillStyle = COL.pos; ctx.fillRect(X(Lr.xl - 5), Y(Lr.top), 6, Lr.bot - Lr.top);
    ctx.fillStyle = COL.neg; ctx.fillRect(X(Lr.xr - 1), Y(Lr.top), 6, Lr.bot - Lr.top);
    const Qref = ((EPS0 * 0.01) / 0.002) * 12, nq = Math.round(clamp((Q / Qref) * 6, 1, 16));
    for (let i = 0; i < nq; i++) {
      const y = Y(Lr.top + ((i + 0.5) / nq) * (Lr.bot - Lr.top));
      label(ctx, '+', X(Lr.xl - 13), y + 4, 12, COL.pos, '800', 'center');
      label(ctx, '−', X(Lr.xr + 13), y + 4, 12, COL.neg, '800', 'center');
    }
    // handles: gap (right plate) and size (top edge)
    ctx.fillStyle = COL.text;
    ctx.beginPath(); ctx.arc(X(Lr.xr + 2), Y(Lr.cy), 6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(X(Lr.xl - 2), Y(Lr.top), 6, 0, TAU); ctx.fill();
    label(ctx, '↔', X(Lr.xr + 2), Y(Lr.cy) - 10, 12, COL.text, '700', 'center');
    label(ctx, '↕', X(Lr.xl - 16), Y(Lr.top) + 4, 12, COL.text, '700', 'center');
    // battery and wires
    const by = Y(Math.min(A.h - 14, Lr.bot + 34)), bx = X(Lr.sw / 2);
    ctx.strokeStyle = 'rgba(233,238,242,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(Lr.xl - 2), Y(Lr.bot)); ctx.lineTo(X(Lr.xl - 2), by); ctx.lineTo(bx - (S.bat ? 8 : 26), by);
    ctx.moveTo(X(Lr.xr + 2), Y(Lr.bot)); ctx.lineTo(X(Lr.xr + 2), by); ctx.lineTo(bx + (S.bat ? 8 : 26), by);
    ctx.stroke();
    if (S.bat) {
      ctx.beginPath(); ctx.moveTo(bx - 8, by - 12); ctx.lineTo(bx - 8, by + 12); ctx.stroke();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bx + 8, by - 6); ctx.lineTo(bx + 8, by + 6); ctx.stroke();
      label(ctx, `${+S.V0.toPrecision(3)} V`, bx, by - 16, 11, COL.text, '700', 'center');
    } else label(ctx, 'battery removed', bx, by - 8, 11, COL.muted, '', 'center');
    ctx.lineWidth = 1;
    // readouts
    const rx = A.x + Lr.sw + 14;
    const rows = [
      [`C = κε₀A/d = ${si(C, 'F')}`, COL.text],
      [`Q = CV = ${si(Q, 'C')}`, COL.pos],
      [`V = ${sci(V, 'V')}`, COL.text],
      [`E = V/d = ${sci(E, 'V/m')}`, COL.probe],
      [`U = ½CV² = ${si(U, 'J')}`, COL.force],
      [`A = ${sci(S.A * 1e4, 'cm²')} · d = ${sci(S.d * 1000, 'mm')} · κ = ${S.k}`, COL.muted],
      [S.bat ? 'Battery on: V is held fixed, Q changes' : 'Battery off: Q is trapped, V changes', COL.muted],
    ];
    rows.forEach(([s, c], i) => label(ctx, s, rx, A.y + 22 + i * 20, 12, c, '600'));
    label(ctx, 'Drag ↔ to change the gap, ↕ the plate size', A.x + 6, A.y + 12, 12, COL.muted);
  },
  press(o, S, lx, ly, A) {
    const Lr = this.layout(S, A);
    if (Math.abs(lx - (Lr.xr + 2)) < 16 && ly > Lr.top - 10 && ly < Lr.bot + 10) { S.drag = 'd'; return 'drag'; }
    if (Math.abs(ly - Lr.top) < 16 && lx > Lr.xl - 24 && lx < Lr.xr + 10) { S.drag = 'A'; return 'drag'; }
    return false;
  },
  drag(o, S, lx, ly, A) {
    const Lr = this.layout(S, A), mid = Lr.sw / 2;
    if (S.drag === 'd') {
      const gap = clamp((lx - mid) * 2, 30, 30 + Lr.sw * 0.62);
      S.d = 5e-4 + ((gap - 30) / (Lr.sw * 0.62)) * 9.5e-3;
    }
    if (S.drag === 'A') {
      const f = clamp((Lr.cy - ly) * 2 / (A.h - 84), 0.3, 1);
      const side = 0.03 + ((f - 0.3) / 0.7) * 0.17;
      S.A = clamp(side * side, 9e-4, 0.04);
    }
    o.p.A = S.A; o.p.d = S.d;
  },
  release(o, S) { S.drag = null; },
  chips(o, S) {
    return [['Battery', 'bat', S.bat], [S.k > 1 ? `Dielectric κ = ${S.k}` : 'Dielectric: none', 'diel', S.k > 1], ['Gap −', 'dm'], ['Gap +', 'dp']];
  },
  act(o, S, a) {
    if (a === 'bat') { if (S.bat) S.Q = this.calc(S).Q; S.bat = !S.bat; }
    if (a === 'diel') { const ks = [1, 2, 4, 6]; S.k = ks[(ks.indexOf(S.k) + 1) % ks.length] || 1; }
    if (a === 'dm') S.d = Math.max(5e-4, S.d - 5e-4);
    if (a === 'dp') S.d = Math.min(0.01, S.d + 5e-4);
    Object.assign(o.p, { A: S.A, d: S.d, k: S.k, bat: S.bat, Q: S.Q });
  },
};

export const ELECTRO_KINDS = { efield: efieldKind, dipole: dipoleKind, gauss: gaussKind, capacitor: capKind };
