// Paper: pictures in, paper out.
//  • Read picture: choose an image (or drop / paste one onto a board). The text in it is read
//    on this device by Tesseract.js (Apache-2.0, vendor/tesseract, loaded only the first time it
//    is used, then kept by the browser), and each line lands in the notes as typed text. From
//    there it is like anything you type: equations graph, reactions balance, charges make
//    fields, names get picture cards. Tap a line to fix a misread.
//    Whatever in the picture is not printed text (drawings, diagrams, handwriting) is redrawn
//    as ink (trace.js) and read like a hand drawing, so a circle snaps, a drawn cat comes
//    alive, a handwritten word is read.
//  • Print: every page of a board, drawn on white paper, one page per sheet.

import { uid, unionBox } from './util.js';
import { prettyChemLine } from './chem.js';
import { traceImage, textOnly } from './trace.js';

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
// print is small next to the page: a "line" a fourteenth of the picture tall is a drawing (a circle read as O)
// the reader can put print and a drawing (or big handwriting) beside it on one "line": keep the print-sized words
const realLine = (t) => /[\p{L}\p{N}]{2}|[=<>→]/u.test(t);
const wh = (w) => (w.bbox ? w.bbox.y1 - w.bbox.y0 : 0);
function printWords(l, big, min = 30) {
  const ws = (l.words || []).filter((w) => w.bbox && w.text && w.text.trim());
  if (!ws.length) return l.confidence >= min && (!l.bbox || l.bbox.y1 - l.bbox.y0 < big) ? { text: l.text || '', words: [] } : null;
  const sure = ws.filter((w) => w.confidence >= Math.max(min, 50) && wh(w) < big);
  if (!sure.length) return null;
  const keep = ws.filter((w) => wh(w) < big && w.confidence >= min);
  if (!keep.length) return null;
  if (keep.length === ws.length && l.confidence >= min) return { text: l.text || '', words: keep };
  return { text: keep.map((w) => w.text).join(' '), words: keep };
}
function readLines(data, big = Infinity, min = 30) {
  const out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) {
    const para = [];
    for (const l of p.lines || []) {
      const pw = printWords(l, big, min);
      const t = pw && tidy(pw.text);
      if (!t) continue;
      const letters = (t.match(/[\p{L}\p{N}]/gu) || []).length;
      if (letters < 2 || letters / t.length < 0.3) continue; // specks, rulings, smudges
      if (!realLine(t)) continue; // "i i": bits of a drawing, not a word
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
      const cv = await prepare(file);
      let data = null;
      try { const w = await getWorker(), clean = textOnly(cv); data = (await w.recognize(clean)).data; await this.reread(w, clean, data); } catch { /* no text reader: still draw it */ }
      this.lastOCR = data; // (for checking what the reader saw)
      const big = Math.max(cv.width, cv.height) / 14;
      // printed words that were read are text; everything else is drawn
      const skip = [];
      if (data) for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
        const pw = printWords(l, big);
        if (!pw || !realLine(tidy(pw.text))) continue;
        for (const w of pw.words) if (w.confidence >= 60 && /[\p{L}\p{N}]/u.test(w.text || '') && (w.text.length > 1 || wh(w) < big * 0.6)) { const m = 3 + 0.3 * (w.bbox.y1 - w.bbox.y0); skip.push({ x0: w.bbox.x0 - m, y0: w.bbox.y0 - m, x1: w.bbox.x1 + m, y1: w.bbox.y1 + m }); }
      }
      const tr = traceImage(cv, { skip });
      // in a photo the reader sees words in leaves and fur: only lines it is sure of count
      const lines = data ? readLines(data, big, tr.photo ? 75 : 30) : [];
      if (!lines.length && !tr.strokes.length) { B.toast('Nothing to read or draw in that picture. Try a sharper, closer shot.', 4000); return; }
      if (lines.length) this.addLines(B, lines);
      const n = tr.strokes.length ? await this.addDrawing(B, tr) : 0;
      B.toast([lines.length ? `Read ${lines.length} line${lines.length > 1 ? 's' : ''}` : '', n ? 'drew the picture' : ''].filter(Boolean).join(' and ') + ' ✓', 4500);
    } catch (e) {
      B.toast(`Couldn't read that picture: ${e.message || e}. Try a PNG or JPG.`, 4500);
    } finally {
      onLog = null;
      this.busy = false;
    }
  }

  // the picture's drawing, redrawn stroke by stroke under the notes, then read like hand ink
  async addDrawing(B, tr) {
    let [x0, y0] = B.nextLinePos();
    if (!B.objects.some((o) => o.type === 'text')) [x0, y0] = B.toWorld(56, 64);
    const vs = B.view.s;
    // big enough that its parts read like hand drawings (shapes snap from 70 px), small enough to see whole
    const maxW = Math.min(640, Math.max(340, B.W - 90)) / vs, maxH = Math.min(520, Math.max(300, B.H * 0.7)) / vs;
    const k = Math.min(maxW / tr.W, maxH / tr.H);
    let minX = Infinity, minY = Infinity;
    for (const st of tr.strokes) for (const [x, y] of st) { minX = Math.min(minX, x); minY = Math.min(minY, y); }
    const color = B.page.bg === 'white' ? '#111111' : '#ffffff';
    B.checkpoint();
    const pic = uid();
    const made = tr.strokes.map((st) => ({
      type: 'stroke', id: uid(), color, width: B.width, smart: true, pic, ...(tr.photo ? { photo: true } : {}),
      pts: st.length === 1 ? [[x0 + (st[0][0] - minX) * k, y0 + (st[0][1] - minY) * k], [x0 + (st[0][0] - minX) * k + 0.01, y0 + (st[0][1] - minY) * k]]
        : st.map(([x, y]) => [x0 + (x - minX) * k, y0 + (y - minY) * k]),
    }));
    // drawn over about a second, like a pen
    const per = Math.max(1, Math.ceil(made.length / 40));
    for (let i = 0; i < made.length; i += per) {
      for (const o of made.slice(i, i + per)) B.objects.push(o);
      B.changed();
      await new Promise((r) => setTimeout(r, 25));
    }
    const now = performance.now();
    for (const o of made) B.pending.push({ id: o.id, t: now });
    B.lastInk = now;
    B.scheduleSmart();
    return made.length;
  }

  // each line read again on its own, cut out with some room either side: a lone line is read more
  // surely than the same line among drawings (a "y" beside a sun's rays went missing)
  async reread(w, cv, data) {
    const lines = (data.blocks || []).flatMap((b) => (b.paragraphs || []).flatMap((p) => p.lines || [])).filter((l) => l.bbox && l.confidence >= 20).slice(0, 20);
    if (!lines.length) return;
    try {
      await w.setParameters({ tessedit_pageseg_mode: '7' });
      for (const l of lines) {
        const h = l.bbox.y1 - l.bbox.y0;
        const x0 = Math.max(0, Math.round(l.bbox.x0 - 2.5 * h)), x1 = Math.min(cv.width, Math.round(l.bbox.x1 + 2.5 * h));
        const y0 = Math.max(0, Math.round(l.bbox.y0 - 0.4 * h)), y1 = Math.min(cv.height, Math.round(l.bbox.y1 + 0.4 * h));
        const c = document.createElement('canvas');
        c.width = x1 - x0 + 40; c.height = y1 - y0 + 40;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(cv, x0, y0, x1 - x0, y1 - y0, 20, 20, x1 - x0, y1 - y0);
        const { data: d } = await w.recognize(c);
        const nl = (d.blocks || []).flatMap((b) => (b.paragraphs || []).flatMap((p) => p.lines || []))[0];
        const chars = (t) => (t.match(/[\p{L}\p{N}=+\-]/gu) || []).length;
        // a surer read, or one that found more (a lost first letter) and is still fairly sure
        if (!nl || !nl.text.trim() || !(nl.confidence >= l.confidence - 3 || (chars(nl.text) > chars(l.text) && nl.confidence >= 65))) continue;
        const shift = (bb) => ({ x0: bb.x0 - 20 + x0, y0: bb.y0 - 20 + y0, x1: bb.x1 - 20 + x0, y1: bb.y1 - 20 + y0 });
        l.text = nl.text; l.confidence = nl.confidence;
        l.words = (nl.words || []).map((x) => ({ ...x, bbox: shift(x.bbox) }));
        l.bbox = shift(nl.bbox);
      }
    } finally {
      await w.setParameters({ tessedit_pageseg_mode: '6' }); // the reader's own default (one block)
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
