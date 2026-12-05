// Cells: a drawn cell (a big outline with a nucleus and bits inside) or the word "cell" / "plant cell"
// becomes a labelled textbook diagram on the playground: membrane, nucleus, mitochondria, ER, Golgi…
// A box-shaped outline is read as a plant cell (wall, big vacuole, chloroplasts).

import { bbox, dist, pathLength } from './util.js';
import { snapShape } from './shapes.js';

// ---------- reading a drawing ----------
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };
function loopy(pts) {
  const b = bbox(pts), size = Math.max(b.w, b.h) || 1;
  if (pts.length < 6) return false;
  const L = pathLength(pts), gap = dist(pts[0], pts[pts.length - 1]);
  return (gap < 0.45 * size && L > 1.8 * size) || area(pts) > 0.35 * b.w * b.h;
}
// strokes: [{pts}], s: notes zoom. Returns { kind: 'animal' | 'plant' } or null
export function recognizeCell(strokes, s = 1) {
  if (strokes.length < 4) return null;
  const B = strokes.map((x) => bbox(x.pts));
  let oi = 0;
  B.forEach((b, i) => { if (b.w * b.h > B[oi].w * B[oi].h) oi = i; });
  const O = strokes[oi], ob = B[oi], A = ob.w * ob.h;
  if (Math.min(ob.w, ob.h) * s < 90 || !loopy(O.pts)) return null;
  const others = strokes.filter((_, i) => i !== oi), obs = B.filter((_, i) => i !== oi);
  if (obs.some((b) => b.w * b.h > A * 0.35)) return null;
  const mx = ob.w * 0.06, my = ob.h * 0.06;
  const inner = others.filter((_, i) => { const b = obs[i]; return b.cx > ob.minX + mx && b.cx < ob.maxX - mx && b.cy > ob.minY + my && b.cy < ob.maxY - my; });
  if (inner.length < 3 || inner.length < others.length * 0.7) return null;
  const g = Math.sqrt(A);
  const nucleus = inner.some((x) => { const b = bbox(x.pts), k = Math.sqrt(b.w * b.h) / g; return k > 0.12 && k < 0.65 && loopy(x.pts); });
  if (!nucleus && inner.length < 6) return null;
  let r = null;
  try { r = snapShape(O.pts, { open: true }); } catch { r = null; }
  const plant = !!r && ['square', 'rectangle', 'quadrilateral'].includes(r.kind);
  return { kind: plant ? 'plant' : 'animal', oi };
}

// typed words: "cell", "animal cell", "plant cell", "细胞"
export function findCell(line) {
  const t = String(line).toLowerCase();
  if (/\b(prison|phone|battery|solar|fuel|spreadsheet|excel|cell\s*phone)\b/.test(t)) return null;
  if (/plant\s+cells?\b|植物细胞/.test(t)) return { kind: 'plant' };
  if (/\b(animal|human|eukaryotic)\s+cells?\b|动物细胞/.test(t)) return { kind: 'animal' };
  if (/^\s*(an?\s+|the\s+)?cells?\s*[.!:]?\s*$|^\s*(parts of a|label the|structure of a)\s+cell\b|^\s*细胞\s*$/.test(t)) return { kind: 'animal' };
  return null;
}

export function newCellPanel(uid, kind) {
  return { type: 'cell', id: uid(), kind, x: 0, y: 0, w: 600, h: 420, seed: Math.floor(Math.random() * 1e6), _born: performance.now() };
}

// ---------- drawing ----------
const FONT = (px, wt = '600') => `${wt} ${px}px Inter, "Segoe UI", system-ui, sans-serif`;
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const PARTS = {
  animal: [
    ['membrane', 'Cell membrane', 'controls what goes in and out'],
    ['nucleus', 'Nucleus', 'holds the DNA'],
    ['nucleolus', 'Nucleolus', 'makes ribosomes'],
    ['mito', 'Mitochondrion', 'releases energy (respiration)'],
    ['rer', 'Rough ER', 'folds proteins'],
    ['golgi', 'Golgi body', 'packs and ships proteins'],
    ['ribo', 'Ribosomes', 'build proteins'],
    ['lyso', 'Lysosome', 'breaks down waste'],
    ['cyto', 'Cytoplasm', 'where reactions happen'],
  ],
  plant: [
    ['wall', 'Cell wall', 'cellulose: support and shape'],
    ['membrane', 'Cell membrane', 'controls what goes in and out'],
    ['vacuole', 'Vacuole', 'cell sap: keeps the cell firm'],
    ['chloro', 'Chloroplast', 'photosynthesis'],
    ['nucleus', 'Nucleus', 'holds the DNA'],
    ['mito', 'Mitochondrion', 'releases energy (respiration)'],
    ['golgi', 'Golgi body', 'packs and ships proteins'],
    ['ribo', 'Ribosomes', 'build proteins'],
    ['cyto', 'Cytoplasm', 'where reactions happen'],
  ],
};

function blobPath(ctx, cx, cy, rx, ry, t, ph, k = 1) {
  ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const r = 1 + k * (0.05 * Math.sin(3 * a + ph + t * 0.35) + 0.035 * Math.sin(5 * a - ph * 1.7 - t * 0.27) + 0.02 * Math.sin(7 * a + ph * 0.5));
    const x = cx + Math.cos(a) * rx * r, y = cy + Math.sin(a) * ry * r;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
function capsule(ctx, x, y, len, wid, ang) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath(); ctx.roundRect(-len / 2, -wid / 2, len, wid, wid / 2);
  ctx.restore();
}
function mito(ctx, x, y, len, wid, ang) {
  const g = ctx.createLinearGradient(x, y - wid, x, y + wid);
  g.addColorStop(0, '#f39a6b'); g.addColorStop(1, '#c9573a');
  capsule(ctx, x, y, len, wid, ang); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#8f2f1f'; ctx.lineWidth = Math.max(1, wid * 0.09); ctx.stroke();
  // cristae: the folded inner membrane
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.strokeStyle = 'rgba(255,226,200,0.85)'; ctx.lineWidth = Math.max(0.8, wid * 0.07); ctx.lineJoin = 'round';
  ctx.beginPath();
  const n = Math.max(4, Math.round(len / (wid * 0.45)));
  for (let i = 0; i <= n; i++) { const px = -len / 2 + wid * 0.45 + (i / n) * (len - wid * 0.9), py = (i % 2 ? 1 : -1) * wid * 0.28; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.stroke(); ctx.restore();
}
function chloro(ctx, x, y, len, wid, ang) {
  const g = ctx.createRadialGradient(x - len * 0.15, y - wid * 0.2, wid * 0.1, x, y, len * 0.6);
  g.addColorStop(0, '#9be07a'); g.addColorStop(1, '#3f8f3a');
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath(); ctx.ellipse(0, 0, len / 2, wid / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#2a6127'; ctx.lineWidth = Math.max(1, wid * 0.08); ctx.stroke();
  // grana: stacks of thylakoid discs joined by lamellae
  ctx.strokeStyle = 'rgba(30,80,30,0.55)'; ctx.lineWidth = Math.max(0.6, wid * 0.04);
  ctx.beginPath(); ctx.moveTo(-len * 0.36, 0); ctx.lineTo(len * 0.36, 0); ctx.stroke();
  ctx.fillStyle = '#2f7a2c';
  for (const gx of [-0.26, 0, 0.26]) for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.roundRect(gx * len - wid * 0.13, k * wid * 0.1 - wid * 0.04, wid * 0.26, wid * 0.075, wid * 0.03); ctx.fill(); }
  ctx.restore();
}
function golgi(ctx, x, y, s, ang) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  const cols = ['#f7d26b', '#f2c14e', '#eab43a', '#e0a62b', '#d69a22'];
  for (let i = 0; i < 5; i++) {
    const r = s * (0.55 + i * 0.13);
    ctx.beginPath(); ctx.arc(0, r, r, -Math.PI / 2 - 0.55 + i * 0.02, -Math.PI / 2 + 0.55 - i * 0.02);
    ctx.strokeStyle = cols[i]; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.fillStyle = '#f2c14e';
  for (const [vx, vy] of [[-s * 0.75, s * 0.1], [s * 0.78, s * 0.18], [s * 0.95, -s * 0.12]]) { ctx.beginPath(); ctx.arc(vx, vy, s * 0.07, 0, 7); ctx.fill(); }
  ctx.restore();
}

// the picture, centred at cx, cy inside rx × ry; returns anchor points for the labels
function drawAnimal(ctx, cx, cy, rx, ry, t, R) {
  const A = {};
  const ph = R() * 6;
  // cytoplasm and membrane (two lines: the bilayer)
  const g = ctx.createRadialGradient(cx - rx * 0.25, cy - ry * 0.3, rx * 0.1, cx, cy, Math.max(rx, ry) * 1.05);
  g.addColorStop(0, 'rgba(255,226,214,0.97)'); g.addColorStop(0.7, 'rgba(246,190,170,0.95)'); g.addColorStop(1, 'rgba(226,150,132,0.95)');
  blobPath(ctx, cx, cy, rx, ry, t, ph); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#b8574a'; ctx.lineWidth = Math.max(2, rx * 0.022); ctx.stroke();
  blobPath(ctx, cx, cy, rx * 0.975, ry * 0.975, t, ph); ctx.strokeStyle = 'rgba(184,87,74,0.45)'; ctx.lineWidth = Math.max(1, rx * 0.01); ctx.stroke();
  A.membrane = [cx + rx * 0.99, cy - ry * 0.12];
  A.cyto = [cx - rx * 0.55, cy + ry * 0.48];
  // nucleus
  const nx = cx - rx * 0.08, ny = cy - ry * 0.05, nr = Math.min(rx, ry) * 0.3;
  // rough ER wrapping round the nucleus, studded with ribosomes
  ctx.strokeStyle = '#7fa3d6'; ctx.lineWidth = Math.max(1.5, rx * 0.018); ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const rr = nr * (1.28 + k * 0.2);
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) { const a = 0.15 + (i / 40) * 1.9, w = rr * (1 + 0.05 * Math.sin(i * 1.3 + t * 0.6 + k)); const x = nx + Math.cos(a) * w, y = ny + Math.sin(a) * w; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.fillStyle = '#3d5a8a';
    for (let i = 2; i < 40; i += 3) { const a = 0.15 + (i / 40) * 1.9, w = rr * 1.06; ctx.beginPath(); ctx.arc(nx + Math.cos(a) * w, ny + Math.sin(a) * w, Math.max(1, rx * 0.008), 0, 7); ctx.fill(); }
  }
  A.rer = [nx + Math.cos(1.1) * nr * 1.68, ny + Math.sin(1.1) * nr * 1.68];
  const ng = ctx.createRadialGradient(nx - nr * 0.3, ny - nr * 0.35, nr * 0.1, nx, ny, nr);
  ng.addColorStop(0, '#c9b3f0'); ng.addColorStop(1, '#7c5cc4');
  ctx.beginPath(); ctx.ellipse(nx, ny, nr, nr * 0.9, 0, 0, Math.PI * 2); ctx.fillStyle = ng; ctx.fill();
  ctx.strokeStyle = '#4b3191'; ctx.lineWidth = Math.max(1.5, rx * 0.016); ctx.setLineDash([nr * 0.32, nr * 0.07]); ctx.stroke(); ctx.setLineDash([]);
  // chromatin
  ctx.strokeStyle = 'rgba(70,40,130,0.45)'; ctx.lineWidth = Math.max(0.8, rx * 0.006);
  for (let k = 0; k < 5; k++) { ctx.beginPath(); let x = nx + (R() - 0.5) * nr, y = ny + (R() - 0.5) * nr * 0.9; ctx.moveTo(x, y); for (let i = 0; i < 4; i++) { x += (R() - 0.5) * nr * 0.5; y += (R() - 0.5) * nr * 0.5; ctx.lineTo(Math.max(nx - nr * 0.8, Math.min(nx + nr * 0.8, x)), Math.max(ny - nr * 0.7, Math.min(ny + nr * 0.7, y))); } ctx.stroke(); }
  ctx.beginPath(); ctx.arc(nx + nr * 0.22, ny - nr * 0.1, nr * 0.3, 0, 7); ctx.fillStyle = '#4b3191'; ctx.fill();
  A.nucleus = [nx - nr * 0.55, ny + nr * 0.1]; A.nucleolus = [nx + nr * 0.3, ny - nr * 0.25];
  // Golgi
  const gx = cx + rx * 0.5, gy = cy - ry * 0.45;
  golgi(ctx, gx, gy, Math.min(rx, ry) * 0.22, 0.5);
  A.golgi = [gx + rx * 0.05, gy - ry * 0.03];
  // mitochondria drifting a little in the cytoplasm
  const ms = [[0.45, 0.35, 0.4], [-0.55, -0.35, -0.6], [0.15, 0.62, 0.1], [-0.6, 0.2, 1.2]];
  ms.forEach(([u, v, a], i) => {
    const x = cx + rx * u + Math.sin(t * 0.5 + i) * rx * 0.015, y = cy + ry * v + Math.cos(t * 0.4 + i * 2) * ry * 0.015;
    mito(ctx, x, y, Math.min(rx, ry) * 0.3, Math.min(rx, ry) * 0.13, a + Math.sin(t * 0.3 + i) * 0.08);
    if (i === 0) A.mito = [x + rx * 0.08, y];
  });
  // lysosomes
  ctx.fillStyle = '#7ccf8c'; ctx.strokeStyle = '#3f8f53'; ctx.lineWidth = 1;
  for (const [u, v] of [[0.6, 0.05], [-0.3, 0.55], [-0.72, -0.05]]) { ctx.beginPath(); ctx.arc(cx + rx * u, cy + ry * v, Math.min(rx, ry) * 0.045, 0, 7); ctx.fill(); ctx.stroke(); }
  A.lyso = [cx + rx * 0.6, cy + ry * 0.05];
  // free ribosomes
  ctx.fillStyle = '#3d5a8a';
  for (let i = 0; i < 70; i++) {
    const a = R() * Math.PI * 2, d = 0.35 + R() * 0.55, x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
    if (Math.hypot(x - nx, y - ny) < nr * 1.9) continue;
    ctx.beginPath(); ctx.arc(x, y, Math.max(0.9, rx * 0.007), 0, 7); ctx.fill();
    if (!A.ribo && a > 3.4 && a < 4.4) A.ribo = [x, y];
  }
  A.ribo = A.ribo || [cx - rx * 0.2, cy - ry * 0.7];
  return A;
}
function drawPlant(ctx, cx, cy, rx, ry, t, R) {
  const A = {};
  const x0 = cx - rx, y0 = cy - ry, w = rx * 2, h = ry * 2, cw = Math.min(rx, ry) * 0.07;
  // cell wall
  ctx.beginPath(); ctx.roundRect(x0, y0, w, h, cw * 2.2);
  ctx.fillStyle = '#9fbf62'; ctx.fill(); ctx.strokeStyle = '#5f7f2e'; ctx.lineWidth = 2; ctx.stroke();
  A.wall = [x0 + w, cy + h * 0.3];
  // membrane + cytoplasm
  const g = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
  g.addColorStop(0, 'rgba(236,247,214,0.98)'); g.addColorStop(1, 'rgba(205,229,175,0.98)');
  ctx.beginPath(); ctx.roundRect(x0 + cw, y0 + cw, w - cw * 2, h - cw * 2, cw * 1.4);
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#6f8f3d'; ctx.lineWidth = 1.5; ctx.stroke();
  A.membrane = [x0 + w - cw, cy - h * 0.32];
  A.cyto = [x0 + w * 0.12, cy + h * 0.38];
  // big central vacuole
  const vx = cx + rx * 0.05, vy = cy + ry * 0.02, vrx = rx * 0.55, vry = ry * 0.6;
  const vg = ctx.createRadialGradient(vx - vrx * 0.3, vy - vry * 0.3, 4, vx, vy, Math.max(vrx, vry));
  vg.addColorStop(0, 'rgba(210,235,255,0.95)'); vg.addColorStop(1, 'rgba(140,190,235,0.9)');
  blobPath(ctx, vx, vy, vrx, vry, t, 1.3, 0.5); ctx.fillStyle = vg; ctx.fill(); ctx.strokeStyle = '#5f8fc0'; ctx.lineWidth = 1.5; ctx.stroke();
  A.vacuole = [vx + vrx * 0.3, vy + vry * 0.2];
  // nucleus pressed against the side by the vacuole
  const nx = x0 + w * 0.2, ny = y0 + h * 0.25, nr = Math.min(rx, ry) * 0.2;
  const ng = ctx.createRadialGradient(nx - nr * 0.3, ny - nr * 0.3, 2, nx, ny, nr);
  ng.addColorStop(0, '#c9b3f0'); ng.addColorStop(1, '#7c5cc4');
  ctx.beginPath(); ctx.ellipse(nx, ny, nr, nr * 0.88, 0, 0, Math.PI * 2); ctx.fillStyle = ng; ctx.fill();
  ctx.strokeStyle = '#4b3191'; ctx.lineWidth = 1.6; ctx.setLineDash([nr * 0.32, nr * 0.07]); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(nx + nr * 0.2, ny, nr * 0.32, 0, 7); ctx.fillStyle = '#4b3191'; ctx.fill();
  A.nucleus = [nx - nr * 0.7, ny - nr * 0.5];
  // chloroplasts round the edge, slowly streaming (cyclosis)
  const per = 2 * (w + h) * 0.82, n = 9;
  for (let i = 0; i < n; i++) {
    const s = ((i / n + t * 0.012) % 1) * per;
    const iw = w - cw * 5.2, ih = h - cw * 5.2, ix = x0 + cw * 2.6, iy = y0 + cw * 2.6;
    let x, y, a;
    if (s < iw) { x = ix + s; y = iy; a = 0; } else if (s < iw + ih) { x = ix + iw; y = iy + s - iw; a = Math.PI / 2; } else if (s < 2 * iw + ih) { x = ix + iw - (s - iw - ih); y = iy + ih; a = 0; } else { x = ix; y = iy + ih - (s - 2 * iw - ih); a = Math.PI / 2; }
    if (Math.hypot(x - nx, y - ny) < nr * 1.5) continue;
    chloro(ctx, x, y, Math.min(rx, ry) * 0.24, Math.min(rx, ry) * 0.12, a);
    if (!A.chloro && x > cx && y < cy) A.chloro = [x, y];
  }
  A.chloro = A.chloro || [x0 + w * 0.8, y0 + cw * 3];
  // mitochondria and Golgi between vacuole and wall
  const mx = x0 + w * 0.82, my = y0 + h * 0.78;
  mito(ctx, mx, my, Math.min(rx, ry) * 0.2, Math.min(rx, ry) * 0.09, 0.3);
  A.mito = [mx + rx * 0.06, my];
  golgi(ctx, x0 + w * 0.17, y0 + h * 0.72, Math.min(rx, ry) * 0.1, -0.2);
  A.golgi = [x0 + w * 0.17, y0 + h * 0.72];
  ctx.fillStyle = '#3d5a8a';
  for (let i = 0; i < 40; i++) {
    const x = x0 + cw * 2 + R() * (w - cw * 4), y = y0 + cw * 2 + R() * (h - cw * 4);
    if (((x - vx) / vrx) ** 2 + ((y - vy) / vry) ** 2 < 1.15) continue;
    ctx.beginPath(); ctx.arc(x, y, Math.max(0.9, rx * 0.007), 0, 7); ctx.fill();
    if (!A.ribo && x < cx && y > cy) A.ribo = [x, y];
  }
  A.ribo = A.ribo || [x0 + w * 0.1, y0 + h * 0.5];
  return A;
}

export function drawCell(ctx, o, x, y, w, h, now) {
  const t = now / 1000;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.clip();
  ctx.globalAlpha = Math.min(1, (now - (o._born || 0)) / 400);
  ctx.fillStyle = 'rgba(12,17,22,0.92)'; ctx.fillRect(x, y, w, h);
  const plant = o.kind === 'plant';
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillStyle = plant ? '#9be07a' : '#f6b9a5'; ctx.font = FONT(19, '800');
  ctx.fillText(plant ? 'Plant cell' : 'Animal cell', x + 16, y + 29);
  const tw = ctx.measureText(plant ? 'Plant cell' : 'Animal cell').width;
  ctx.fillStyle = '#9fb0bd'; ctx.font = FONT(13, '500');
  ctx.fillText(plant ? 'has a wall, a big vacuole and chloroplasts' : 'no wall, no chloroplasts, small vacuoles', x + 26 + tw, y + 28);
  // labels go in columns either side when there is room, else under the picture
  const parts = PARTS[plant ? 'plant' : 'animal'];
  const wide = w > 560;
  const colW = wide ? Math.min(190, w * 0.28) : 0;
  const top = y + 44, bot = y + h - 12;
  const pw = w - colW * 2 - 24, ph = (wide ? bot - top : (bot - top) * 0.62);
  const cx = x + w / 2, cy = top + ph / 2;
  let rx = Math.min(pw / 2, ph / 2 * (plant ? 1.25 : 1.15)) * 0.9, ry = Math.min(ph / 2, rx / (plant ? 1.25 : 1.15)) * 0.92;
  if (rx < 30) { ctx.restore(); return; }
  const e = 1 - (1 - Math.min(1, (now - (o._born || 0)) / 700)) ** 3;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(0.9 + 0.1 * e, 0.9 + 0.1 * e); ctx.translate(-cx, -cy);
  const R = rng(o.seed || 7);
  const A = plant ? drawPlant(ctx, cx, cy, rx, ry, t, R) : drawAnimal(ctx, cx, cy, rx, ry, t, R);
  ctx.restore();
  const k = 0.9 + 0.1 * e, at = (p) => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k];
  // labels with leader lines
  const lab = parts.filter(([id]) => A[id]);
  const fs = Math.max(11, Math.min(14, h / 34));
  if (wide) {
    const left = [], right = [];
    for (const p of lab) (at(A[p[0]])[0] < cx ? left : right).push(p);
    const col = (list, side) => {
      list.sort((a, b) => at(A[a[0]])[1] - at(A[b[0]])[1]);
      const step = Math.min(56, (bot - top) / Math.max(1, list.length));
      const y0 = top + ((bot - top) - step * list.length) / 2 + step / 2;
      list.forEach(([id, name, role], i) => {
        const [ax, ay] = at(A[id]);
        const ly = y0 + i * step, lx = side < 0 ? x + 14 : x + w - 14;
        const ex = side < 0 ? x + colW + 4 : x + w - colW - 4;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(ex, ly - fs * 0.35); ctx.lineTo(ax, ay); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ax, ay, 2.4, 0, 7); ctx.fill();
        ctx.textAlign = side < 0 ? 'left' : 'right';
        ctx.fillStyle = '#ffffff'; ctx.font = FONT(fs, '700'); ctx.fillText(name, lx, ly - fs * 0.15);
        ctx.fillStyle = '#9fb0bd'; ctx.font = FONT(fs - 2, '500'); ctx.fillText(role, lx, ly + fs * 0.95);
      });
    };
    col(left, -1); col(right, 1);
  } else {
    // numbered dots on the picture, a key underneath
    ctx.font = FONT(fs - 1, '600');
    const ky = top + ph + 8, cols = w > 380 ? 2 : 1, cwid = (w - 28) / cols, rows = Math.ceil(lab.length / cols);
    const rh = Math.min(20, (bot - ky) / rows);
    lab.forEach(([id, name, role], i) => {
      const [ax, ay] = at(A[id]);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ax, ay, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#12161c'; ctx.textAlign = 'center'; ctx.font = FONT(10, '800'); ctx.fillText(String(i + 1), ax, ay + 3.5);
      const kx = x + 14 + (i % cols) * cwid, kyy = ky + Math.floor(i / cols) * rh + rh * 0.75;
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'; ctx.font = FONT(fs - 1, '700');
      const s = `${i + 1}  ${name}`; ctx.fillText(s, kx, kyy);
      const sw = ctx.measureText(s).width;
      ctx.fillStyle = '#9fb0bd'; ctx.font = FONT(fs - 3, '500');
      let r = role; while (r.length > 4 && ctx.measureText(' · ' + r).width > cwid - sw - 10) r = r.slice(0, -2);
      if (r !== role) r = r.trimEnd() + '…';
      ctx.fillText(' · ' + r, kx + sw, kyy);
    });
  }
  ctx.restore();
}
