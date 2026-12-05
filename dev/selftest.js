// Dev-only: press every tool in the orb on a clean board and record what the playground made.
// In a ?sandbox tab:  const t = await import('/dev/selftest.js'); await t.tools()   (or t.tools('science'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [];
window.addEventListener('error', (e) => errs.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => errs.push('promise: ' + String(e.reason && e.reason.message || e.reason)));

export function clean() {
  const A = window.inklab, N = A.notes, P = A.playground;
  N.objects.length = 0; N.pending = []; P.page.objects.length = 0;
  N.changed(); P.changed();
}
// what each board holds, short
export function state() {
  const A = window.inklab, N = A.notes, P = A.playground;
  const notes = N.objects.map((o) => o.type === 'text' ? 'T:' + o.text : o.type === 'stroke' ? 'S' + (o.shape ? ':' + o.shape : '') + (o.living ? ':' + o.living : '') + (o.mark ? ':' + o.mark : '') : o.type);
  const play = P.page.objects.map((o) => o.type + (o.kind ? ':' + o.kind : '') + (o.topic ? ':' + o.topic : '') + (o.mode ? ':' + o.mode : ''));
  return { notes, play };
}
// render both boards now, catching anything that throws
export function renderBoth() {
  const A = window.inklab, out = [];
  for (const b of [A.notes, A.playground]) { try { b.render(performance.now()); } catch (e) { out.push(b.role + ': ' + e.message); } }
  return out;
}
export async function tools(only, wait = 900) {
  const { toolkit } = await import('/js/tools.js');
  const A = window.inklab;
  A.settings.quiet = 300;
  const res = [];
  for (const cat of toolkit()) {
    if (only && cat.id !== only) continue;
    if (['pen', 'board', 'page', 'files'].includes(cat.id)) continue; // commands: see commands()
    for (const t of cat.items) {
      clean(); errs.length = 0;
      try { t.run(A, A.notes); } catch (e) { errs.push('run: ' + e.message); }
      await sleep(wait);
      const r = renderBoth();
      const s = state();
      res.push({ cat: cat.id, tool: t.label, play: s.play.join(','), notes: s.notes.join(' | ').slice(0, 90), err: [...errs, ...r].join(' ; ') });
    }
  }
  clean();
  return res;
}
// typed lines, each on a clean board (or all on one board with keep = true)
export async function lines(list, { wait = 700, keep = false } = {}) {
  const A = window.inklab, res = [];
  A.settings.quiet = 300;
  if (keep) clean();
  for (const text of list) {
    if (!keep) clean();
    errs.length = 0;
    try { A.paper.addLines(A.notes, [text], true); A.follow.flush(); } catch (e) { errs.push('run: ' + e.message); }
    await sleep(wait);
    const r = renderBoth(), s = state();
    const P = A.playground.page.objects, last = P[P.length - 1];
    res.push(`${text} → [${s.play.join(',')}]${last && last.eq ? ' eq=' + last.eq : ''}${[...errs, ...r].length ? ' ERR ' + [...errs, ...r].join(';') : ''}`);
  }
  return res.join('\n');
}
// board commands: each should change what it says and not throw
export async function commands() {
  const A = window.inklab, b = A.playground, out = {};
  const tryit = (name, fn, check) => { errs.length = 0; try { fn(); const ok = check(); out[name] = ok ? 'ok' : 'NO EFFECT'; } catch (e) { out[name] = 'THROW ' + e.message; } if (errs.length) out[name] += ' err:' + errs.join(';'); };
  const { toolkit } = await import('/js/tools.js');
  const K = Object.fromEntries(toolkit().flatMap((c) => c.items.map((t) => [c.id + '/' + t.label, t])));
  const run = (k, board = b) => K[k].run(A, board);
  clean();
  for (const [k, tool] of [['smart', 'Smart pen'], ['pen', 'Pen'], ['hl', 'Highlighter'], ['eraser', 'Eraser'], ['select', 'Select'], ['text', 'Type'], ['hand', 'Pan']]) tryit('tool ' + tool, () => run('pen/' + tool), () => b.tool === k);
  tryit('colour Red', () => run('pen/Red'), () => b.color === '#ff5a5f');
  tryit('line Bold', () => run('pen/Bold line'), () => b.width === 7);
  for (const [a, k] of [['Chalkboard', 'green'], ['White', 'white'], ['Slate', 'slate']]) tryit('bg ' + a, () => run('board/' + a), () => b.page.bg === k);
  for (const [a, k] of [['Grid', 'grid'], ['Lines', 'lines'], ['Plain', 'none']]) tryit('pattern ' + a, () => run('board/' + a), () => b.page.pattern === k);
  const n0 = b.doc.pages.length;
  tryit('new page', () => run('page/New page'), () => b.doc.pages.length === n0 + 1 && b.doc.page === n0);
  tryit('previous page', () => run('page/Previous'), () => b.doc.page === n0 - 1);
  tryit('next page', () => run('page/Next'), () => b.doc.page === n0);
  const s0 = b.view.s;
  tryit('zoom in', () => run('page/Zoom in'), () => b.view.s > s0);
  tryit('zoom out', () => run('page/Zoom out'), () => Math.abs(b.view.s - s0) < 1e-9);
  tryit('reset view', () => run('page/Reset view'), () => b.view.s === 1 && b.view.tx === 0);
  // undo / redo on the notes: a typed line comes and goes
  const N = A.notes;
  clean(); N.checkpoint && N.checkpoint();
  run('graphs/Line', N); await sleep(600);
  const had = N.objects.length;
  tryit('undo', () => run('page/Undo', N), () => N.objects.length < had);
  tryit('redo', () => run('page/Redo', N), () => N.objects.length === had);
  tryit('fit all', () => run('page/Fit all', N), () => true);
  tryit('clear page', () => { const c = window.confirm; window.confirm = () => true; try { run('page/Clear page', N); } finally { window.confirm = c; } }, () => N.objects.length === 0);
  // files: PNG export makes an image once the page has something on it (the download itself is held back)
  run('graphs/Line', N); await sleep(600);
  { const c = HTMLAnchorElement.prototype.click; let got = ''; HTMLAnchorElement.prototype.click = function () { got = this.href; }; try { b.exportPNG(); await sleep(2500); } finally { HTMLAnchorElement.prototype.click = c; } out['png export'] = got.startsWith('blob:') ? 'ok' : 'NO EFFECT'; }
  tryit('help opens', () => run('files/Help'), () => !!document.querySelector('.modal, dialog[open], .help, #help') );
  document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelectorAll('.modal').forEach((d) => d.remove());
  // the extra page goes away again
  b.doc.pages.splice(n0, 1);
  b.gotoPage(0);
  // leave both boards unzoomed: other checks draw at fixed sizes
  for (const x of [A.notes, A.playground]) { x.view = { s: 1, tx: 0, ty: 0 }; x.changed(); }
  return out;
}
