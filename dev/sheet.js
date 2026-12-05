// contact sheet of science diagrams over the page: import('/dev/sheet.js').then(m => m.sheet(['dna', 'heart']))
// four at a time; remove with m.close()
export async function sheet(ids, now = 5000) {
  const Sc = await import('/js/science.js');
  let c = document.getElementById('sheet');
  if (!c) { c = document.createElement('canvas'); c.id = 'sheet'; Object.assign(c.style, { position: 'fixed', left: 0, top: 0, zIndex: 9999, background: '#222' }); document.body.appendChild(c); }
  const W = innerWidth, H = innerHeight, d = devicePixelRatio;
  c.width = W * d; c.height = H * d; c.style.width = W + 'px'; c.style.height = H + 'px';
  const ctx = c.getContext('2d'); ctx.scale(d, d); ctx.fillStyle = '#222'; ctx.fillRect(0, 0, W, H);
  ids.forEach((id, i) => Sc.drawDiagram(ctx, { topic: id, _born: 0 }, (i % 2) * W / 2 + 4, Math.floor(i / 2) * H / 2 + 4, W / 2 - 8, H / 2 - 8, now + i * 700));
  return ids;
}
export function close() { document.getElementById('sheet')?.remove(); }
