// Dev: feed made-up pictures through the picture reader (paste/drop path) and report what the notes became.
import { reset, summary, write, reseed } from './sloppy.js';

const L = (x, pts) => { x.beginPath(); x.moveTo(...pts[0]); pts.slice(1).forEach((p) => x.lineTo(...p)); x.stroke(); };
const ink = (x, strokes) => strokes.forEach((s) => L(x, s));
export const PICS = {
  shapes: (x) => { x.beginPath(); x.arc(150, 200, 100, 0, 6.283); x.stroke(); x.strokeRect(330, 100, 200, 200); L(x, [[620, 300], [720, 100], [820, 300], [620, 300]]); },
  sun: (x) => { x.beginPath(); x.arc(450, 200, 70, 0, 6.283); x.stroke(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; L(x, [[450 + 95 * Math.cos(a), 200 + 95 * Math.sin(a)], [450 + 150 * Math.cos(a), 200 + 150 * Math.sin(a)]]); } },
  house: (x) => { x.strokeRect(330, 170, 220, 200); L(x, [[310, 170], [440, 40], [570, 170]]); x.strokeRect(410, 270, 60, 100); },
  'printed sum + circle': (x) => { x.font = '28px Arial'; x.fillText('y = 2x + 1', 40, 60); x.beginPath(); x.arc(500, 250, 90, 0, 6.283); x.stroke(); },
  'handwritten cat': (x) => { reseed(3); x.lineWidth = 4; ink(x, write('cat', 250, 120, 2)); },
  'handwritten the sun': (x) => { reseed(4); x.lineWidth = 4; ink(x, write('the sun', 150, 120, 1.8)); },
  'worksheet: sum, sun, house, triangle, the sun': (x) => {
    x.font = '30px Arial'; x.fillText('y = 2x + 1', 40, 50);
    x.beginPath(); x.arc(180, 260, 55, 0, 6.283); x.stroke();
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; L(x, [[180 + 75 * Math.cos(a), 260 + 75 * Math.sin(a)], [180 + 115 * Math.cos(a), 260 + 115 * Math.sin(a)]]); }
    x.strokeRect(420, 230, 170, 150); L(x, [[405, 230], [505, 130], [605, 230]]); x.strokeRect(485, 310, 45, 70);
    L(x, [[700, 380], [790, 200], [880, 380], [700, 380]]);
    reseed(4); x.lineWidth = 4; ink(x, write('the sun', 700, 40, 1.1));
  },
  'colours: red circle, blue square, green triangle': (x) => {
    x.strokeStyle = '#e53935'; x.beginPath(); x.arc(150, 200, 100, 0, 6.283); x.stroke();
    x.strokeStyle = '#1e63d6'; x.strokeRect(330, 100, 200, 200);
    x.strokeStyle = '#2e9e4f'; L(x, [[620, 300], [720, 100], [820, 300], [620, 300]]);
  },
  'board photo: frame, uneven light, tilt, marker sun + house': (x) => {
    // a whiteboard snapped at an angle: dark frame, light falling off to one side, grain
    x.fillStyle = '#3a3a3a'; x.fillRect(0, 0, 900, 400);
    const g = x.createLinearGradient(0, 0, 900, 400); g.addColorStop(0, '#f4f4f0'); g.addColorStop(1, '#a9aaa4');
    x.fillStyle = g; x.beginPath(); x.moveTo(25, 18); x.lineTo(880, 32); x.lineTo(870, 385); x.lineTo(35, 372); x.closePath(); x.fill();
    x.save(); x.translate(450, 200); x.rotate(0.05); x.translate(-450, -200);
    x.strokeStyle = '#1a2a6c'; x.lineWidth = 6;
    x.beginPath(); x.arc(230, 210, 60, 0, 6.283); x.stroke();
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; L(x, [[230 + 80 * Math.cos(a), 210 + 80 * Math.sin(a)], [230 + 120 * Math.cos(a), 210 + 120 * Math.sin(a)]]); }
    x.strokeRect(520, 200, 170, 140); L(x, [[505, 200], [605, 100], [705, 200]]); x.strokeRect(585, 270, 40, 70);
    x.restore();
    const im = x.getImageData(0, 0, 900, 400), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 24; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(im, 0, 0);
  },
  'printed page: three lines': (x) => {
    x.font = '26px Georgia'; x.fillText('Plants need water and light to grow.', 40, 70);
    x.fillText('y = 3x - 2', 40, 150); x.fillText('The sun is a star at the centre.', 40, 230);
  },
  photo: (x) => {
    for (let i = 0; i < 900; i += 6) for (let j = 0; j < 400; j += 6) { const v = 120 + 60 * Math.sin(i / 40) * Math.cos(j / 30) + Math.random() * 50; x.fillStyle = `rgb(${v},${v * 0.9},${v * 0.7})`; x.fillRect(i, j, 6, 6); }
  },
};

export async function feed(draw, W = 900, H = 400) {
  reset();
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#222'; x.fillStyle = '#222'; x.lineWidth = 5; x.lineCap = 'round'; x.lineJoin = 'round';
  draw(x);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  await window.inklab.paper.read(window.inklab.notes, new File([blob], 't.png', { type: 'image/png' }));
  // a hidden tab's timers barely run: give the reader its turns by hand
  for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 1500)); window.inklab.notes.lastInk = 0; window.inklab.notes.processSmart(); }
  window.inklab.living?.reconcile?.();
  // pen colours other than plain ink, after the reading
  const cols = [...new Set(window.inklab.notes.objects.filter((o) => o.type === 'stroke' && !/^#(ffffff|111111)$/i.test(o.color)).map((o) => o.color))];
  return summary() + (cols.length ? ' | colours ' + cols.join(' ') : '');
}

export async function run(only) {
  const out = {};
  for (const [k, f] of Object.entries(PICS)) {
    if (only && !k.includes(only)) continue;
    try { out[k] = await feed(f, ...(k.startsWith('worksheet') ? [1000, 420] : [])); } catch (e) { out[k] = 'ERR ' + e.message; }
  }
  return out;
}
