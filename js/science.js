// Science diagrams: when the notes name a classic topic ("transverse wave", "pendulum", "DNA",
// "water cycle"…) the playground shows a labelled, gently moving textbook diagram of it.
// Physics, biology and earth science; chemistry, quantum, cells and fractions have their own panels.

const FONT = (px, wt = '600') => `${wt} ${px}px Inter, "Segoe UI", system-ui, sans-serif`;
const MUTED = '#9fb0bd';

function label(ctx, text, x, y, { size = 13, color = '#ffffff', align = 'center', weight = '700', base = 'middle' } = {}) {
  ctx.font = FONT(size, weight); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = base;
  ctx.fillText(text, x, y);
}
function arrow(ctx, x0, y0, x1, y1, color, w = 2.5, head = 10) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - Math.cos(a) * head * 0.6, y1 - Math.sin(a) * head * 0.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - Math.cos(a - 0.42) * head, y1 - Math.sin(a - 0.42) * head); ctx.lineTo(x1 - Math.cos(a + 0.42) * head, y1 - Math.sin(a + 0.42) * head); ctx.closePath(); ctx.fill();
}
function dimension(ctx, x0, y0, x1, y1, text, color = '#ffd23f') {
  ctx.save(); ctx.setLineDash([]);
  arrow(ctx, (x0 + x1) / 2, (y0 + y1) / 2, x0, y0, color, 1.5, 7);
  arrow(ctx, (x0 + x1) / 2, (y0 + y1) / 2, x1, y1, color, 1.5, 7);
  ctx.restore();
  if (text) label(ctx, text, (x0 + x1) / 2 + (y0 === y1 ? 0 : 14), (y0 + y1) / 2 + (y0 === y1 ? -12 : 0), { color, align: y0 === y1 ? 'center' : 'left', size: 13 });
}

// ---------- physics ----------
function wave(ctx, x, y, w, h, t) {
  const mid = y + h * 0.5, A = h * 0.28, lam = w * 0.36, k = (2 * Math.PI) / lam, ph = t * 2.2;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, mid); ctx.lineTo(x + w, mid); ctx.stroke(); ctx.setLineDash([]);
  label(ctx, 'rest position', x + w - 4, mid + 12, { size: 11, color: MUTED, align: 'right', weight: '500' });
  ctx.strokeStyle = '#4aa3ff'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let X = 0; X <= w; X += 2) { const Y = mid - A * Math.sin(k * X - ph); X ? ctx.lineTo(x + X, Y) : ctx.moveTo(x + X, Y); }
  ctx.stroke();
  // a crest and the next crest give the wavelength
  const c0 = ((ph + Math.PI / 2) / k) % lam, cx0 = x + c0 + lam * 0.1 > x + w * 0.15 ? x + c0 : x + c0 + lam;
  const cx1 = cx0 + lam;
  if (cx1 < x + w) {
    ctx.strokeStyle = 'rgba(255,210,63,0.4)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(cx0, mid - A); ctx.lineTo(cx0, mid - A - 26); ctx.moveTo(cx1, mid - A); ctx.lineTo(cx1, mid - A - 26); ctx.stroke(); ctx.setLineDash([]);
    dimension(ctx, cx0, mid - A - 20, cx1, mid - A - 20, 'wavelength λ');
    label(ctx, 'crest', cx0 - 10, mid - A - 6, { size: 12, color: '#ffffff', align: 'right' });
    label(ctx, 'trough', cx0 + lam / 2, mid + A + 16, { size: 12, color: '#ffffff' });
  }
  const ax = x + w * 0.06;
  dimension(ctx, ax, mid, ax, mid - A, 'amplitude A', '#3ddc97');
  arrow(ctx, x + w * 0.4, y + h - 12, x + w * 0.6, y + h - 12, '#ffffff', 2, 9);
  label(ctx, 'energy travels this way', x + w * 0.62, y + h - 12, { size: 12, color: MUTED, align: 'left', weight: '500' });
  label(ctx, 'speed = frequency × wavelength   (v = f λ)', x + w / 2, y + 12, { size: 13, color: '#ffffff' });
}
function pendulum(ctx, x, y, w, h, t) {
  const px = x + w * 0.42, py = y + 18, L = h * 0.72, th0 = 0.45, T = 2.2;
  const th = th0 * Math.cos((2 * Math.PI * t) / T);
  const bx = px + Math.sin(th) * L, by = py + Math.cos(th) * L, r = Math.max(10, h * 0.055);
  ctx.fillStyle = '#5b6472'; ctx.fillRect(px - 70, py - 6, 140, 6);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py + L + r); ctx.stroke();
  ctx.beginPath(); ctx.arc(px, py, L, Math.PI / 2 - th0, Math.PI / 2 + th0); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = '#d7dde4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(bx, by); ctx.stroke();
  const g = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.3, 1, bx, by, r);
  g.addColorStop(0, '#ffe7a3'); g.addColorStop(1, '#d9a21c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill();
  label(ctx, 'length L', px + Math.sin(th) * L * 0.5 + 12, py + Math.cos(th) * L * 0.5, { size: 12, align: 'left', color: '#ffd23f' });
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, 34, Math.PI / 2 - Math.max(0, th), Math.PI / 2 - Math.min(0, th)); ctx.stroke();
  label(ctx, 'θ', px + (th > 0 ? 10 : -10), py + 48, { size: 13, color: '#ffd23f' });
  // energy bars: kinetic biggest at the bottom, potential at the ends
  const ke = 1 - (th / th0) ** 2, pe = 1 - ke, bxs = x + w * 0.78, bh = h * 0.55, by0 = y + h * 0.2;
  [['KE', ke, '#ff9f43'], ['PE', pe, '#4aa3ff']].forEach(([n, v, c], i) => {
    const X = bxs + i * 46;
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.strokeRect(X, by0, 28, bh);
    ctx.fillStyle = c; ctx.fillRect(X, by0 + bh * (1 - v), 28, bh * v);
    label(ctx, n, X + 14, by0 + bh + 14, { size: 12 });
  });
  label(ctx, 'kinetic ⇄ potential', bxs + 37, by0 - 14, { size: 11, color: MUTED, weight: '500' });
  label(ctx, 'T = 2π √(L / g)', x + w * 0.78 + 37, y + h - 14, { size: 14, color: '#ffffff' });
}
function forces(ctx, x, y, w, h, t) {
  const gy = y + h * 0.7, bw = Math.min(w * 0.22, 130), bh = bw * 0.7, bx = x + w / 2 - bw / 2 + Math.sin(t * 0.8) * 0, by = gy - bh;
  ctx.fillStyle = '#4b5563'; ctx.fillRect(x + 10, gy, w - 20, 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
  for (let X = x + 14; X < x + w - 14; X += 12) { ctx.beginPath(); ctx.moveTo(X, gy + 8); ctx.lineTo(X - 8, gy + 16); ctx.stroke(); }
  const g = ctx.createLinearGradient(bx, by, bx, gy); g.addColorStop(0, '#c9a27a'); g.addColorStop(1, '#8c6a48');
  ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = '#5e4630'; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, bh);
  label(ctx, 'm', bx + bw / 2, by + bh / 2, { size: 16, color: '#2b1f14' });
  const cx = bx + bw / 2, cy = by + bh / 2, L = Math.min(h * 0.32, 110), pul = 1 + 0.04 * Math.sin(t * 2);
  arrow(ctx, cx, gy - 2, cx, gy - 2 + L * 0.95 * pul, '#ff5a5f', 3.5, 12); label(ctx, 'Weight W = mg', cx + 10, gy + L * 0.75, { align: 'left', color: '#ff8a8d' });
  arrow(ctx, cx, by, cx, by - L * 0.95 * pul, '#3ddc97', 3.5, 12); label(ctx, 'Normal force N', cx + 10, by - L * 0.75, { align: 'left', color: '#6ee7b0' });
  arrow(ctx, bx + bw, cy, bx + bw + L * 1.2 * pul, cy, '#4aa3ff', 3.5, 12); label(ctx, 'Push F', bx + bw + L * 1.2 + 8, cy, { align: 'left', color: '#7cc0ff' });
  arrow(ctx, bx, gy - 6, bx - L * 0.6 * pul, gy - 6, '#ff9f43', 3.5, 12); label(ctx, 'Friction', bx - L * 0.6 - 8, gy - 6, { align: 'right', color: '#ffb877' });
  label(ctx, 'Resultant force = F − friction  →  F = m a', x + w / 2, y + 14, { size: 13 });
  label(ctx, 'W and N balance: no up/down motion', x + w / 2, y + h - 12, { size: 12, color: MUTED, weight: '500' });
}
function lens(ctx, x, y, w, h, t) {
  const ax = y + h * 0.52, lx = x + w * 0.5, f = w * 0.2, lh = h * 0.7;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 8, ax); ctx.lineTo(x + w - 8, ax); ctx.stroke();
  label(ctx, 'principal axis', x + w - 10, ax + 12, { size: 11, color: MUTED, align: 'right', weight: '500' });
  const lg = ctx.createLinearGradient(lx - 14, 0, lx + 14, 0); lg.addColorStop(0, 'rgba(140,200,255,0.25)'); lg.addColorStop(0.5, 'rgba(190,225,255,0.55)'); lg.addColorStop(1, 'rgba(140,200,255,0.25)');
  ctx.fillStyle = lg; ctx.strokeStyle = '#9fd0ff'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.ellipse(lx, ax, 16, lh / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  label(ctx, 'convex lens', lx, ax - lh / 2 - 10, { size: 12, color: '#9fd0ff' });
  for (const s of [-1, 1]) { ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(lx + s * f, ax, 4, 0, 7); ctx.fill(); label(ctx, 'F', lx + s * f, ax + 14, { size: 12, color: '#ffd23f' }); }
  label(ctx, 'focal length f', lx + f / 2, ax + 28, { size: 11, color: '#ffd23f', weight: '500' });
  // parallel rays converge at the focal point; a light pulse runs along them
  const n = 5, run = (t * 0.45) % 1;
  for (let i = 0; i < n; i++) {
    const yy = ax - lh * 0.38 + (i / (n - 1)) * lh * 0.76;
    const fx = lx + f, ex = x + w - 14, ey = ax + (yy - ax) * (1 - (ex - lx) / f);
    ctx.strokeStyle = 'rgba(255,210,63,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 14, yy); ctx.lineTo(lx, yy); ctx.lineTo(ex, ey); ctx.stroke();
    const L1 = lx - x - 14, L2 = Math.hypot(ex - lx, ey - yy), p = run * (L1 + L2);
    const [px, py] = p < L1 ? [x + 14 + p, yy] : [lx + (ex - lx) * ((p - L1) / L2), yy + (ey - yy) * ((p - L1) / L2)];
    ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(px, py, 3, 0, 7); ctx.fill();
    void fx;
  }
  label(ctx, 'light bends as it enters and leaves the glass (refraction)', x + w / 2, y + 12, { size: 13 });
  label(ctx, 'parallel rays meet at the focal point', x + w / 2, y + h - 10, { size: 12, color: MUTED, weight: '500' });
}
function states(ctx, x, y, w, h, t) {
  const bw = (w - 40) / 3, bh = h - 60, top = y + 30;
  const kinds = [['Solid', 'fixed shape · particles vibrate in place', '#4aa3ff'], ['Liquid', 'flows · particles slide past each other', '#3ddc97'], ['Gas', 'fills its container · particles fly apart', '#ff9f43']];
  kinds.forEach(([name, note, c], i) => {
    const bx = x + 10 + i * (bw + 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(bx, top, bw, bh);
    label(ctx, name, bx + bw / 2, top - 14, { size: 14, color: c });
    const r = Math.min(bw, bh) * 0.055;
    ctx.fillStyle = c;
    if (i === 0) {
      const cols = 6, rows = 5, sx = bw / (cols + 1), sy = bh / (rows + 1.5);
      for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) { const j = a * 7 + b; ctx.beginPath(); ctx.arc(bx + sx * (a + 1) + Math.sin(t * 9 + j) * 1.5, top + bh - sy * (b + 1) + Math.cos(t * 8 + j) * 1.5, r, 0, 7); ctx.fill(); }
    } else if (i === 1) {
      for (let j = 0; j < 26; j++) { const u = ((j * 0.137 + t * 0.05 * (1 + (j % 3))) % 1), v = (j * 0.61) % 1; ctx.beginPath(); ctx.arc(bx + r + u * (bw - 2 * r), top + bh * 0.4 + r + v * (bh * 0.6 - 2 * r) + Math.sin(t * 2 + j) * 2, r, 0, 7); ctx.fill(); }
    } else {
      for (let j = 0; j < 10; j++) {
        const sp = 0.18 + (j % 4) * 0.05, u = Math.abs(((j * 0.31 + t * sp) % 2) - 1), v = Math.abs(((j * 0.57 + t * sp * 0.8) % 2) - 1);
        ctx.beginPath(); ctx.arc(bx + r + u * (bw - 2 * r), top + r + v * (bh - 2 * r), r, 0, 7); ctx.fill();
      }
    }
    ctx.font = FONT(11, '500'); ctx.fillStyle = MUTED; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const words = note.split(' · ');
    words.forEach((s, k) => ctx.fillText(s, bx + bw / 2, top + bh + 6 + k * 13));
  });
}
function solarSystem(ctx, x, y, w, h, t) {
  const cx = x + w / 2, cy = y + h / 2 + 6, R = Math.min(w / 2, h / 1.3) - 16;
  const sg = ctx.createRadialGradient(cx, cy, 2, cx, cy, R * 0.12);
  sg.addColorStop(0, '#fff6c8'); sg.addColorStop(0.5, '#ffcf4a'); sg.addColorStop(1, 'rgba(255,160,40,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(cx, cy, R * 0.12, 0, 7); ctx.fill();
  label(ctx, 'Sun', cx, cy + R * 0.1 + 8, { size: 11, color: '#ffd23f' });
  const P = [['Mercury', 0.2, '#b5b5b5', 2.5, 4.15], ['Venus', 0.29, '#e8c27a', 3.5, 1.62], ['Earth', 0.38, '#4aa3ff', 3.7, 1], ['Mars', 0.47, '#d9603b', 3, 0.53], ['Jupiter', 0.62, '#d8b08c', 7, 0.084], ['Saturn', 0.74, '#e6d199', 6, 0.034], ['Uranus', 0.86, '#9fe3ea', 4.5, 0.012], ['Neptune', 0.97, '#5b7cfa', 4.5, 0.006]];
  P.forEach(([n, d, c, s, sp], i) => {
    const rx = R * d, ry = rx * 0.62;
    ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    const a = t * 0.35 * sp ** 0.5 + i * 1.7, px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry, ps = s * Math.max(0.7, R / 200);
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(px, py, ps, 0, 7); ctx.fill();
    if (n === 'Saturn') { ctx.strokeStyle = 'rgba(230,209,153,0.8)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(px, py, ps * 1.9, ps * 0.6, -0.3, 0, 7); ctx.stroke(); }
    label(ctx, n, px, py - ps - 8, { size: 10, color: '#dbe3ea', weight: '600' });
  });
  label(ctx, 'inner rocky planets · outer gas and ice giants (not to scale)', x + w / 2, y + 12, { size: 12, color: MUTED, weight: '500' });
}

// ---------- biology ----------
function dna(ctx, x, y, w, h, t) {
  const cy = y + h / 2, amp = h * 0.28, x0 = x + 30, x1 = x + w - 30, turns = 2.2, n = 34;
  const pair = ['A-T', 'C-G', 'T-A', 'G-C', 'A-T', 'G-C', 'C-G', 'T-A'];
  const col = { A: '#ff5a5f', T: '#ffd23f', C: '#3ddc97', G: '#4aa3ff' };
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = u * turns * Math.PI * 2 + t * 0.8, X = x0 + u * (x1 - x0);
    pts.push({ X, y1: cy + Math.sin(a) * amp, y2: cy + Math.sin(a + Math.PI) * amp, z: Math.cos(a), i });
  }
  // rungs (base pairs) first, coloured by base
  for (const p of pts) {
    if (p.i % 1) continue;
    const [b1, b2] = pair[p.i % pair.length].split('-');
    const mid = (p.y1 + p.y2) / 2;
    ctx.lineWidth = 4; ctx.lineCap = 'butt';
    ctx.strokeStyle = col[b1]; ctx.globalAlpha = 0.55 + 0.45 * Math.abs(p.z); ctx.beginPath(); ctx.moveTo(p.X, p.y1); ctx.lineTo(p.X, mid); ctx.stroke();
    ctx.strokeStyle = col[b2]; ctx.beginPath(); ctx.moveTo(p.X, mid); ctx.lineTo(p.X, p.y2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // the two sugar-phosphate backbones
  for (const [k, c] of [['y1', '#c9d2dc'], ['y2', '#8fa0b3']]) {
    ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.X, p[k]) : ctx.moveTo(p.X, p[k]))); ctx.stroke();
  }
  label(ctx, 'sugar-phosphate backbone', x0 + 6, y + 14, { size: 12, align: 'left', color: '#c9d2dc' });
  const lx = x + w - 150, ly = y + h - 64;
  [['A', 'adenine', 'T'], ['C', 'cytosine', 'G']].forEach(([a, n, b], i) => {
    ctx.fillStyle = col[a]; ctx.fillRect(lx, ly + i * 22, 12, 12); ctx.fillStyle = col[b]; ctx.fillRect(lx + 14, ly + i * 22, 12, 12);
    label(ctx, `${a} pairs with ${b}`, lx + 34, ly + i * 22 + 6, { size: 12, align: 'left', color: '#ffffff' });
  });
  label(ctx, 'base pairs: the code for proteins', x + 30, y + h - 14, { size: 12, align: 'left', color: MUTED, weight: '500' });
}
function heart(ctx, x, y, w, h, t) {
  const cx = x + w / 2, cy = y + h * 0.54, s = Math.min(w * 0.42, h * 0.48), beat = 1 + 0.03 * Math.max(0, Math.sin(t * 7)) ** 6;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(beat, beat);
  // four chambers: patient's right is on the viewer's left
  const ch = [[-0.5, -0.45, 'Right atrium', '#5b7cfa'], [0.5, -0.45, 'Left atrium', '#ff5a5f'], [-0.48, 0.28, 'Right ventricle', '#4a64d8'], [0.48, 0.28, 'Left ventricle', '#e0444a']];
  ch.forEach(([u, v, n, c], i) => {
    const big = i >= 2;
    ctx.fillStyle = c; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(u * s - s * (big ? 0.44 : 0.4), v * s - s * (big ? 0.34 : 0.24), s * (big ? 0.88 : 0.8), s * (big ? 0.68 : 0.48), s * 0.14); ctx.fill(); ctx.stroke();
    label(ctx, n, u * s, v * s, { size: Math.max(11, s * 0.075), color: '#ffffff' });
  });
  ctx.fillStyle = '#7a2730'; ctx.fillRect(-s * 0.03, -s * 0.7, s * 0.06, s * 1.3);
  label(ctx, 'septum', 0, s * 0.72, { size: 11, color: MUTED, weight: '500' });
  ctx.restore();
  // blood flow: blue (low oxygen) from the body to the lungs, red (oxygen-rich) from the lungs to the body
  const f = (t * 0.6) % 1;
  const lane = (pts, c) => {
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -f * 24;
    ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(cx + a * s, cy + b * s) : ctx.moveTo(cx + a * s, cy + b * s))); ctx.stroke(); ctx.setLineDash([]);
    const [a, b] = pts[pts.length - 1], [c0, d0] = pts[pts.length - 2];
    arrow(ctx, cx + c0 * s, cy + d0 * s, cx + a * s, cy + b * s, c, 2, 9);
  };
  lane([[-1.05, -0.85], [-0.6, -0.85], [-0.55, -0.65]], '#7c9bff');
  label(ctx, 'from body', cx - 1.05 * s, cy - 0.85 * s - 10, { size: 11, color: '#7c9bff', align: 'left' });
  lane([[-0.3, 0.05], [-0.15, -0.95], [-0.5, -1.15]], '#7c9bff');
  label(ctx, 'to lungs', cx - 0.5 * s - 4, cy - 1.15 * s, { size: 11, color: '#7c9bff', align: 'right' });
  lane([[1.05, -0.85], [0.6, -0.85], [0.55, -0.65]], '#ff8a8d');
  label(ctx, 'from lungs', cx + 1.05 * s, cy - 0.85 * s - 10, { size: 11, color: '#ff8a8d', align: 'right' });
  lane([[0.3, 0.05], [0.15, -0.95], [0.5, -1.15]], '#ff8a8d');
  label(ctx, 'to body (aorta)', cx + 0.5 * s + 4, cy - 1.15 * s, { size: 11, color: '#ff8a8d', align: 'left' });
  label(ctx, 'seen from the front: the heart\'s right side is on your left', x + w / 2, y + h - 10, { size: 11, color: MUTED, weight: '500' });
}
function photosynthesis(ctx, x, y, w, h, t) {
  const lx = x + w * 0.5, ly = y + h * 0.56, s = Math.min(w, h) * 0.3;
  // sun and light
  const sx = x + 46, sy = y + 46;
  const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, 34); sg.addColorStop(0, '#fff6c8'); sg.addColorStop(1, 'rgba(255,207,74,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.arc(sx, sy, 16, 0, 7); ctx.fill();
  for (let i = 0; i < 3; i++) { ctx.setLineDash([5, 6]); ctx.lineDashOffset = -t * 30; ctx.strokeStyle = 'rgba(255,214,90,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx + 22, sy + 14 + i * 8); ctx.lineTo(lx - s * 0.5, ly - s * 0.3 + i * 12); ctx.stroke(); }
  ctx.setLineDash([]);
  label(ctx, 'light energy', sx + 26, sy - 22, { size: 12, color: '#ffd23f', align: 'left' });
  // leaf
  const g = ctx.createLinearGradient(lx - s, ly, lx + s, ly); g.addColorStop(0, '#5cb85c'); g.addColorStop(1, '#2f7d32');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx - s, ly); ctx.quadraticCurveTo(lx, ly - s * 0.9, lx + s, ly); ctx.quadraticCurveTo(lx, ly + s * 0.9, lx - s, ly); ctx.fill();
  ctx.strokeStyle = '#1f5a22'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx - s, ly); ctx.lineTo(lx + s * 0.95, ly); ctx.stroke();
  for (let i = 1; i < 5; i++) { const px = lx - s + i * s * 0.38; ctx.beginPath(); ctx.moveTo(px, ly); ctx.lineTo(px + s * 0.18, ly - s * 0.22); ctx.moveTo(px, ly); ctx.lineTo(px + s * 0.18, ly + s * 0.22); ctx.stroke(); }
  label(ctx, 'chloroplasts in the leaf', lx, ly + s * 0.62, { size: 11, color: '#c8f0c0', weight: '500' });
  const flow = (x0, y0, x1, y1, c, txt, al, atEnd) => { arrow(ctx, x0, y0, x1, y1, c, 2.5, 10); const [lx0, ly0] = atEnd ? [x1, y1] : [x0, y0]; label(ctx, txt, lx0, ly0 + (atEnd ? 16 : (y0 < y1 ? -12 : 12)), { size: 13, color: c, align: al }); };
  flow(x + w - 30, ly - s * 0.55, lx + s * 0.55, ly - s * 0.2, '#cfd8df', 'carbon dioxide in (air)', 'right');
  flow(lx, y + h - 22, lx, ly + s * 0.3, '#4aa3ff', 'water in (from roots)', 'center');
  flow(lx + s * 0.5, ly + s * 0.15, x + w - 30, ly + s * 0.55, '#7cf0b8', 'oxygen out', 'right', true);
  flow(lx - s * 0.55, ly + s * 0.15, x + 30, ly + s * 0.6, '#ffd23f', 'glucose (food) made', 'left', true);
  label(ctx, '6CO₂ + 6H₂O  →  C₆H₁₂O₆ + 6O₂', x + w / 2, y + 14, { size: 14 });
}
function waterCycle(ctx, x, y, w, h, t) {
  const sea = y + h * 0.78;
  ctx.fillStyle = '#2b5f8f'; ctx.fillRect(x + w * 0.45, sea, w * 0.55, y + h - sea);
  ctx.fillStyle = '#3d6b3a'; ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, sea - 10); ctx.lineTo(x + w * 0.12, sea - h * 0.3); ctx.lineTo(x + w * 0.24, sea - h * 0.12); ctx.lineTo(x + w * 0.32, sea - h * 0.2); ctx.lineTo(x + w * 0.47, sea); ctx.lineTo(x + w * 0.47, y + h); ctx.fill();
  ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.arc(x + w - 40, y + 40, 18, 0, 7); ctx.fill();
  // cloud
  const cx = x + w * 0.38, cy = y + h * 0.22;
  ctx.fillStyle = '#dfe6ee';
  for (const [u, v, r] of [[-40, 6, 22], [-12, -8, 30], [20, 0, 26], [44, 8, 18]]) { ctx.beginPath(); ctx.arc(cx + u, cy + v, r, 0, 7); ctx.fill(); }
  // rain
  ctx.strokeStyle = '#7cc0ff'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) { const rx = cx - 50 + i * 9, ry = cy + 30 + ((t * 120 + i * 37) % (h * 0.3)); ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 9); ctx.stroke(); }
  // rising vapour
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 4; i++) { const vx = x + w * 0.62 + i * 26; ctx.beginPath(); for (let k = 0; k < 12; k++) { const yy = sea - 8 - k * 10 - ((t * 20) % 10); ctx.lineTo(vx + Math.sin(k * 0.8 + t * 2 + i) * 5, yy); } ctx.stroke(); }
  arrow(ctx, x + w * 0.72, sea - 10, x + w * 0.6, cy + 20, '#ffffff', 2, 10); label(ctx, 'Evaporation', x + w * 0.74, sea - h * 0.3, { align: 'left' });
  label(ctx, 'Condensation', cx, cy - 44, { size: 13 });
  label(ctx, 'Precipitation', cx + 62, cy + h * 0.2, { align: 'left' });
  arrow(ctx, x + w * 0.2, sea - h * 0.1, x + w * 0.44, sea + 6, '#7cc0ff', 2, 10); label(ctx, 'Collection (run-off)', x + w * 0.3, sea + 20, { size: 12, color: '#bfe0ff' });
  label(ctx, 'the sun\'s heat drives it all', x + w - 64, y + 40, { size: 11, color: MUTED, align: 'right', weight: '500' });
}
function foodChain(ctx, x, y, w, h, t) {
  const steps = [['Sun', 'energy source', '#ffcf4a'], ['Grass', 'producer', '#5cb85c'], ['Rabbit', 'primary consumer', '#c9a27a'], ['Fox', 'secondary consumer', '#ff9f43'], ['Eagle', 'top predator', '#c08bff']];
  const n = steps.length, gap = (w - 40) / n, cy = y + h * 0.45;
  steps.forEach(([name, role, c], i) => {
    const cx = x + 20 + gap * (i + 0.5), r = Math.min(gap * 0.36, h * 0.17);
    ctx.fillStyle = c + '33'; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke();
    label(ctx, name, cx, cy, { size: Math.max(12, r * 0.32), color: '#ffffff' });
    label(ctx, role, cx, cy + r + 14, { size: 11, color: MUTED, weight: '500' });
    if (i < n - 1) {
      const nx = x + 20 + gap * (i + 1.5);
      arrow(ctx, cx + r + 4, cy, nx - r - 4, cy, '#ffffff', 2, 9);
      const p = (t * 0.5 + i * 0.15) % 1;
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(cx + r + 4 + (nx - cx - 2 * r - 8) * p, cy, 3, 0, 7); ctx.fill();
    }
  });
  label(ctx, 'arrows show where the energy goes ("is eaten by")', x + w / 2, y + 14, { size: 13 });
  label(ctx, 'only about 10% of the energy passes to the next level', x + w / 2, y + h - 14, { size: 12, color: MUTED, weight: '500' });
}

// ---------- astronomy and cosmology ----------
function moonPhases(ctx, x, y, w, h, t) {
  const cx = x + w * 0.4, cy = y + h * 0.5, R = Math.min(w * 0.24, h * 0.36), er = Math.max(12, R * 0.16), mr = Math.max(8, R * 0.09);
  // sunlight from the left
  ctx.strokeStyle = 'rgba(255,214,90,0.5)'; ctx.lineWidth = 1.5;
  for (let i = -2; i <= 2; i++) arrow(ctx, x + 6, cy + i * R * 0.38, x + 46, cy + i * R * 0.38, 'rgba(255,214,90,0.7)', 1.5, 7);
  label(ctx, 'sunlight', x + 8, y + 10, { size: 12, color: '#ffd23f', align: 'left' });
  const eg = ctx.createRadialGradient(cx - er * 0.4, cy - er * 0.3, 1, cx, cy, er);
  eg.addColorStop(0, '#9fd6ff'); eg.addColorStop(1, '#2f6fb0');
  ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(cx, cy, er, 0, 7); ctx.fill();
  label(ctx, 'Earth', cx, cy + er + 12, { size: 11 });
  ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
  const names = ['Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent', 'New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous'];
  // moon i sits at angle i·45° measured from the sun side (left) going round
  const now = (t * 0.25) % 8;
  for (let i = 0; i < 8; i++) {
    const a = Math.PI + (i * Math.PI) / 4, mx = cx + Math.cos(a) * R * -1, my = cy + Math.sin(a) * R;
    // in orbit: lit half faces the sun (left)
    ctx.fillStyle = '#2a2f38'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8e6df'; ctx.beginPath(); ctx.arc(mx, my, mr, Math.PI / 2, Math.PI * 1.5); ctx.fill();
    if (Math.floor(now) === i) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, mr + 4, 0, 7); ctx.stroke(); }
    void names;
  }
  // what we see from Earth for the highlighted position
  const k = Math.floor(now), ph = k / 8; // 0 full … 0.5 new
  const vx = x + w - 70, vy = cy, vr = Math.min(44, h * 0.16);
  ctx.fillStyle = '#2a2f38'; ctx.beginPath(); ctx.arc(vx, vy, vr, 0, 7); ctx.fill();
  // lit fraction: phase angle → terminator ellipse
  const lit = (1 + Math.cos(ph * 2 * Math.PI)) / 2, waxing = ph > 0.5;
  ctx.save(); ctx.beginPath(); ctx.arc(vx, vy, vr, 0, 7); ctx.clip();
  ctx.fillStyle = '#e8e6df';
  ctx.beginPath(); ctx.arc(vx, vy, vr, -Math.PI / 2, Math.PI / 2, waxing ? false : true);
  ctx.ellipse(vx, vy, Math.abs(1 - 2 * lit) * vr, vr, 0, Math.PI / 2, -Math.PI / 2, lit > 0.5 ? (waxing ? false : true) : (waxing ? true : false));
  ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(vx, vy, vr, 0, 7); ctx.stroke();
  label(ctx, 'seen from Earth', vx, vy - vr - 14, { size: 11, color: MUTED, weight: '500' });
  label(ctx, names[k], vx, vy + vr + 16, { size: 13, color: '#ffd23f' });
  label(ctx, 'half the Moon is always lit; we see a changing part of it (29.5 days)', x + w / 2, y + h - 8, { size: 11, color: MUTED, weight: '500' });
}
function starLife(ctx, x, y, w, h, t) {
  const pulse = 1 + 0.05 * Math.sin(t * 2);
  const glow = (cx, cy, r, c0, c1) => { const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 1.6); g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 1.6, 0, 7); ctx.fill(); };
  const row = (yy, items, tag, c) => {
    label(ctx, tag, x + 4, yy - h * 0.13, { size: 12, color: c, align: 'left' });
    const gap = (w - 20) / items.length;
    items.forEach(([n, r, c0, c1, note], i) => {
      const cx = x + 10 + gap * (i + 0.5);
      if (n === 'Nebula') { for (let k = 0; k < 7; k++) glow(cx + Math.sin(k * 2.1) * r * 0.7, yy + Math.cos(k * 1.7) * r * 0.5, r * 0.6, c0, c1); }
      else if (n.includes('Supernova')) { glow(cx, yy, r * pulse, c0, c1); ctx.strokeStyle = 'rgba(255,240,200,0.7)'; ctx.lineWidth = 1.5; for (let k = 0; k < 10; k++) { const a = k * 0.63 + t * 0.2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.5, yy + Math.sin(a) * r * 0.5); ctx.lineTo(cx + Math.cos(a) * r * 1.5 * pulse, yy + Math.sin(a) * r * 1.5 * pulse); ctx.stroke(); } }
      else if (n === 'Black hole') { glow(cx, yy, r * 1.2, 'rgba(255,170,80,0.9)', 'rgba(120,60,20,0.4)'); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, yy, r * 0.55, 0, 7); ctx.fill(); }
      else glow(cx, yy, r * (n.includes('giant') ? pulse : 1), c0, c1);
      label(ctx, n, cx, yy + h * 0.13, { size: 12 });
      label(ctx, note, cx, yy + h * 0.13 + 14, { size: 10, color: MUTED, weight: '500' });
      if (i < items.length - 1) arrow(ctx, cx + gap * 0.32, yy, cx + gap * 0.68, yy, 'rgba(255,255,255,0.6)', 1.5, 7);
    });
  };
  const s = Math.min(w / 14, h / 8);
  row(y + h * 0.27, [['Nebula', s, 'rgba(200,140,255,0.5)', 'rgba(80,60,160,0.25)', 'gas and dust'], ['Sun-like star', s * 0.7, '#fff6c8', 'rgba(255,200,60,0.7)', '10 billion years'], ['Red giant', s * 1.2, '#ffd0a0', 'rgba(230,90,40,0.7)', 'swells up'], ['Planetary nebula', s, 'rgba(120,220,255,0.6)', 'rgba(60,120,200,0.25)', 'outer layers drift off'], ['White dwarf', s * 0.35, '#ffffff', 'rgba(180,210,255,0.8)', 'cools slowly']], 'stars like the Sun', '#ffd23f');
  row(y + h * 0.72, [['Nebula', s, 'rgba(200,140,255,0.5)', 'rgba(80,60,160,0.25)', 'gas and dust'], ['Massive star', s * 0.9, '#e6f0ff', 'rgba(110,160,255,0.8)', 'burns fast'], ['Red supergiant', s * 1.4, '#ffc090', 'rgba(220,70,30,0.7)', 'huge'], ['Supernova', s * 1.1, '#ffffff', 'rgba(255,220,140,0.8)', 'explodes'], ['Black hole', s * 0.8, '', '', 'or a neutron star']], 'stars over 8× the Sun', '#7cc0ff');
}
function universeTimeline(ctx, x, y, w, h, t) {
  // time since the Big Bang on a log axis so the early moments fit next to 13.8 billion years
  const ev = [
    [1e-43, 'Big Bang', 'space and time begin'],
    [1e-32, 'Inflation', 'universe balloons'],
    [1e-6, 'Protons form', 'from quarks'],
    [180, 'First nuclei', 'hydrogen, helium (3 min)'],
    [380000 * 3.15e7, 'First light', 'atoms form (380,000 yr)'],
    [2e8 * 3.15e7, 'First stars', '200 million yr'],
    [1e9 * 3.15e7, 'Galaxies', '1 billion yr'],
    [9.2e9 * 3.15e7, 'Sun and Earth', '9.2 billion yr'],
    [10e9 * 3.15e7, 'First life', '~3.8 billion years ago'],
    [13.8e9 * 3.15e7, 'Today', '13.8 billion years'],
  ];
  // events evenly spaced (the real gaps are wildly different: the labels give the times)
  const X = (s) => { const i = ev.findIndex((e) => e[0] === s); return x + 56 + (i / (ev.length - 1)) * (w - 112); };
  const ay = y + h * 0.55;
  // the widening universe behind the axis
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(255,240,200,0.9)'); g.addColorStop(0.35, 'rgba(255,150,80,0.35)'); g.addColorStop(0.62, 'rgba(90,110,220,0.25)'); g.addColorStop(1, 'rgba(20,30,70,0.25)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x + 20, ay); ctx.lineTo(x + w - 20, ay - h * 0.3); ctx.lineTo(x + w - 20, ay + h * 0.3); ctx.closePath(); ctx.fill();
  // twinkling stars after "First stars"
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 40; i++) { const u = 0.62 + ((i * 0.618) % 1) * 0.36, v = ((i * 0.37) % 1) - 0.5, px = x + 20 + u * (w - 40), py = ay + v * h * 0.5 * (u - 0.1); ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i)); ctx.fillRect(px, py, 1.6, 1.6); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 20, ay); ctx.lineTo(x + w - 20, ay); ctx.stroke();
  ev.forEach(([s, n, note], i) => {
    const px = X(s), up = i % 2 === 0, ly = up ? ay - h * 0.4 + (i % 4 === 0 ? 0 : h * 0.15) : ay + h * 0.28 - (i % 4 === 1 ? 0 : h * 0.13);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, ay); ctx.lineTo(px, ly + (up ? 8 : -8)); ctx.stroke();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(px, ay, 4, 0, 7); ctx.fill();
    label(ctx, n, px, ly - (up ? 6 : -6), { size: 12 });
    label(ctx, note, px, ly + (up ? 8 : 20), { size: 10, color: MUTED, weight: '500' });
  });
  // a light pulse travels the history
  const p = (t * 0.08) % 1; ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(x + 20 + p * (w - 40), ay, 3.5, 0, 7); ctx.fill();
  label(ctx, 'time after the Big Bang: the early steps take a split second, the later ones billions of years', x + w / 2, y + h - 6, { size: 11, color: MUTED, weight: '500' });
}
function microMacro(ctx, x, y, w, h, t) {
  const S = [
    [-35, 'Planck length', '10⁻³⁵ m', '#c08bff'], [-15, 'Proton', '10⁻¹⁵ m', '#ff5a5f'], [-10, 'Atom', '10⁻¹⁰ m', '#ff9f43'],
    [-9, 'DNA width', '2 nm', '#ffd23f'], [-7, 'Virus', '100 nm', '#3ddc97'], [-5, 'Cell', '10 µm', '#f6b9a5'],
    [-3, 'Grain of sand', '1 mm', '#e0c58a'], [0, 'Human', '1.7 m', '#ffffff'], [3, 'Mountain', '~km', '#8fb38a'],
    [7, 'Earth', '12,700 km', '#4aa3ff'], [9, 'Sun', '1.4 million km', '#ffcf4a'], [13, 'Solar system', '~10¹³ m', '#cfd8df'],
    [21, 'Milky Way', '100,000 light-years', '#c9b3f0'], [26, 'Observable universe', '93 billion ly', '#7cc0ff'],
  ];
  const lo = -36, hi = 27, X = (e) => x + 16 + ((e - lo) / (hi - lo)) * (w - 32);
  const ay = y + h * 0.58;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 16, ay); ctx.lineTo(x + w - 16, ay); ctx.stroke();
  for (let e = -35; e <= 25; e += 10) { const px = X(e); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.moveTo(px, ay - 4); ctx.lineTo(px, ay + 4); ctx.stroke(); label(ctx, `10${String(e).replace('-', '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])}`, px, ay + 14, { size: 10, color: MUTED, weight: '500' }); }
  // a zoom window sweeping from tiny to huge
  const sweep = (Math.sin(t * 0.25 - Math.PI / 2) + 1) / 2, ze = lo + 1 + sweep * (hi - lo - 2);
  const zx = X(ze);
  ctx.fillStyle = 'rgba(255,210,63,0.12)'; ctx.fillRect(zx - 26, ay - h * 0.42, 52, h * 0.42 + 6);
  ctx.strokeStyle = 'rgba(255,210,63,0.6)'; ctx.lineWidth = 1; ctx.strokeRect(zx - 26, ay - h * 0.42, 52, h * 0.42 + 6);
  S.forEach(([e, n, size, c], i) => {
    const tier = Math.floor(i / 2) % 3, px = X(e), up = i % 2 === 0, ly = up ? ay - h * 0.14 - tier * h * 0.13 : ay + h * 0.12 + tier * h * 0.11;
    const near = Math.max(0, 1 - Math.abs(e - ze) / 4);
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(px, ay, 4 + near * 3, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, ay); ctx.lineTo(px, ly + (up ? 8 : -12)); ctx.stroke();
    ctx.globalAlpha = 0.65 + 0.35 * near;
    const al = px > x + w - 70 ? 'right' : px < x + 60 ? 'left' : 'center', tx = al === 'right' ? px + 6 : al === 'left' ? px - 6 : px;
    label(ctx, n, tx, ly - (up ? 6 : -2), { size: 11 + near * 1.5, color: c, align: al });
    label(ctx, size, tx, ly + (up ? 8 : 14), { size: 10, color: MUTED, weight: '500', align: al });
    ctx.globalAlpha = 1;
  });
  label(ctx, 'sizes in metres: each tick is 10 billion times bigger than the last', x + w / 2, y + h - 6, { size: 11, color: MUTED, weight: '500' });
}

// ---------- more physics ----------
function emSpectrum(ctx, x, y, w, h, t) {
  const bands = [['Radio', '#8a6bc9', 'broadcasting', '> 1 m'], ['Microwave', '#6b7fd9', 'cooking, phones', '1 mm'], ['Infrared', '#d9603b', 'heat, remotes', '700 nm'], ['Visible', null, 'what we see', '400–700 nm'], ['Ultraviolet', '#b46bff', 'sunburn', '10 nm'], ['X-ray', '#5fb6c9', 'bones', '0.01 nm'], ['Gamma', '#3ddc97', 'radioactivity', '< 0.01 nm']];
  const bw = (w - 20) / bands.length, by = y + h * 0.42, bh = h * 0.16;
  bands.forEach(([n, c, use, lam], i) => {
    const bx = x + 10 + i * bw;
    if (c) { ctx.fillStyle = c; ctx.fillRect(bx, by, bw - 2, bh); }
    else { const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); ['#ff3030', '#ff9a30', '#ffee40', '#40d040', '#3080ff', '#7040d0'].forEach((cc, k) => g.addColorStop(k / 5, cc)); ctx.fillStyle = g; ctx.fillRect(bx, by, bw - 2, bh); }
    label(ctx, n, bx + bw / 2, by - 12, { size: 12 });
    label(ctx, use, bx + bw / 2, by + bh + 14, { size: 10, color: MUTED, weight: '500' });
    label(ctx, lam, bx + bw / 2, by + bh + 28, { size: 10, color: '#cfd8df', weight: '500' });
  });
  // a wave that gets shorter left to right
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.beginPath();
  let ph = 0;
  for (let X = 0; X <= w - 20; X += 1.5) { const u = X / (w - 20), k = 0.02 * Math.pow(30, u); ph += k * 1.5; const Y = y + h * 0.2 + Math.sin(ph - t * 4) * h * 0.08; X ? ctx.lineTo(x + 10 + X, Y) : ctx.moveTo(x + 10 + X, Y); }
  ctx.stroke();
  arrow(ctx, x + 10, y + h - 14, x + w - 10, y + h - 14, '#ffd23f', 1.6, 9);
  label(ctx, 'longer wavelength, lower energy', x + 12, y + h - 26, { size: 11, align: 'left', color: '#ffd23f', weight: '500' });
  label(ctx, 'shorter wavelength, higher energy', x + w - 12, y + h - 26, { size: 11, align: 'right', color: '#ffd23f', weight: '500' });
}
function magnet(ctx, x, y, w, h, t) {
  const cx = x + w / 2, cy = y + h / 2, mw = Math.min(w * 0.36, 220), mh = Math.min(h * 0.16, 48);
  // field lines: leave the N pole, curve round and enter the S pole (arrows travel along them)
  const nx = cx + mw / 2, sx = cx - mw / 2;
  const bez = (p0, p1, p2, p3, u) => { const q = 1 - u; return [q * q * q * p0[0] + 3 * q * q * u * p1[0] + 3 * q * u * u * p2[0] + u * u * u * p3[0], q * q * q * p0[1] + 3 * q * q * u * p1[1] + 3 * q * u * u * p2[1] + u * u * u * p3[1]]; };
  for (let k = 1; k <= 5; k++) for (const side of [-1, 1]) {
    const off = mh * 0.42 * (k / 5), H = (h * 0.32) * (k / 5) ** 0.9, d = mw * 0.4 + k * w * 0.065;
    const P0 = [nx, cy + side * off], P1 = [nx + d, cy + side * (off + H * 1.15)], P2 = [sx - d, cy + side * (off + H * 1.15)], P3 = [sx, cy + side * off];
    ctx.strokeStyle = 'rgba(124,192,255,0.55)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(...P0); ctx.bezierCurveTo(...P1, ...P2, ...P3); ctx.stroke();
    const u = (t * 0.15 + k * 0.17 + (side > 0 ? 0.5 : 0)) % 1, a = bez(P0, P1, P2, P3, u), b = bez(P0, P1, P2, P3, Math.min(1, u + 0.02));
    arrow(ctx, a[0], a[1], b[0] + (b[0] - a[0]) * 2, b[1] + (b[1] - a[1]) * 2, '#7cc0ff', 1.3, 7);
  }
  ctx.strokeStyle = 'rgba(124,192,255,0.55)'; ctx.beginPath(); ctx.moveTo(cx - w * 0.48, cy); ctx.lineTo(sx, cy); ctx.moveTo(nx, cy); ctx.lineTo(cx + w * 0.48, cy); ctx.stroke();
  arrow(ctx, cx + w * 0.4, cy, cx + w * 0.44, cy, '#7cc0ff', 1.3, 7); arrow(ctx, cx - w * 0.44, cy, cx - w * 0.4, cy, '#7cc0ff', 1.3, 7);
  ctx.fillStyle = '#4a64d8'; ctx.fillRect(cx - mw / 2, cy - mh / 2, mw / 2, mh);
  ctx.fillStyle = '#e0444a'; ctx.fillRect(cx, cy - mh / 2, mw / 2, mh);
  label(ctx, 'S', cx - mw / 4, cy, { size: 20, weight: '800' }); label(ctx, 'N', cx + mw / 4, cy, { size: 20, weight: '800' });
  label(ctx, 'field lines go from N to S; closer lines = stronger field', x + w / 2, y + 10, { size: 12, color: MUTED, weight: '500' });
}
function projectile(ctx, x, y, w, h, t) {
  const gx = x + 30, gy = y + h - 30, R = w - 70, H = h * 0.62, T = 3.2, p = (t % (T + 0.8)) / T;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 10, gy); ctx.lineTo(x + w - 10, gy); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,210,63,0.5)'; ctx.setLineDash([4, 5]); ctx.beginPath();
  for (let u = 0; u <= 1; u += 0.02) { const X = gx + u * R, Y = gy - 4 * H * u * (1 - u); u ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
  ctx.stroke(); ctx.setLineDash([]);
  const u = Math.min(1, p), bx = gx + u * R, by = gy - 4 * H * u * (1 - u);
  // velocity parts: horizontal stays, vertical shrinks then reverses
  const vx = 46, vy = 4 * H * (1 - 2 * u) / R * vx;
  arrow(ctx, bx, by, bx + vx, by, '#4aa3ff', 2, 8);
  if (Math.abs(vy) > 4) arrow(ctx, bx, by, bx, by - vy, '#ff9f43', 2, 8);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bx, by, 7, 0, 7); ctx.fill();
  label(ctx, 'horizontal speed stays the same', x + w - 14, y + 16, { size: 12, color: '#7cc0ff', align: 'right' });
  label(ctx, 'vertical speed: gravity slows it, then speeds it down', x + w - 14, y + 34, { size: 12, color: '#ffb877', align: 'right' });
  label(ctx, 'max height', gx + R / 2, gy - H - 12, { size: 12, color: '#ffd23f' });
  dimension(ctx, gx, gy + 14, gx + R, gy + 14, '');
  label(ctx, 'range', gx + R / 2, gy + 24, { size: 12, color: '#ffd23f' });
  label(ctx, 'path is a parabola', gx + R * 0.12, gy - H * 0.55, { size: 11, color: MUTED, align: 'right', weight: '500' });
}

// ---------- more earth and space ----------
function earthLayers(ctx, x, y, w, h) {
  const cx = x + w * 0.34, cy = y + h * 0.55, R = Math.min(w * 0.3, h * 0.48);
  const L = [[1, '#5b8f4a', 'Crust', 'solid rock, 5–70 km'], [0.97, '#e07a3a', 'Mantle', 'hot, slowly flowing rock'], [0.55, '#f2b33a', 'Outer core', 'liquid iron and nickel'], [0.2, '#fff0b0', 'Inner core', 'solid iron, ~5,400 °C']];
  // the planet, with a quarter cut away to show the inside
  const og = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
  og.addColorStop(0, '#5fa8e6'); og.addColorStop(1, '#1f4f8a');
  ctx.fillStyle = og; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip(); ctx.fillStyle = '#4f8a45';
  for (const [u, v, a, b] of [[-0.45, -0.2, 0.3, 0.42], [-0.2, 0.45, 0.38, 0.22], [0.35, 0.4, 0.25, 0.3], [-0.65, 0.35, 0.18, 0.2]]) { ctx.beginPath(); ctx.ellipse(cx + u * R, cy + v * R, a * R, b * R, u * 2, 0, 7); ctx.fill(); }
  ctx.restore();
  L.forEach(([f, c], i) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * f);
    g.addColorStop(0, i === 3 ? '#fffbe0' : c); g.addColorStop(1, c);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R * f, -Math.PI / 2, 0); ctx.closePath(); ctx.fill();
  });
  L.forEach(([f, c, n, note], i) => {
    const r = i === 0 ? R * 0.985 : (R * f + R * (L[i + 1] ? L[i + 1][0] : 0)) / 2, a = -Math.PI / 4;
    const ax = cx + Math.cos(a) * r, ay = cy + Math.sin(a) * r, lx = x + w * 0.7, ly = y + h * 0.2 + i * h * 0.19;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lx - 8, ly); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ax, ay, 2.5, 0, 7); ctx.fill();
    label(ctx, n, lx, ly - 6, { align: 'left', color: c === '#fff0b0' ? '#fff0b0' : c });
    label(ctx, note, lx, ly + 10, { align: 'left', size: 11, color: MUTED, weight: '500' });
  });
}
function seasons(ctx, x, y, w, h, t) {
  const cx = x + w / 2, cy = y + h * 0.52, rx = w * 0.38, ry = h * 0.3, er = Math.max(10, Math.min(w, h) * 0.05), tilt = 23.5 * Math.PI / 180;
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); ctx.stroke();
  const sg = ctx.createRadialGradient(cx, cy, 2, cx, cy, er * 2.2); sg.addColorStop(0, '#fff6c8'); sg.addColorStop(0.5, '#ffcf4a'); sg.addColorStop(1, 'rgba(255,160,40,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(cx, cy, er * 2.2, 0, 7); ctx.fill();
  label(ctx, 'Sun', cx, cy + er * 2.2 + 6, { size: 11, color: '#ffd23f' });
  const pos = [[0, 'June', 'northern summer'], [Math.PI / 2, 'September', 'equinox'], [Math.PI, 'December', 'northern winter'], [Math.PI * 1.5, 'March', 'equinox']];
  const cur = (t * 0.12) % (Math.PI * 2);
  const drawEarth = (a, big) => {
    const ex = cx - Math.cos(a) * rx, ey = cy + Math.sin(a) * ry, r = er * (big ? 1.2 : 1);
    ctx.save(); ctx.translate(ex, ey);
    // day side faces the Sun
    const toSun = Math.atan2(cy - ey, cx - ex);
    ctx.fillStyle = '#1d3555'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#4aa3ff'; ctx.beginPath(); ctx.arc(0, 0, r, toSun - Math.PI / 2, toSun + Math.PI / 2); ctx.fill();
    // the axis always tilts the same way (to the right here)
    ctx.rotate(tilt); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -r * 1.6); ctx.lineTo(0, r * 1.6); ctx.stroke();
    label(ctx, 'N', 0, -r * 1.6 - 7, { size: 10 });
    ctx.restore();
    return [ex, ey];
  };
  pos.forEach(([a, m, note]) => { const [ex, ey] = drawEarth(a, false); const below = Math.sin(a) > 0.5 ? 1 : Math.sin(a) < -0.5 ? -1 : 1; label(ctx, m, ex, ey + below * (er * 2.4 + 6), { size: 12 }); label(ctx, note, ex, ey + below * (er * 2.4 + 20), { size: 10, color: MUTED, weight: '500' }); });
  const [mx, my] = drawEarth(cur, true);
  ctx.strokeStyle = 'rgba(255,210,63,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(mx, my, er * 1.9, 0, 7); ctx.stroke();
  label(ctx, 'Earth\'s axis is tilted 23.5°: the half leaning toward the Sun has summer', x + w / 2, y + 10, { size: 12 });
}
function rockCycle(ctx, x, y, w, h, t) {
  const cx = x + w / 2, cy = y + h * 0.53, r = Math.min(w * 0.34, h * 0.38);
  const nodes = [[-Math.PI / 2, 'Igneous rock', 'granite, basalt', '#e07a3a'], [Math.PI / 6, 'Sedimentary rock', 'sandstone, limestone', '#e0c58a'], [Math.PI * 5 / 6, 'Metamorphic rock', 'marble, slate', '#9fa8c9']];
  const P = nodes.map(([a]) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  const mid = [cx, cy];
  const links = [[0, 1, 'weathering, erosion, deposition'], [1, 2, 'heat and pressure'], [2, 0, 'melting, cooling'], [1, 0, ''], [0, 2, '']];
  links.forEach(([a, b, txt], i) => {
    const [x0, y0] = P[a], [x1, y1] = P[b], k = i < 3 ? 0.62 : 0.5, off = i < 3 ? 1 : -1;
    const mx = (x0 + x1) / 2 + (mid[0] - (x0 + x1) / 2) * (i < 3 ? -0.35 : 0.25), my = (y0 + y1) / 2 + (mid[1] - (y0 + y1) / 2) * (i < 3 ? -0.35 : 0.25);
    ctx.strokeStyle = i < 3 ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = i < 3 ? 2 : 1.3;
    const sx = x0 + (mx - x0) * 0.25, sy = y0 + (my - y0) * 0.25, ex = x1 + (mx - x1) * 0.25, ey = y1 + (my - y1) * 0.25;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    arrow(ctx, ex + (mx - ex) * 0.08, ey + (my - ey) * 0.08, ex, ey, ctx.strokeStyle, ctx.lineWidth, 9);
    const p = (t * 0.25 + i * 0.2) % 1, q = 1 - p;
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(q * q * sx + 2 * q * p * mx + p * p * ex, q * q * sy + 2 * q * p * my + p * p * ey, 2.5, 0, 7); ctx.fill();
    if (txt) label(ctx, txt, mx + (mx - cx) * 0.18, my + (my - cy) * 0.18, { size: 11, color: '#cfd8df', weight: '500' });
    void k; void off;
  });
  nodes.forEach(([, n, ex, c], i) => {
    const [px, py] = P[i];
    ctx.fillStyle = c + '33'; ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(px - 70, py - 22, 140, 44, 10); ctx.fill(); ctx.stroke();
    label(ctx, n, px, py - 6, { size: 13, color: '#ffffff' }); label(ctx, ex, px, py + 10, { size: 10, color: MUTED, weight: '500' });
  });
  label(ctx, 'magma', cx, cy, { size: 12, color: '#ff9f43' });
}

// ---------- more biology ----------
function mitosis(ctx, x, y, w, h, t) {
  const st = [['Interphase', 'DNA copies itself'], ['Prophase', 'chromosomes condense'], ['Metaphase', 'line up in the middle'], ['Anaphase', 'pulled apart'], ['Telophase', 'two nuclei form'], ['Cytokinesis', 'two identical cells']];
  const n = st.length, gw = (w - 10) / n, r = Math.min(gw * 0.42, h * 0.28), cy = y + h * 0.45;
  const active = Math.floor((t * 0.5) % n);
  st.forEach(([name, note], i) => {
    const cx = x + 5 + gw * (i + 0.5);
    ctx.globalAlpha = i === active ? 1 : 0.7;
    ctx.fillStyle = 'rgba(246,190,170,0.9)'; ctx.strokeStyle = '#b8574a'; ctx.lineWidth = 1.5;
    if (i === 5) { for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + s * r * 0.48, cy, r * 0.5, r * 0.62, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#7c5cc4'; ctx.beginPath(); ctx.arc(cx + s * r * 0.48, cy, r * 0.2, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(246,190,170,0.9)'; } }
    else {
      ctx.beginPath(); if (i === 4) ctx.ellipse(cx, cy, r * 1.0, r * 0.7, 0, 0, 7); else ctx.ellipse(cx, cy, r * (i === 3 ? 0.95 : 0.8), r * 0.8, 0, 0, 7); ctx.fill(); ctx.stroke();
      if (i === 4) { ctx.strokeStyle = '#b8574a'; ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.7); ctx.lineTo(cx, cy - r * 0.45); ctx.moveTo(cx, cy + r * 0.7); ctx.lineTo(cx, cy + r * 0.45); ctx.stroke(); }
      const chrom = (px, py, ang, col, s = 1) => { ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, r * 0.07) * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-r * 0.13, -r * 0.16); ctx.lineTo(r * 0.13, r * 0.16); ctx.moveTo(r * 0.13, -r * 0.16); ctx.lineTo(-r * 0.13, r * 0.16); ctx.stroke(); ctx.restore(); };
      const cols = ['#4aa3ff', '#ff5a5f', '#3ddc97', '#ffd23f'];
      if (i === 0) { ctx.fillStyle = 'rgba(124,92,196,0.85)'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.42, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(220,200,255,0.6)'; ctx.lineWidth = 1; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(cx + Math.sin(k * 2) * r * 0.15, cy + Math.cos(k * 3) * r * 0.12, r * 0.12, k, k + 3); ctx.stroke(); } }
      if (i === 1) { ctx.strokeStyle = 'rgba(124,92,196,0.6)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(cx, cy, r * 0.48, 0, 7); ctx.stroke(); ctx.setLineDash([]); cols.forEach((c, k) => chrom(cx + Math.cos(k * 1.6) * r * 0.25, cy + Math.sin(k * 1.6) * r * 0.22, k, c)); }
      if (i === 2) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(cx - r * 0.75, cy); ctx.lineTo(cx, cy + k * r * 0.12); ctx.lineTo(cx + r * 0.75, cy); ctx.stroke(); } cols.forEach((c, k) => chrom(cx, cy - r * 0.42 + k * r * 0.28, 0.8, c)); }
      if (i === 3 || i === 4) { const d = i === 3 ? 0.42 : 0.58; cols.forEach((c, k) => { for (const s of [-1, 1]) { ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, r * 0.07); ctx.beginPath(); ctx.moveTo(cx + s * r * d, cy - r * 0.36 + k * r * 0.24); ctx.lineTo(cx + s * r * (d - 0.14), cy - r * 0.36 + k * r * 0.24 + r * 0.06); ctx.stroke(); } }); if (i === 4) for (const s of [-1, 1]) { ctx.strokeStyle = 'rgba(124,92,196,0.7)'; ctx.beginPath(); ctx.arc(cx + s * r * 0.52, cy, r * 0.4, 0, 7); ctx.stroke(); } }
    }
    ctx.globalAlpha = 1;
    label(ctx, name, cx, cy + r + 16, { size: 12, color: i === active ? '#ffd23f' : '#ffffff' });
    label(ctx, note, cx, cy + r + 31 + (i % 2) * 13, { size: 10, color: MUTED, weight: '500' });
  });
  label(ctx, 'one cell divides into two identical cells (growth and repair)', x + w / 2, y + 10, { size: 12 });
}
function neuron(ctx, x, y, w, h, t) {
  const cy = y + h * 0.5, sx = x + w * 0.18, ax0 = sx + 34, ax1 = x + w * 0.82;
  // dendrites
  ctx.strokeStyle = '#c08bff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let k = 0; k < 7; k++) { const a = Math.PI * 0.55 + (k / 6) * Math.PI * 0.9; const x1 = sx + Math.cos(a) * 60, y1 = cy + Math.sin(a) * 60; ctx.beginPath(); ctx.moveTo(sx, cy); ctx.quadraticCurveTo((sx + x1) / 2 + 6, (cy + y1) / 2 - 6, x1, y1); ctx.stroke(); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + Math.cos(a + 0.5) * 18, y1 + Math.sin(a + 0.5) * 18); ctx.moveTo(x1, y1); ctx.lineTo(x1 + Math.cos(a - 0.5) * 18, y1 + Math.sin(a - 0.5) * 18); ctx.stroke(); ctx.lineWidth = 3; }
  // cell body and nucleus
  ctx.fillStyle = '#b48be8'; ctx.beginPath(); ctx.arc(sx, cy, 30, 0, 7); ctx.fill();
  ctx.fillStyle = '#6a42b8'; ctx.beginPath(); ctx.arc(sx, cy, 11, 0, 7); ctx.fill();
  // axon with myelin sheath
  ctx.strokeStyle = '#c08bff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ax0, cy); ctx.lineTo(ax1, cy); ctx.stroke();
  const seg = (ax1 - ax0 - 20) / 5;
  for (let k = 0; k < 5; k++) { ctx.fillStyle = '#f3e6c2'; ctx.beginPath(); ctx.roundRect(ax0 + 12 + k * seg, cy - 9, seg - 10, 18, 9); ctx.fill(); }
  // axon terminals
  ctx.lineWidth = 2;
  for (let k = -2; k <= 2; k++) { const ex = ax1 + 40, ey = cy + k * 18; ctx.beginPath(); ctx.moveTo(ax1, cy); ctx.quadraticCurveTo(ax1 + 20, cy, ex, ey); ctx.stroke(); ctx.fillStyle = '#c08bff'; ctx.beginPath(); ctx.arc(ex + 4, ey, 5, 0, 7); ctx.fill(); }
  // the signal: a pulse jumping between the gaps
  const p = (t * 0.45) % 1, px = ax0 + p * (ax1 - ax0);
  const g = ctx.createRadialGradient(px, cy, 1, px, cy, 16); g.addColorStop(0, 'rgba(255,240,140,1)'); g.addColorStop(1, 'rgba(255,210,63,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, cy, 16, 0, 7); ctx.fill();
  const tag = (tx, ty, lx, ly, n, note) => { ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(lx, ly + (ly < ty ? 10 : -14)); ctx.stroke(); label(ctx, n, lx, ly, { size: 12 }); label(ctx, note, lx, ly + 14, { size: 10, color: MUTED, weight: '500' }); };
  tag(sx - 50, cy - 40, x + w * 0.1, y + 18, 'Dendrites', 'receive signals');
  tag(sx, cy + 30, sx + 20, y + h - 34, 'Cell body', 'with the nucleus');
  tag(ax0 + 12 + seg * 1.5, cy - 9, ax0 + seg * 1.5, y + 18, 'Myelin sheath', 'speeds up the signal');
  tag(ax0 + 12 + seg * 3, cy + 6, ax0 + seg * 3.2, y + h - 34, 'Axon', 'carries the impulse');
  tag(ax1 + 44, cy + 36, x + w - 50, y + h - 34, 'Axon terminals', 'pass it on (synapse)');
  arrow(ctx, x + w * 0.4, y + h * 0.3, x + w * 0.6, y + h * 0.3, '#ffd23f', 1.6, 8);
  label(ctx, 'signal direction', x + w * 0.5, y + h * 0.3 - 12, { size: 11, color: '#ffd23f', weight: '500' });
}

// ---------- chemistry and maths ----------
function phScale(ctx, x, y, w, h, t) {
  const cols = ['#e3262a', '#ed4a26', '#f37a22', '#f7a51e', '#f8cf1c', '#cfdc22', '#8ccb2e', '#3ba845', '#2aa38c', '#2a8fc4', '#2f6cc0', '#3b4fb0', '#4b3a9e', '#5a2e8e', '#4b1f73'];
  const bw = (w - 20) / 15, by = y + h * 0.4, bh = h * 0.18;
  const items = [[0, 'battery acid'], [2, 'lemon juice'], [3, 'vinegar'], [5, 'coffee'], [7, 'pure water'], [8, 'sea water'], [9, 'baking soda'], [11, 'ammonia'], [13, 'bleach'], [14, 'drain cleaner']];
  cols.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x + 10 + i * bw, by, bw - 1, bh); label(ctx, String(i), x + 10 + i * bw + bw / 2, by + bh / 2, { size: 13, color: i > 5 && i < 9 ? '#12161c' : '#ffffff' }); });
  items.forEach(([v, n], i) => { const px = x + 10 + v * bw + bw / 2, up = i % 2 === 0, ly = up ? by - 16 - (i % 4 === 0 ? 0 : 16) : by + bh + 14 + (i % 4 === 1 ? 0 : 16); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, up ? by : by + bh); ctx.lineTo(px, ly + (up ? 6 : -6)); ctx.stroke(); label(ctx, n, px, ly, { size: 11, color: '#dbe3ea', weight: '500' }); });
  label(ctx, 'ACID', x + 12, y + h - 18, { size: 14, color: '#ff6b5f', align: 'left', weight: '800' });
  label(ctx, 'NEUTRAL', x + 10 + 7.5 * bw, y + h - 18, { size: 14, color: '#6ee7b0', weight: '800' });
  label(ctx, 'ALKALI', x + w - 12, y + h - 18, { size: 14, color: '#8f8cff', align: 'right', weight: '800' });
  const m = 7 + Math.sin(t * 0.4) * 6.5, mx = x + 10 + m * bw + bw / 2;
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(mx, by - 2); ctx.lineTo(mx - 6, by - 10); ctx.lineTo(mx + 6, by - 10); ctx.fill();
  label(ctx, 'each step is 10× more acidic or alkaline', x + w / 2, y + 10, { size: 12, color: MUTED, weight: '500' });
}
function pythagoras(ctx, x, y, w, h) {
  const s = Math.min(w / 10.5, (h - 40) / 11.4), ox = x + w / 2 - 2 * s, oy = y + 24 + (h - 40) / 2 + 1.5 * s;
  const A = [ox, oy], B = [ox + 4 * s, oy], C = [ox, oy - 3 * s];
  const sq = (p, q, col, n) => { const dx = q[0] - p[0], dy = q[1] - p[1]; const pts = [p, q, [q[0] + dy, q[1] - dx], [p[0] + dy, p[1] - dx]]; ctx.fillStyle = col + '40'; ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); pts.forEach((v, i) => (i ? ctx.lineTo(...v) : ctx.moveTo(...v))); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.strokeStyle = col + '55'; ctx.lineWidth = 0.8; const L = Math.round(Math.hypot(dx, dy) / s); for (let i = 1; i < L; i++) { ctx.beginPath(); ctx.moveTo(p[0] + dx * i / L, p[1] + dy * i / L); ctx.lineTo(p[0] + dx * i / L + dy, p[1] + dy * i / L - dx); ctx.stroke(); ctx.beginPath(); ctx.moveTo(p[0] + dy * i / L, p[1] - dx * i / L); ctx.lineTo(q[0] + dy * i / L, q[1] - dx * i / L); ctx.stroke(); } const c = [(p[0] + q[0] + dy) / 2, (p[1] + q[1] - dx) / 2]; label(ctx, n, c[0], c[1], { size: 15, color: col }); };
  sq(B, A, '#4aa3ff', 'a² = 16');
  sq(A, C, '#3ddc97', 'b² = 9');
  sq(C, B, '#ffd23f', 'c² = 25');
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.lineTo(...C); ctx.closePath(); ctx.stroke();
  ctx.lineWidth = 1.2; ctx.strokeRect(ox, oy - 12, 12, 12);
  label(ctx, 'a = 4', ox + 2 * s, oy + 14, { size: 13 }); label(ctx, 'b = 3', ox + 8, oy - 1.5 * s, { size: 13, align: 'left' }); label(ctx, 'c = 5', ox + 2 * s + 4, oy - 1.5 * s + 18, { size: 13 });
  label(ctx, 'a² + b² = c²   →   16 + 9 = 25', x + w / 2, y + 12, { size: 15 });
  label(ctx, 'the two smaller squares fill the biggest one exactly', x + w / 2, y + h - 8, { size: 11, color: MUTED, weight: '500' });
}
function unitCircle(ctx, x, y, w, h, t) {
  const cx = x + w * 0.3, cy = y + h * 0.52, R = Math.min(w * 0.24, h * 0.4), a = t * 0.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - R - 14, cy); ctx.lineTo(cx + R + 14, cy); ctx.moveTo(cx, cy - R - 14); ctx.lineTo(cx, cy + R + 14); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
  const px = cx + Math.cos(a) * R, py = cy - Math.sin(a) * R;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();
  ctx.strokeStyle = '#4aa3ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, cy); ctx.stroke();
  ctx.strokeStyle = '#ff5a5f'; ctx.beginPath(); ctx.moveTo(px, cy); ctx.lineTo(px, py); ctx.stroke();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R * 0.2, 0, -(a % (Math.PI * 2)), true); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, 5, 0, 7); ctx.fill();
  label(ctx, 'θ', cx + R * 0.28, cy - 10, { size: 13, color: '#ffd23f' });
  label(ctx, `cos θ = ${Math.cos(a).toFixed(2)}`, cx, cy + R + 30, { size: 13, color: '#7cc0ff' });
  label(ctx, `sin θ = ${Math.sin(a).toFixed(2)}`, cx, cy + R + 48, { size: 13, color: '#ff8a8d' });
  label(ctx, 'radius 1', cx - R * 0.6, cy - R * 0.85, { size: 11, color: MUTED, weight: '500' });
  // the sine wave traced out to the right
  const gx = x + w * 0.58, gw = w * 0.38, per = Math.PI * 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gx, cy); ctx.lineTo(gx + gw, cy); ctx.stroke();
  ctx.strokeStyle = '#ff5a5f'; ctx.lineWidth = 2; ctx.beginPath();
  const am = a % per;
  for (let u = 0; u <= am; u += 0.03) { const X = gx + (u / per) * gw, Y = cy - Math.sin(u) * R; u ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
  ctx.stroke();
  const tx = gx + (am / per) * gw, ty = cy - Math.sin(am) * R;
  ctx.strokeStyle = 'rgba(255,90,95,0.4)'; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
  label(ctx, 'y = sin θ', gx + gw, cy - R - 6, { size: 12, color: '#ff8a8d', align: 'right' });
  label(ctx, '0', gx, cy + 12, { size: 10, color: MUTED }); label(ctx, '2π', gx + gw, cy + 12, { size: 10, color: MUTED });
}

// ---------- history ----------
// [id, name, from, to (negative = BC), words, lane, colour]
export const ERAS = [
  ['egypt', 'Ancient Egypt', -3100, -30, /\b(ancient\s+egypt|egyptians?|pharaohs?|pyramids?\s+of\s+giza|the\s+pyramids)\b|古埃及/i, 0, '#e0c58a'],
  ['greece', 'Ancient Greece', -800, -146, /\b(ancient\s+gree(ce|ks?)|athens|sparta|greek\s+(empire|city[-\s]states))\b|古希腊/i, 1, '#7cc0ff'],
  ['rome', 'Roman Empire', -27, 476, /\b(roman\s+empire|ancient\s+rome|the\s+romans|julius\s+caesar|roman\s+republic)\b|罗马帝国/i, 2, '#ff8a7a'],
  ['han', 'Han dynasty', -206, 220, /\b(han\s+dynasty)\b|汉朝/i, 3, '#ffd23f'],
  ['tang', 'Tang dynasty', 618, 907, /\b(tang\s+dynasty)\b|唐朝/i, 3, '#ffb84a'],
  ['middle', 'Middle Ages', 500, 1500, /\b(middle\s+ages|medieval|feudal(ism)?|vikings?|crusades?)\b|中世纪/i, 0, '#a5b4c8'],
  ['islamic', 'Islamic Golden Age', 750, 1258, /\b(islamic\s+golden\s+age|abbasids?|house\s+of\s+wisdom|abbasid\s+caliphate)\b|伊斯兰黄金时代/i, 1, '#2fc4a8'],
  ['mongol', 'Mongol Empire', 1206, 1368, /\b(mongol\s+empire|mongols|genghis\s+khan|kublai\s+khan)\b|蒙古帝国|成吉思汗/i, 2, '#d98c5f'],
  ['ming', 'Ming dynasty', 1368, 1644, /\b(ming\s+dynasty)\b|明朝/i, 3, '#ff9f43'],
  ['renaissance', 'Renaissance', 1400, 1600, /\b(renaissance|da\s+vinci|michelangelo)\b|文艺复兴/i, 1, '#c08bff'],
  ['explore', 'Age of Exploration', 1450, 1650, /\b(age\s+of\s+(exploration|discovery)|columbus|magellan|explorers)\b|大航海时代/i, 2, '#3ddc97'],
  ['industrial', 'Industrial Revolution', 1760, 1840, /\b(industrial\s+revolution|steam\s+engines?|factories\s+and)\b|工业革命/i, 0, '#cfd8df'],
  ['amrev', 'American Revolution', 1765, 1783, /\b(american\s+revolution|revolutionary\s+war|declaration\s+of\s+independence|1776)\b|美国独立战争/i, 1, '#4aa3ff'],
  ['frrev', 'French Revolution', 1789, 1799, /\b(french\s+revolution|bastille|robespierre)\b|法国大革命/i, 2, '#5f8fff'],
  ['civil', 'American Civil War', 1861, 1865, /\b(american\s+civil\s+war|the\s+civil\s+war|abraham\s+lincoln|emancipation\s+proclamation)\b|南北战争/i, 1, '#6f8cff'],
  ['decolon', 'Decolonisation', 1945, 1975, /\b(decoloni[sz]ation|indian\s+independence|independence\s+movements?|end\s+of\s+empire|gandhi)\b|印度独立|去殖民化/i, 1, '#e8a0d0'],
  ['ww1', 'World War I', 1914, 1918, /\b(world\s+war\s+(i|1|one)\b|ww\s?(1|i)\b|first\s+world\s+war|great\s+war)|第一次世界大战|一战/i, 1, '#ff5a5f'],
  ['ww2', 'World War II', 1939, 1945, /\b(world\s+war\s+(ii|2|two)\b|ww\s?(2|ii)\b|second\s+world\s+war)|第二次世界大战|二战/i, 2, '#e0444a'],
  ['cold', 'Cold War', 1947, 1991, /\b(cold\s+war|iron\s+curtain|berlin\s+wall)\b|冷战/i, 0, '#8fa0b3'],
  ['space', 'Space Age', 1957, 2026, /\b(space\s+(age|race)|moon\s+landing|sputnik|apollo\s+11)\b|太空时代|登月/i, 3, '#9fd6ff'],
];
const HIST_WORDS = new RegExp(ERAS.map((e) => e[4].source).join('|'), 'i');
const HIST_ANCHOR = /\b(history|timeline\s+of\s+(world\s+)?history|historical\s+timeline)\b|历史/i;
// years written in the notes: "1492", "in 1066", "500 BC", "AD 79"
export function yearsIn(text) {
  const out = [];
  for (const m of String(text).matchAll(/\b(?:(AD|CE)\s*)?(\d{1,4})\s*(BC|BCE|AD|CE)?\b/gi)) {
    const n = +m[2], era = (m[3] || m[1] || '').toUpperCase();
    if (era === 'BC' || era === 'BCE') out.push(-n);
    else if (era || (n >= 1000 && n <= 2030 && !/[=+\-×÷*/^]/.test(String(text)))) out.push(n);
  }
  return out;
}
function histX(yr, x, w) {
  // the far past is squeezed so the busy recent centuries have room
  const knots = [[-3200, 0], [0, 0.25], [1400, 0.5], [1900, 0.75], [2030, 1]];
  for (let i = 1; i < knots.length; i++) if (yr <= knots[i][0]) { const [a, u] = knots[i - 1], [b, v] = knots[i]; return x + (u + ((yr - a) / (b - a)) * (v - u)) * w; }
  return x + w;
}
const fmtYear = (y) => (y < 0 ? `${-y} BC` : y < 1000 ? `AD ${y}` : String(y));
function history(ctx, x, y, w, h, t, o) {
  const marks = (o && o.marks) || { eras: [], years: [] };
  const lit = new Set(marks.eras), any = lit.size > 0 || marks.years.length > 0;
  const x0 = x + 14, aw = w - 28, laneH = Math.min(52, (h - 94) / 4.3), block = laneH * 4 + 14 + 40, ay = y + 34 + Math.max(0, (h - 34 - block) / 2) + laneH * 4 + 14;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, ay); ctx.lineTo(x0 + aw, ay); ctx.stroke();
  let lastR = -1e9; // a tick label that would touch the one before it is left out
  ctx.font = FONT(10, '500');
  for (const yr of aw > 520 ? [-3000, -2000, -1000, 1, 500, 1000, 1400, 1600, 1800, 1900, 1950, 2000] : [-3000, -1000, 1, 1000, 1500, 1800, 1900, 2000]) {
    const px = histX(yr, x0, aw), txt = yr === 1 ? 'AD 1' : fmtYear(yr), tw = ctx.measureText(txt).width;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, ay - 4); ctx.lineTo(px, ay + 4); ctx.stroke();
    if (px - tw / 2 < lastR + 6 && yr !== 2000) continue;
    label(ctx, txt, px, ay + 14, { size: 10, color: MUTED, weight: '500' });
    lastR = px + tw / 2; ctx.font = FONT(10, '500');
  }
  label(ctx, 'squeezed: ancient times', histX(-1600, x0, aw), ay + 30, { size: 10, color: 'rgba(159,176,189,0.7)', weight: '500' });
  const tags = [];
  ERAS.forEach(([id, name, a, b, , lane, c]) => {
    const px0 = histX(a, x0, aw), px1 = Math.max(px0 + 4, histX(b, x0, aw)), ly = ay - 14 - (lane + 1) * laneH;
    const on = lit.has(id), pulse = on ? 0.75 + 0.25 * Math.sin(t * 3) : 1;
    ctx.globalAlpha = !any || on ? 1 : 0.5;
    ctx.fillStyle = c + (on ? 'cc' : '55'); ctx.strokeStyle = c; ctx.lineWidth = on ? 2 : 1;
    ctx.beginPath(); ctx.roundRect(px0, ly, px1 - px0, laneH - 6, 5); ctx.fill(); ctx.stroke();
    if (on) { ctx.save(); ctx.globalAlpha = 0.35 * pulse; ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(px0 - 3, ly - 3, px1 - px0 + 6, laneH, 7); ctx.stroke(); ctx.restore(); }
    ctx.font = FONT(on ? 12 : 10, on ? '800' : '600');
    const tw = ctx.measureText(name).width;
    if (tw < px1 - px0 - 6) label(ctx, name, (px0 + px1) / 2, ly + (laneH - 6) / 2, { size: on ? 12 : 10, color: on ? '#0d1117' : c, weight: on ? '800' : '700' });
    else if (on) tags.push([name, c, px0, px1, ly + (laneH - 6) / 2, tw]);
    ctx.globalAlpha = 1;
  });
  // names that do not fit their box go beside it, on a dark tag over the neighbours (flipped left near the edge)
  for (const [name, c, px0, px1, my, tw] of tags) {
    const lx = px1 + 6 + tw + 8 > x + w ? px0 - 6 - tw : px1 + 6;
    ctx.fillStyle = 'rgba(12,17,22,0.92)'; ctx.strokeStyle = c; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(lx - 4, my - 9, tw + 8, 18, 4); ctx.fill(); ctx.stroke();
    label(ctx, name, lx, my, { size: 12, color: '#ffffff', align: 'left', weight: '800' });
  }
  // years from the notes: pins on the line
  marks.years.forEach((yr, i) => {
    const px = histX(yr, x0, aw), py = ay;
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(px, py - 2); ctx.lineTo(px - 6, py - 14); ctx.lineTo(px + 6, py - 14); ctx.closePath(); ctx.fill();
    label(ctx, fmtYear(yr), px + (i % 2 ? 4 : -4), py - 22, { size: 12, color: '#ffd23f', align: i % 2 ? 'left' : 'right' });
  });
  const first = ERAS.find((e) => e[0] === marks.eras[marks.eras.length - 1]); // the newest mention
  label(ctx, first ? `${first[1]}: ${fmtYear(first[2])} – ${first[3] >= 2026 ? 'today' : fmtYear(first[3])}` : 'eras and years you write light up here', x + w / 2, y + 10, { size: 13, color: first ? first[6] : MUTED, weight: first ? '700' : '500' });
}
// the history panel collects every era and year mentioned in the notes
export function historyMarks(lines) {
  const eras = new Set(), years = [];
  for (const l of lines) {
    let hit = false;
    for (const e of ERAS) if (e[4].test(l)) { eras.add(e[0]); hit = true; }
    // a year in a sentence ("Treaty of Versailles 1919") counts too; a year in a sum does not
    if (hit || HIST_ANCHOR.test(l) || /[a-z]{3,}.*[a-z]{3,}/i.test(l)) for (const y of yearsIn(l)) if (!years.includes(y)) years.push(y);
  }
  return { eras: [...eras], years: years.slice(-8) };
}

// ---------- the list ----------
// [id, title, words that call it up, drawer]
export const DIAGRAMS = [
  ['history', 'Timeline of history', { test: (l) => HIST_WORDS.test(l) || /\b(timeline\s+of\s+(world\s+)?history|world\s+history|historical\s+timeline|history\s+timeline)\b|世界历史/i.test(l) }, history],
  ['wave', 'Transverse wave', /\b(transverse\s+waves?|wavelength|amplitude|sound\s+waves?|light\s+waves?|waves?\s+(diagram|parts)|parts\s+of\s+a\s+wave|^\s*waves?\s*$)|波长|振幅/i, wave],
  ['pendulum', 'Simple pendulum', /\b(pendulums?|simple\s+harmonic|swinging)\b|单摆/i, pendulum],
  ['forces', 'Forces on a block', /\b(free[-\s]?body|forces?\s+diagram|balanced\s+forces|unbalanced\s+forces|friction|newton'?s\s+(second|2nd|first|1st)\s+law|normal\s+force|resultant\s+force|^\s*forces?\s*$)|受力分析|摩擦力/i, forces],
  ['lens', 'Refraction through a lens', /\b(refraction|convex\s+lens|converging\s+lens|lens(es)?|focal\s+(length|point))\b|折射|凸透镜/i, lens],
  ['states', 'States of matter', /\b(states\s+of\s+matter|solids?,?\s+liquids?,?\s+(and\s+)?gas(es)?|particle\s+model|kinetic\s+theory)\b|物质的状态|三态/i, states],
  ['solar', 'The solar system', /\b(solar\s+system|the\s+planets|planets\s+of|orbits?\s+of\s+the\s+planets|^\s*planets\s*$)\b|太阳系/i, solarSystem],
  ['moon', 'Phases of the Moon', /\b(phases?\s+of\s+the\s+moon|moon\s+phases?|lunar\s+phases?|crescent|gibbous)\b|月相/i, moonPhases],
  ['star', 'Life cycle of a star', /\b(life\s*cycle\s+of\s+(a\s+)?stars?|stellar\s+evolution|red\s+giant|white\s+dwarf|supernova|neutron\s+star|black\s+holes?)\b|恒星演化/i, starLife],
  ['universe', 'Timeline of the universe', /\b(big\s+bang|history\s+of\s+the\s+universe|timeline\s+of\s+the\s+universe|universe'?s?\s+timeline|age\s+of\s+the\s+universe|origin\s+of\s+the\s+universe|cosmic\s+(history|calendar))\b|宇宙大爆炸|宇宙的历史/i, universeTimeline],
  ['scale', 'Micro to macro', /\b(micro\s*(to|→|->)\s*macro|scale\s+of\s+the\s+universe|powers\s+of\s+(ten|10)|from\s+atoms?\s+to\s+(galaxies|the\s+universe)|sizes?\s+of\s+things|orders?\s+of\s+magnitude)\b|从微观到宏观|宇宙的尺度/i, microMacro],
  ['em', 'The electromagnetic spectrum', /\b(electromagnetic\s+(spectrum|waves?|radiation)|em\s+spectrum|x-?rays?|gamma\s+rays?|ultraviolet|infra-?red|microwaves?|radio\s+waves?)\b|电磁波谱/i, emSpectrum],
  ['magnet', 'Magnetic field of a bar magnet', /\b(magnetic\s+fields?|bar\s+magnets?|magnetism|magnets?)\b|磁场|磁铁/i, magnet],
  ['projectile', 'Projectile motion', /\b(projectiles?(\s+motion)?|trajector(y|ies)|thrown\s+ball)\b|抛体运动|平抛/i, projectile],
  ['layers', 'Layers of the Earth', /\b(layers\s+of\s+the\s+earth|earth'?s\s+(layers|structure|interior)|inner\s+core|outer\s+core|the\s+mantle|the\s+crust)\b|地球的结构|地壳|地幔/i, earthLayers],
  ['seasons', 'Why we have seasons', /\b(seasons|axial\s+tilt|earth'?s\s+tilt|solstices?|equinox(es)?)\b|四季|季节/i, seasons],
  ['rocks', 'The rock cycle', /\b(rock\s+cycle|igneous|sedimentary|metamorphic)\b|岩石循环/i, rockCycle],
  ['mitosis', 'Mitosis: cell division', /\b(mitosis|cell\s+division|cell\s+cycle|prophase|metaphase|anaphase|telophase)\b|有丝分裂/i, mitosis],
  ['neuron', 'A neuron (nerve cell)', /\b(neurons?|nerve\s+cells?|nervous\s+system|axons?|synapses?|dendrites?)\b|神经元|神经细胞/i, neuron],
  ['ph', 'The pH scale', /\b(ph\s+scale|acids?\s+and\s+(bases|alkalis)|^\s*ph\s*$|ph\s+of|acidic\s+or\s+alkaline)\b|酸碱度/i, phScale],
  ['pythag', 'Pythagoras\' theorem', /\b(pythagoras|pythagorean)\b|勾股定理/i, pythagoras],
  ['unit', 'The unit circle', /\b(unit\s+circle|trig(onometry)?\s+circle|sin\s+and\s+cos|sine\s+and\s+cosine)\b|单位圆/i, unitCircle],
  ['dna', 'DNA double helix', /\b(dna|double\s+helix|base\s+pairs?|nucleotides?)\b|脱氧核糖核酸/i, dna],
  ['heart', 'The human heart', /\b(human\s+heart|the\s+heart|heart\s+(diagram|chambers)|circulatory\s+system|blood\s+flow|double\s+circulation|atrium|ventricles?|^\s*heart\s*$)|心脏|血液循环/i, heart],
  ['photo', 'Photosynthesis', /\b(photosynthesis|chlorophyll)\b|光合作用/i, photosynthesis],
  ['water', 'The water cycle', /\b(water\s+cycle|hydrologic(al)?\s+cycle|evaporation|condensation|precipitation)\b|水循环/i, waterCycle],
  ['food', 'A food chain', /\b(food\s+(chain|web)|producers?\s+and\s+consumers?|trophic\s+levels?)\b|食物链/i, foodChain],
];
// (history words still get their picture cards: only the science words are kept from the cards)
export const SCIENCE_WORDS = DIAGRAMS.filter((d) => d[0] !== 'history').map((d) => d[2]);

export function findDiagram(line) {
  const s = String(line);
  if (/pythagor|勾股/i.test(s)) return 'pythag'; // "Pythagoras: a² + b² = c²" is the theorem, not a graph
  if (/[=<>]/.test(s) && !/→|->/.test(s)) return null; // equations belong to the graph / balance
  const d = DIAGRAMS.find((x) => x[2].test(s));
  return d ? d[0] : null;
}
export function newDiagramPanel(uid, topic, marks) {
  return { type: 'sci', id: uid(), topic, marks, x: 0, y: 0, w: 640, h: 400, _born: performance.now() };
}
export function drawDiagram(ctx, o, x, y, w, h, now) {
  const d = DIAGRAMS.find((k) => k[0] === o.topic);
  if (!d) return;
  const t = now / 1000;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.clip();
  ctx.globalAlpha = Math.min(1, (now - (o._born || 0)) / 400);
  ctx.fillStyle = 'rgba(12,17,22,0.92)'; ctx.fillRect(x, y, w, h);
  label(ctx, d[1], x + 16, y + 26, { size: 18, weight: '800', align: 'left', color: '#ffffff' });
  ctx.save();
  ctx.lineJoin = 'round';
  d[3](ctx, x + 14, y + 46, w - 28, h - 58, t, o);
  ctx.restore();
  ctx.restore();
}
