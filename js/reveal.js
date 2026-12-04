// Watch first, then the math. Every new panel opens by showing the thing happening on its
// own: charges drift, atoms regroup, wave packets spread, plates charge up. Its formulas,
// readouts and ✓ verdicts are held back for a few seconds while a small "watch" caption
// runs; then the math fades in on top of what was just seen. Tapping the panel skips ahead.
// Panels loaded from a save (no _born) start with the math showing.

export const WATCH = 4.5; // seconds of watching
const FADE = 0.8;
const MATHY = /[=≥≤≈∝✓✗]/;

// where a panel is in its reveal: intro (watching), math (0..1 fade-in), t (seconds since born)
export function phase(o, now) {
  if (!o._born) return { intro: false, math: 1, t: 99 };
  const t = (now - o._born) / 1000;
  if (t < WATCH) return { intro: true, math: 0, t };
  return { intro: false, math: Math.min(1, (t - WATCH) / FADE), t };
}

// tap during the intro: jump to the math
export function skipIntro(o) {
  const now = performance.now();
  if (o._born && (now - o._born) / 1000 < WATCH) { o._born = now - WATCH * 1000; return true; }
  return false;
}

// while drawing the panel body: text that is math (has =, ≈, ✓ …) is held back / faded in
export function holdMath(ctx, math) {
  if (math >= 1) return () => {};
  const orig = CanvasRenderingContext2D.prototype.fillText;
  ctx.fillText = function (s, x, y, mw) {
    if (!MATHY.test(String(s))) return orig.call(this, s, x, y, mw);
    if (math <= 0) return undefined;
    const a = this.globalAlpha;
    this.globalAlpha = a * math;
    orig.call(this, s, x, y, mw);
    this.globalAlpha = a;
    return undefined;
  };
  return () => { delete ctx.fillText; };
}

// the small caption in the panel's title bar
export function revealCaption(ctx, ph, x, y, w, prompt) {
  let txt, a = 1;
  if (ph.intro) txt = '👀 ' + (prompt || 'Watch what happens…');
  else if (ph.t < WATCH + 2.6) { txt = '✍ Now the math'; a = Math.min(1, (WATCH + 2.6 - ph.t) / 0.6); }
  else return;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  const tw = Math.min(ctx.measureText(txt).width + 18, w * 0.62);
  const bx = x + w - tw - 12, by = y + 9;
  ctx.fillStyle = ph.intro ? 'rgba(255,210,63,0.16)' : 'rgba(61,220,151,0.16)';
  ctx.beginPath(); ctx.roundRect(bx, by, tw, 22, 11); ctx.fill();
  ctx.fillStyle = ph.intro ? '#ffd23f' : '#3ddc97';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.beginPath(); ctx.rect(bx, by, tw - 6, 22); ctx.clip();
  ctx.fillText(txt, bx + 9, by + 11.5);
  ctx.restore();
  if (ph.intro) { // progress
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(bx + 10, by + 19, (tw - 20) * Math.min(1, ph.t / WATCH), 2);
  }
  ctx.restore();
}
