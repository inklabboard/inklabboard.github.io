// Fractions, divisions and decimals typed in the notes ("1/4", "2÷8", "=.25", "1/4 = 2/8 = 0.25")
// become bars on one shared panel, lined up so equal amounts end at the same place.

const NUM = String.raw`\d+(?:\.\d+)?|\.\d+`;
const PART = new RegExp(String.raw`^\s*(?:(${NUM})\s*[\/÷]\s*(${NUM})|(${NUM})\s*(%)?)\s*$`);

// a line made only of fractions / divisions / decimals joined by "=": one row for each part
export function findFractions(line) {
  const s = line.replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
  if (!/[\/÷.%]/.test(s) || /[a-z]/i.test(s)) return null;
  const parts = s.split('=').map((p) => p.trim()).filter(Boolean);
  if (!parts.length || parts.length > 6) return null;
  const rows = [];
  for (const p of parts) {
    const m = p.match(PART);
    if (!m) return null;
    if (m[1] !== undefined) {
      const n = +m[1], d = +m[2];
      if (!(d > 0) || n < 0 || n / d > 4) return null;
      rows.push({ n, d, src: p.replace(/\s+/g, ''), div: /÷/.test(p) });
    } else {
      const v = m[4] ? +m[3] / 100 : +m[3];
      // a whole number alone is not a fraction ("= 5" under a sum belongs to the buddy)
      if (!m[4] && !/\./.test(m[3])) return null;
      if (!(v >= 0) || v > 4) return null;
      rows.push({ n: v, d: 1, dec: true, src: p.replace(/\s+/g, '') });
    }
  }
  return rows;
}

export function newFractionPanel(uid) {
  return { type: 'fraction', id: uid(), rows: [], x: 0, y: 0, w: 560, h: 320, _born: performance.now() };
}

const fmt = (v) => (Math.round(v * 10000) / 10000).toString();
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const isInt = (v) => Math.abs(v - Math.round(v)) < 1e-9;

// the rows in note order (top to bottom)
export function sortedRows(o) {
  return [...o.rows].sort((a, b) => (a.ny ?? 0) - (b.ny ?? 0) || (a.k ?? 0) - (b.k ?? 0));
}
// a decimal as a fraction with a small denominator (0.25 → 1/4, 0.375 → 3/8)
export function asFraction(v) {
  for (let d = 1; d <= 100; d++) { const n = Math.round(v * d); if (Math.abs(n / d - v) < 1e-9) return [n, d]; }
  return [Math.round(v * 100), 100];
}
// the amount being talked about: the newest line written
export function focusOf(o) {
  if (!o.rows.length) return null;
  const r = o.rows.reduce((a, b) => ((b._born || 0) >= (a._born || 0) ? b : a));
  let n = r.n, d = r.d;
  if (r.dec || !isInt(n) || !isInt(d)) [n, d] = asFraction(r.n / r.d);
  return { n, d, v: n / d, row: r };
}

// everything equal to it, from fractions to the things around us
export function equalThings(n, d) {
  const v = n / d, g = gcd(n, d) || 1, sn = n / g, sd = d / g;
  const forms = [`${sn}/${sd}`];
  for (let k = 2; forms.length < 4 && sd * k <= 100; k++) forms.push(`${sn * k}/${sd * k}`);
  if (isInt(v * 100)) forms.push(`${fmt(v * 100)}/100`);
  forms.push(`${fmt(v * 100)}%`, fmt(v));
  const NAMES = { '1/2': 'one half', '1/3': 'one third', '2/3': 'two thirds', '1/4': 'a quarter', '3/4': 'three quarters', '1/5': 'one fifth', '1/8': 'one eighth', '1/10': 'one tenth', '1/1': 'one whole' };
  const life = [];
  if (v <= 1) {
    life.push(`${fmt(v * 60)} min of an hour`, `${fmt(v * 100)}¢ of $1`, `${fmt(v * 360)}° of a turn`);
    if (isInt(v * 24)) life.push(`${fmt(v * 24)} h of a day`);
    if (isInt(v * 12)) life.push(`${fmt(v * 12)} of a dozen eggs`);
    if (isInt(v * 1000)) life.push(`${fmt(v * 1000)} mL of a litre`);
  }
  return { forms: [...new Set(forms)], name: NAMES[`${sn}/${sd}`] || `${sn} out of ${sd}`, life };
}

const FONT = (s, wgt = '') => `${wgt} ${s}px "Segoe UI", system-ui, sans-serif`;
const CHEESE = '#ffc94d', CRUST = '#c9843f', CHOC = '#7a4a2a', CHOC_HI = '#b8794a';

// a pizza seen from above at a slant, cut into d slices; n of them slide out
function pizza(ctx, cx, cy, r, n, d, e) {
  const ry = r * 0.5, th = r * 0.16, slices = Math.min(d, 24);
  const take = Math.round((n / d) * slices);
  const out = r * 0.16 * e;
  const order = [...Array(slices).keys()].sort((a, b) => Math.sin(((a + 0.5) / slices) * 2 * Math.PI - Math.PI / 2) - Math.sin(((b + 0.5) / slices) * 2 * Math.PI - Math.PI / 2));
  for (const i of order) {
    const a0 = (i / slices) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / slices) * 2 * Math.PI - Math.PI / 2, am = (a0 + a1) / 2;
    const on = i < take;
    const ox = on ? Math.cos(am) * out : 0, oy = on ? Math.sin(am) * out * 0.5 - out * 0.35 : 0;
    const wedge = (dy) => {
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy + dy);
      for (let k = 0; k <= 12; k++) { const a = a0 + ((a1 - a0) * k) / 12; ctx.lineTo(cx + ox + Math.cos(a) * r, cy + oy + dy + Math.sin(a) * ry); }
      ctx.closePath();
    };
    // the crust edge (stacked layers give it thickness)
    ctx.fillStyle = on ? '#9a5f2a' : '#4b3a2c';
    for (let t = th; t > 0; t -= 2) { wedge(t); ctx.fill(); }
    wedge(0);
    ctx.fillStyle = on ? CHEESE : '#3a3f46'; ctx.fill();
    ctx.strokeStyle = on ? CRUST : '#59606a'; ctx.lineWidth = 1.5; ctx.stroke();
    if (on && slices <= 16) { // a pepperoni
      const pr = r * 0.55;
      ctx.fillStyle = '#d9483b'; ctx.beginPath(); ctx.ellipse(cx + ox + Math.cos(am) * pr, cy + oy + Math.sin(am) * pr * 0.5, r * 0.07, r * 0.035, 0, 0, 7); ctx.fill();
    }
  }
}

// a chocolate bar of d squares, n of them broken off
function chocolate(ctx, x, y, w, h, n, d, e) {
  let cols = d, rows = 1;
  for (let r = Math.floor(Math.sqrt(d)); r >= 1; r--) if (d % r === 0) { rows = r; cols = d / r; break; }
  if (cols > 12 || rows > 12) { cols = 10; rows = Math.ceil(d / 10); }
  const cw = Math.min(w / cols, (h / rows) * 1.3), ch = Math.min(h / rows, cw * 0.8);
  const ox = x + (w - cw * cols) / 2, oy = y + (h - ch * rows) / 2;
  for (let i = 0; i < Math.min(d, cols * rows); i++) {
    const c = i % cols, r = Math.floor(i / cols), on = i < n;
    const px = ox + c * cw - (on ? 6 * e : 0), py = oy + r * ch - (on ? 6 * e : 0);
    ctx.fillStyle = '#3b2416'; ctx.fillRect(px + 2, py + 3, cw - 2, ch - 2);
    ctx.fillStyle = on ? CHOC_HI : CHOC; ctx.fillRect(px, py, cw - 2, ch - 2);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(px + 2, py + 2, cw - 6, Math.max(1, (ch - 2) * 0.18));
  }
}

// a clock face with that much of the hour shaded
function clock(ctx, cx, cy, r, v, e) {
  ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(74,163,255,0.55)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, v) * e); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2a2f36'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84); ctx.lineTo(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96); ctx.stroke(); }
  const a = -Math.PI / 2 + 2 * Math.PI * Math.min(1, v) * e;
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); ctx.stroke();
  ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - r * 0.5); ctx.stroke();
}

// a hundred grid with the percent filled
function hundred(ctx, x, y, s, v, e) {
  const k = Math.round(Math.min(1, v) * 100 * e), c = s / 10;
  for (let i = 0; i < 100; i++) {
    ctx.fillStyle = i < k ? '#3ddc97' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + (i % 10) * c + 0.5, y + Math.floor(i / 10) * c + 0.5, c - 1.5, c - 1.5);
  }
}

export function drawFractions(ctx, o, x, y, w, h, now) {
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.clip();
  ctx.globalAlpha = Math.min(1, (now - (o._born || 0)) / 400);
  ctx.fillStyle = 'rgba(12,17,22,0.92)'; ctx.fillRect(x, y, w, h);
  const rows = sortedRows(o), F = focusOf(o);
  ctx.textBaseline = 'alphabetic';
  if (!F) { ctx.restore(); return; }
  const eT = Math.min(1, (now - (F.row._born || 0)) / 900), e = 1 - (1 - eT) ** 3;
  const eq = equalThings(F.n, F.d);
  // heading: the fraction and its name
  ctx.fillStyle = F.row.color || '#ffd23f'; ctx.font = FONT(20, '800'); ctx.textAlign = 'left';
  ctx.fillText(`${F.n}/${F.d}`, x + 16, y + 30);
  const hw = ctx.measureText(`${F.n}/${F.d}`).width;
  ctx.fillStyle = '#cfd8df'; ctx.font = FONT(14); ctx.fillText(`${eq.name}  ·  ${fmt(F.v)}  ·  ${fmt(F.v * 100)}%`, x + 24 + hw, y + 29);
  let cy = y + 44;
  const pad = 14, inner = w - pad * 2;
  // pictures of it: pizza, chocolate, clock, hundred grid
  const wide = inner > 520, cols = wide ? 4 : 2;
  // the bars for the note lines keep their room; the pictures get what is left
  const barsNeed = rows.length * 13 + 10, tileRows = wide ? 1 : 2;
  const tile = Math.min(150, (inner - (cols - 1) * 10) / cols - 6, (h - 44 - 46 - 56 - barsNeed) / tileRows - 26);
  if (tile > 50 && F.v <= 1) {
    const tiles = [
      ['pizza', (tx, ty) => pizza(ctx, tx + tile / 2, ty + tile * 0.48, tile * 0.46, F.n, F.d, e)],
      ['chocolate bar', (tx, ty) => chocolate(ctx, tx + 4, ty + 8, tile - 8, tile - 16, F.n, F.d, e)],
      [`${fmt(F.v * 60)} min`, (tx, ty) => clock(ctx, tx + tile / 2, ty + tile / 2, tile * 0.42, F.v, e)],
      [`${fmt(F.v * 100)} of 100`, (tx, ty) => hundred(ctx, tx + tile * 0.08, ty + tile * 0.08, tile * 0.84, F.v, e)],
    ];
    const tw = (inner - (cols - 1) * 10) / cols;
    tiles.forEach(([label, draw], i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const tx = x + pad + c * (tw + 10) + (tw - tile) / 2, ty = cy + r * (tile + 26);
      draw(tx, ty);
      ctx.fillStyle = '#9aa7b1'; ctx.font = FONT(12); ctx.textAlign = 'center';
      ctx.fillText(label, tx + tile / 2, ty + tile + 16);
    });
    cy += tileRows * (tile + 26) + 4;
  }
  // a number line from 0 to 1 cut in d steps
  const maxV = Math.max(1, Math.ceil(F.v - 1e-9)), lx = x + pad + 10, lw = inner - 20, ly = cy + 16;
  ctx.strokeStyle = '#9aa7b1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + lw, ly); ctx.stroke();
  const steps = F.d * maxV;
  if (lw / steps >= 4) { ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i <= steps; i++) { const px = lx + (lw * i) / steps; ctx.moveTo(px, ly - 5); ctx.lineTo(px, ly + 5); } ctx.stroke(); }
  ctx.fillStyle = '#9aa7b1'; ctx.font = FONT(12); ctx.textAlign = 'center';
  for (let k = 0; k <= maxV; k++) ctx.fillText(String(k), lx + (lw * k) / maxV, ly + 20);
  ctx.fillStyle = F.row.color || '#ffd23f'; ctx.beginPath(); ctx.arc(lx + (lw * F.v * e) / maxV, ly, 7, 0, 7); ctx.fill();
  cy = ly + 30;
  // everything that is the same amount
  ctx.textAlign = 'left'; ctx.font = FONT(14, '700'); ctx.fillStyle = '#3ddc97';
  // as many as fit the width
  const fit = (items, sep) => { let t = ''; for (const it of items) { const n = t ? t + sep + it : '= ' + it; if (ctx.measureText(n).width > inner) break; t = n; } return t; };
  ctx.fillText(fit(eq.forms, '  =  '), x + pad, cy + 14);
  if (eq.life.length) { ctx.font = FONT(13); ctx.fillStyle = '#cfd8df'; ctx.fillText(fit(eq.life, '  ·  '), x + pad, cy + 34); cy += 20; }
  cy += 28;
  // the lines from the notes as bars, so equal amounts end at the same place
  const vals = rows.map((r) => r.n / r.d);
  const bMax = Math.max(1, ...vals.map((v) => Math.ceil(v - 1e-9)));
  const room = y + h - cy - 8;
  const rowH = Math.min(30, room / rows.length);
  if (rowH >= 9) {
    const labW = 64, valW = 54, bx = x + pad + labW, bw = inner - labW - valW, unit = bw / bMax, barH = rowH * 0.66;
    rows.forEach((r, i) => {
      const t = Math.min(1, (now - (r._born || 0)) / 650), ee = 1 - (1 - t) ** 3;
      const v = r.n / r.d, ry = cy + i * rowH + (rowH - barH) / 2;
      ctx.fillStyle = r.color || '#ffd23f'; ctx.font = FONT(Math.min(15, barH * 0.85), '700'); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(r.dec ? r.src : `${fmt(r.n)}${r.div ? '÷' : '/'}${fmt(r.d)}`, bx - 10, ry + barH / 2);
      for (let k = 0; k < bMax; k++) { ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(bx + k * unit, ry, unit - 2, barH, 3); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = r.color || '#ffd23f'; ctx.beginPath(); ctx.roundRect(bx, ry, Math.max(0, v * unit * ee - 2), barH, 3); ctx.fill();
      const pieces = r.dec ? 10 : r.d;
      if (isInt(pieces) && pieces > 1 && unit / pieces >= 3) {
        ctx.strokeStyle = 'rgba(12,17,22,0.75)'; ctx.lineWidth = 1; ctx.beginPath();
        for (let k = 0; k < bMax; k++) for (let j = 1; j < pieces; j++) { const px = bx + k * unit + ((unit - 2) * j) / pieces; ctx.moveTo(px, ry + 1); ctx.lineTo(px, ry + barH - 1); }
        ctx.stroke();
      }
      ctx.fillStyle = '#cfd8df'; ctx.font = FONT(Math.min(13, barH * 0.75)); ctx.textAlign = 'left';
      ctx.fillText('= ' + fmt(v), bx + bw + 8, ry + barH / 2);
    });
    if (rows.length > 1 && vals.every((v) => Math.abs(v - vals[0]) < 1e-9)) {
      const ex = bx + vals[0] * unit - 1;
      ctx.strokeStyle = '#3ddc97'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(ex, cy - 4); ctx.lineTo(ex, cy + rows.length * rowH + 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  ctx.restore();
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke(); ctx.restore();
  if (eT < 1) return true;
}
