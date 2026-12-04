// Paper: pictures in, paper out.
//  • Read picture: choose an image (or drop / paste one onto a board). The text in it is read
//    on this device by Tesseract.js (Apache-2.0, vendor/tesseract, loaded only the first time it
//    is used, then kept by the browser), and each line lands in the notes as typed text. From
//    there it is like anything you type: equations graph, reactions balance, charges make
//    fields, names get picture cards. Tap a line to fix a misread.
//  • Print: every page of a board, drawn on white paper, one page per sheet.

import { uid, unionBox } from './util.js';
import { prettyChemLine } from './chem.js';

const BASE = new URL('../vendor/tesseract/', import.meta.url).href;
let workerP = null;
let onLog = null;

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('the text reader did not load'));
    document.head.appendChild(s);
  });
}
function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      if (!window.Tesseract) await loadScript(BASE + 'tesseract.min.js');
      return window.Tesseract.createWorker('eng', 1, {
        workerPath: BASE + 'worker.min.js', corePath: BASE + 'core', langPath: BASE + 'lang', gzip: true,
        logger: (m) => onLog && onLog(m),
      });
    })().catch((e) => { workerP = null; throw e; });
  }
  return workerP;
}

// big enough for the reader, grey, and dark-on-light (screenshots of dark boards are flipped)
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  const long = Math.max(bmp.width, bmp.height);
  let s = 1;
  if (long < 1400) s = 1400 / long;
  if (long * s > 3200) s = 3200 / long;
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  const im = ctx.getImageData(0, 0, w, h), d = im.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) { const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = g; sum += g; }
  const dark = sum / (d.length / 4) < 110;
  for (let i = 0; i < d.length; i += 4) { const g = dark ? 255 - d[i] : d[i]; d[i] = d[i + 1] = d[i + 2] = g; d[i + 3] = 255; }
  ctx.putImageData(im, 0, 0);
  return cv;
}

// tidy what the reader saw: drop noise, mend common misreads, re-join sentences that wrapped
const FORMULA_TOKEN = /^\d*(?:[A-Z][a-z]?\d*|\(|\)|\d)+$/;
function tidy(t) {
  t = t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
  // chemistry: "Fe203 + 3CO — 2Fe" → "Fe2O3 + 3CO → 2Fe" (the reader sees O as 0 and → as a dash)
  const parts = t.split(/\s+/);
  const chemish = parts.filter((p) => /[A-Z]/.test(p) && FORMULA_TOKEN.test(p.replace(/0/g, 'O'))).length >= 2 && /\+/.test(t);
  if (chemish) {
    t = t.replace(/\s[—–-]{1,2}>?\s/g, ' → ');
    t = t.split(/(\s+|\+|→|=)/).map((tok) => {
      const m = tok.match(/^(\d*)(.*)$/);
      if (!/^\d*[A-Z0(]/.test(tok) || !/[0-9]/.test(tok)) return tok;
      let [, coef, rest] = m;
      if (!rest && /0/.test(coef)) { rest = coef.replace(/^(\d)/, '').replace(/0/g, 'O'); coef = coef[0]; } // "202" → 2 O2
      rest = rest.replace(/([A-Za-z)\d])0/g, '$1O').replace(/^0/, 'O');
      return coef + rest;
    }).join('');
  }
  t = t.replace(/[—–]/g, '-');
  // charges: µ is often read as "nu", "pu" or "u"; a subscript 1 as "i" or "l"
  t = t.replace(/(\d)\s*(?:nu|pu|mu|uu|u)C\b/g, '$1 µC').replace(/\bq[il|]\s*=/g, 'q1 =');
  // maths: powers read as quotes or plain digits ("x"2", "x2 + y2 = 9", "r2")
  if (/=/.test(t) && !chemish) {
    t = t.replace(/\b([A-Za-z])\s*["'°^*]\s*(\d)/g, '$1^$2');
    t = t.replace(/\b([A-Za-z)])\?(?=\s|$|[-+)=/*])/g, '$1^2'); // a small ² often reads as "?"
    t = t.replace(/(^|[^A-Za-z])([a-pr-zA-PR-Z])([23])(?![\d.])/g, (m0, pre, v, d) => `${pre}${v.length === 1 && /[XY]/.test(v) && /[a-z]/.test(t) ? v.toLowerCase() : v}^${d}`);
  }
  return t;
}
const MATHY = /[=→⇌<>≤≥^√∫]|->|\d\s*[a-z]\b|\b[a-z]\s*\(\s*x\s*\)/i;
function readLines(data) {
  const out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) {
    const para = [];
    for (const l of p.lines || []) {
      const t = tidy(l.text || '');
      if (!t || l.confidence < 30) continue;
      const letters = (t.match(/[\p{L}\p{N}]/gu) || []).length;
      if (letters < 2 || letters / t.length < 0.3) continue; // specks, rulings, smudges
      para.push(t);
    }
    for (const t of para) {
      const prev = out.length && out[out.length - 1];
      const joins = prev && prev._p === p && !/[.:;!?)]$/.test(prev.t) && !MATHY.test(prev.t) && !MATHY.test(t) && /^[a-z(]/.test(t);
      if (joins) prev.t += ' ' + t;
      else out.push({ t, _p: p });
    }
  }
  return out.map((x) => x.t).slice(0, 80);
}

export class Paper {
  constructor(app) {
    this.app = app;
    this.busy = false;
    // drop a picture on any board, or paste one (Ctrl+V) while not typing
    for (const B of app.boards) {
      B.el.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.items || [])].some((i) => i.type.startsWith('image/'))) e.preventDefault(); });
      B.el.addEventListener('drop', (e) => {
        const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith('image/'));
        if (!f) return;
        e.preventDefault();
        this.read(this.target(B), f);
      });
    }
    window.addEventListener('paste', (e) => {
      if (e.target && /^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
      const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
      if (!f) return;
      e.preventDefault();
      this.read(this.target(app.current), f);
    });
  }
  // in the Notes layout, pictures always go to the notes (the playground follows them)
  target(B) { return this.app.layout === 'notes' ? this.app.notes : B || this.app.current; }

  pick(B) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => { if (inp.files[0]) this.read(this.target(B), inp.files[0]); };
    inp.click();
  }

  async read(B, file) {
    if (this.busy) { B.toast('Still reading the last picture…'); return; }
    this.busy = true;
    const first = !workerP;
    B.toast(first ? 'Getting the text reader ready (only slow the first time)…' : 'Reading the picture…', 60000);
    onLog = (m) => {
      if (m.status === 'recognizing text') B.toast(`Reading the picture… ${Math.round(m.progress * 100)}%`, 60000);
      else if (/load/.test(m.status) && first) B.toast(`Getting the text reader ready… ${Math.round((m.progress || 0) * 100)}%`, 60000);
    };
    try {
      const [w, cv] = await Promise.all([getWorker(), prepare(file)]);
      const { data } = await w.recognize(cv);
      const lines = readLines(data);
      if (!lines.length) { B.toast('No text found in that picture. Try a sharper, closer shot of the writing.', 4000); return; }
      this.addLines(B, lines);
      B.toast(`Read ${lines.length} line${lines.length > 1 ? 's' : ''} into your notes ✓  Tap a line to fix anything misread.`, 4500);
    } catch (e) {
      B.toast(`Couldn't read that picture: ${e.message || e}. Try a PNG or JPG.`, 4500);
    } finally {
      onLog = null;
      this.busy = false;
    }
  }

  // each line goes in like a typed line, one under another
  addLines(B, lines) {
    B.checkpoint();
    for (const raw of lines) {
      let [x, y, size] = B.nextLinePos();
      const prev = B.lastText;
      if (prev && prev.note && B.objects.includes(prev)) y += prev.size * 0.75; // room for its ✓ note
      const o = { type: 'text', id: uid(), x, y, text: raw, color: B.color === '#111111' && B.page.bg !== 'white' ? '#ffffff' : B.color, size };
      const [sx] = B.toScreen(x, y);
      o.wrap = Math.max(160, B.W - 70 - sx) / B.view.s;
      if (B.role === 'notes') o.text = prettyChemLine(o.text);
      B.objects.push(o);
      B.lastText = o;
      B.stepCheck(o, false);
      if (B.role === 'notes') {
        const th = B.thingOf(o.text);
        if (th) o.thing = th;
        B.app.follow.onText(o, B, false);
      }
      B.render(performance.now()); // measures the line so the next one goes underneath
    }
    // keep the last line in view
    const last = B.lastText, [, sy] = B.toScreen(last.x, last.y + (last.h || last.size));
    if (sy > B.H - 140) B.view.ty -= sy - (B.H - 220);
    B.changed();
  }

  // ---------- print ----------
  renderPage(B, i) {
    const page = B.doc.pages[i];
    if (!page || !page.objects.length) return null;
    const saved = { view: B.view, W: B.W, H: B.H, ctx: B.ctx, dpr: B.dpr, canvas: B.canvas, page: B.doc.page, sel: B.sel, ov: B.positionOverlays };
    const look = { bg: page.bg, pattern: page.pattern };
    try {
      B.doc.page = i;
      page.bg = 'white'; page.pattern = 'none';
      const b = unionBox(page.objects.map((o) => B.objBox(o)));
      const pad = 40, scale = 2;
      const W = Math.min(6000, (b.w + pad * 2) * scale), H = Math.min(8000, (b.h + pad * 2) * scale);
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      B.ctx = cv.getContext('2d'); B.dpr = 1; B.W = W; B.H = H;
      B.view = { s: scale, tx: (pad - b.minX) * scale, ty: (pad - b.minY) * scale };
      B.sel = new Set(); B.positionOverlays = () => {};
      B.render(performance.now());
      return cv;
    } finally {
      Object.assign(page, look);
      B.view = saved.view; B.W = saved.W; B.H = saved.H; B.ctx = saved.ctx; B.dpr = saved.dpr; B.canvas = saved.canvas;
      B.doc.page = saved.page; B.sel = saved.sel; B.positionOverlays = saved.ov;
      B.dirty();
    }
  }

  async print(B) {
    const urls = [];
    for (let i = 0; i < B.doc.pages.length; i++) {
      const cv = this.renderPage(B, i);
      if (cv) urls.push(cv.toDataURL('image/png'));
    }
    if (!urls.length) { B.toast('Nothing to print yet: the pages are empty'); return; }
    document.getElementById('print-sheet')?.remove();
    const sheet = document.createElement('div');
    sheet.id = 'print-sheet';
    for (const u of urls) { const img = new Image(); img.src = u; img.alt = 'InkLab page'; sheet.appendChild(img); }
    document.body.appendChild(sheet);
    await Promise.all([...sheet.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));
    const done = () => { sheet.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    B.toast(`Printing ${urls.length} page${urls.length > 1 ? 's' : ''}…`);
    window.print();
  }
}
