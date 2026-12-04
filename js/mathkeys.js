// On-screen math keyboard for the Notes board: digits, operators, powers and roots,
// Greek letters and quantum notation (ψ, ħ, bras and kets). Keys type into the line
// being edited — or start a new line — without stealing focus from it.

// '‸' marks where the caret lands after a key is inserted
const TABS = [
  ['123', [
    ['7'], ['8'], ['9'], ['÷'], ['('], [')'], ['x'], ['⌫', 'back'],
    ['4'], ['5'], ['6'], ['×'], ['x²', '^2'], ['xⁿ', '^'], ['y'], ['←', 'left'],
    ['1'], ['2'], ['3'], ['−', '-'], ['√', '√(‸)'], ['a⁄b', '/'], ['='], ['→', 'right'],
    ['0'], ['.'], ['π'], ['+'], ['<'], ['>'], ['≤'], ['≥'], ['⏎', 'enter'],
  ]],
  ['f(x)', [
    ['sin', 'sin(‸)'], ['cos', 'cos(‸)'], ['tan', 'tan(‸)'], ['ln', 'ln(‸)'], ['log', 'log(‸)'], ['eˣ', 'e^(‸)'], ['|x|', 'abs(‸)'], ['⌫', 'back'],
    ['∛', '∛(‸)'], ['∞'], ['±'], ['≠'], ['≈'], ['°'], ['%'], ['←', 'left'],
    ['∫'], ['Σ'], ['∂'], ['d/dx', 'd/dx '], ['lim', 'lim '], ['→ ', '→'], ['!'], ['→', 'right'],
    ['f(x)', 'f(x) = '], ['y =', 'y = '], ['(a, b)', '(‸, )'], ['²'], ['³'], ['½'], [','], ['⏎', 'enter'],
  ]],
  ['αβ', [
    ['α'], ['β'], ['γ'], ['δ'], ['ε'], ['θ'], ['λ'], ['⌫', 'back'],
    ['μ'], ['ν'], ['ρ'], ['σ'], ['τ'], ['φ'], ['ω'], ['←', 'left'],
    ['Δ'], ['Σ'], ['Φ'], ['Ω'], ['Γ'], ['Λ'], ['Π'], ['→', 'right'],
    ['η'], ['κ'], ['χ'], ['ξ'], ['ζ'], ['°'], ['∠'], ['⏎', 'enter'],
  ]],
  ['⚗', [
    ['H'], ['C'], ['N'], ['O'], ['Cl'], ['Na'], ['→', ' → '], ['⌫', 'back'],
    ['S'], ['P'], ['Ca'], ['Fe'], ['Cu'], ['Mg'], ['⇌', ' ⇌ '], ['←', 'left'],
    ['₂'], ['₃'], ['₄'], ['₅'], ['₆'], ['('], [')'], ['→', 'right'],
    ['⁺'], ['⁻'], ['+', ' + '], ['(aq)'], ['(s)'], ['(l)'], ['(g)'], ['⏎', 'enter'],
  ]],
  ['ψ⟩', [
    ['ψ'], ['Ψ'], ['ħ'], ['|0⟩'], ['|1⟩'], ['|+⟩'], ['|−⟩'], ['⌫', 'back'],
    ['|‸⟩', '|‸⟩'], ['⟨‸|', '⟨‸|'], ['⟨|⟩', '⟨‸|‸⟩'], ['†'], ['⊗'], ['Ĥ'], ['i'], ['←', 'left'],
    ['1/√2', '1/√2'], ['ψ(x)', 'ψ(x) = '], ['∂/∂t', '∂ψ/∂t'], ['∇²'], ['Δx'], ['Δp'], ['≥'], ['→', 'right'],
    ['e^(iφ)', 'e^(iφ)'], ['|00⟩'], ['|11⟩'], ['n'], ['L'], ['E'], ['λ'], ['⏎', 'enter'],
  ]],
];

export class MathKeys {
  constructor(board) {
    this.b = board;
    this.tab = 0;
    const el = document.createElement('div');
    el.className = 'mathkeys hidden';
    board.el.appendChild(el);
    this.el = el;
    // keys never take focus away from the line being typed
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
    el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-tab]');
      if (t) { this.tab = +t.dataset.tab; this.build(); return; }
      if (e.target.closest('[data-close]')) { this.toggle(false); return; }
      const k = e.target.closest('[data-k]');
      if (k) this.press(k.dataset.k);
    });
    this.build();
  }
  build() {
    const [, keys] = TABS[this.tab];
    this.el.innerHTML = `<div class="mk-tabs">${TABS.map(([n], i) => `<button data-tab="${i}" class="${i === this.tab ? 'on' : ''}">${n}</button>`).join('')}<button data-close title="Hide keys">✕</button></div>
      <div class="mk-grid">${keys.map(([label, ins]) => {
        const v = ins == null ? label : ins;
        const cls = ['back', 'left', 'right', 'enter'].includes(v) ? ' fn' : '';
        return `<button class="mk${cls}" data-k="${v.replace(/"/g, '&quot;')}">${label.replace('‸', '')}</button>`;
      }).join('')}</div>`;
  }
  toggle(on) {
    this.on = on == null ? !this.on : on;
    this.el.classList.toggle('hidden', !this.on);
    this.b.el.classList.toggle('with-keys', this.on);
    if (this.btn) this.btn.classList.toggle('on', this.on);
  }
  // the line being typed, or a fresh one
  target() {
    let ta = this.b.overlay.querySelector('textarea.text-edit');
    if (!ta) {
      this.b.setTool('text');
      this.b.typeAnywhere('');
      ta = this.b.overlay.querySelector('textarea.text-edit');
    }
    return ta;
  }
  press(k) {
    const ta = this.target();
    if (!ta) return;
    ta.focus({ preventScroll: true });
    const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
    if (k === 'back') {
      if (s !== e) ta.value = v.slice(0, s) + v.slice(e);
      else if (s > 0) { ta.value = v.slice(0, s - 1) + v.slice(s); ta.setSelectionRange(s - 1, s - 1); }
      ta.dispatchEvent(new Event('input'));
      return;
    }
    if (k === 'left') { const p = Math.max(0, s - 1); ta.setSelectionRange(p, p); return; }
    if (k === 'right') { const p = Math.min(v.length, e + 1); ta.setSelectionRange(p, p); return; }
    if (k === 'enter') { ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return; }
    // insert, leaving the caret at the first ‸ (or after the text)
    const caret = k.indexOf('‸');
    const ins = k.replace(/‸/g, '');
    ta.value = v.slice(0, s) + ins + v.slice(e);
    const p = s + (caret >= 0 ? caret : ins.length);
    ta.setSelectionRange(p, p);
    ta.dispatchEvent(new Event('input'));
  }
}
