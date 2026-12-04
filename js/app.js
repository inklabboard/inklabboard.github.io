// App shell: dual boards, layout modes (single / dual / sync), settings,
// persistence, handwriting teaching, help, keyboard shortcuts, PWA.

import { Board, newDoc, ser } from './board.js';
import { loadTemplates, loadSymbolSamples, addUserSample, getUserSamples, clearUserSamples, recognizeSymbol, KNOWN_LABELS } from './recognizer.js';
import { escapeHtml } from './util.js';
import { Follower } from './follow.js';
import { Living } from './living.js';
import { Topics } from './topics.js';
import { Buddy } from './buddy.js';
import { netNow } from './nets.js';
import { Paper } from './paper.js';

const KEY = 'inklab.state.v1';

class App {
  constructor() {
    this.settings = { math: true, solids: true, shapes: true, shapesPen: false, delay: 1100, quiet: 5000, living: true, topics: true, buddy: true };
    this.layout = 'notes';
    const wrap = document.getElementById('boards');
    this.follow = new Follower(this);
    this.playground = new Board(wrap, this, 'Playground 演示区', { role: 'playground' });
    this.notes = new Board(wrap, this, 'My notes 笔记', { role: 'notes' });
    // docs[0..1] = Board A/B, docs[2..3] = playground/notes
    this.boards = [new Board(wrap, this, 'Board A'), new Board(wrap, this, 'Board B'), this.playground, this.notes];
    this.boards[0].el.style.order = 2; this.boards[1].el.style.order = 3;
    this.current = this.notes;
    this.living = new Living(this);
    this.topics = new Topics(this);
    this.buddy = new Buddy(this);
    this.paper = new Paper(this);
    // the drawing and handwriting readers load in the background (offline, from models/)
    netNow('sketchnet'); netNow('letternet');
    this.load();
    this.applyLayout();
    this.bindTop();
    this.bindKeys();
    loadTemplates();
    loadSymbolSamples(); // π θ ÷ ≤ ≥ as real people write them (Detexify)
    this.topics.changed();
    this.buddy.changed();
    window.addEventListener('beforeunload', () => this.saveNow());
    // start as two blank boards; help is on the ? button
  }

  // ---------- persistence ----------
  load() {
    // ?sandbox: a throwaway session that never reads or writes the saved boards
    if (new URLSearchParams(location.search).has('sandbox')) { this.noSave = true; return this.seedDemo(); }
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!s) return this.seedDemo();
      Object.assign(this.settings, s.settings || {});
      this.layout = s.v >= 2 ? (s.layout || 'notes') : 'notes';
      s.docs.forEach((d, i) => { if (this.boards[i] && d && d.pages && d.pages.length) this.boards[i].doc = d; });
      s.views?.forEach((v, i) => { if (v && this.boards[i]) this.boards[i].view = v; });
      if (this.layout === 'sync') { this.boards[1]._ownDoc = this.boards[1].doc; this.boards[1].doc = this.boards[0].doc; }
    } catch (e) {
      console.warn('Could not load saved boards', e);
    }
  }
  seedDemo() {
    // a friendly starting point: a slanted cube & an empty board
    this.boards.forEach((b) => b.syncUI());
  }
  changed(board) {
    if (board === this.notes && this.notes.checkGroups) this.notes.checkGroups();
    if (this.living && (board === this.notes || board === this.playground)) this.living.changed();
    // what answers on the left waits, like everything else, until the notes are quiet
    if (this.topics && board === this.notes) this.follow.whenQuiet('topics', () => this.topics.changed());
    if (this.buddy && board === this.notes) this.follow.whenQuiet('buddy', () => this.buddy.changed());
    if (this.layout === 'sync') this.boards.forEach((b) => b !== board && (b.dirty(), b.syncUI()));
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => this.saveNow(), 600);
  }
  saveNow() {
    if (this.noSave) return;
    try {
      const docs = this.boards.map((b) => b.doc);
      if (this.layout === 'sync') docs[1] = this.boards[1]._ownDoc || newDoc();
      localStorage.setItem(KEY, ser({ v: 2, settings: this.settings, layout: this.layout, docs, views: this.boards.map((b) => b.view) }));
    } catch (e) {
      console.warn('Save failed', e);
    }
  }
  focusBoard(b) {
    this.current = b;
    this.boards.forEach((x) => x.el.classList.toggle('focused', x === b && this.layout !== 'single'));
  }
  visibleBoards() {
    return { single: [this.boards[0]], dual: this.boards.slice(0, 2), sync: this.boards.slice(0, 2), notes: [this.playground, this.notes] }[this.layout];
  }
  syncPlaygroundPage() {
    const P = this.playground, N = this.notes;
    while (P.doc.pages.length <= N.doc.page) P.doc.pages.push(newDoc().pages[0]);
    if (P.doc.page !== N.doc.page) P.gotoPage(N.doc.page);
    requestAnimationFrame(() => this.follow.arrange());
  }

  // ---------- layout ----------
  setLayout(l) {
    const prev = this.layout;
    if (prev === l) return;
    const B = this.boards[1];
    if (l === 'sync') { B._ownDoc = B.doc; B.doc = this.boards[0].doc; }
    else if (prev === 'sync') { B.doc = B._ownDoc || newDoc(); delete B._ownDoc; }
    this.layout = l;
    this.applyLayout();
    this.saveNow();
  }
  applyLayout() {
    document.body.dataset.layout = this.layout;
    document.querySelectorAll('[data-layout]').forEach((b) => b.classList.toggle('on', b.dataset.layout === this.layout));
    const vis = this.visibleBoards();
    this.boards.forEach((b) => { b.el.style.display = vis.includes(b) ? '' : 'none'; });
    const names = this.layout === 'sync' ? ['Board A · 同步 Sync', 'Board B · 同步 Sync'] : ['Board A', 'Board B'];
    this.boards.slice(0, 2).forEach((b, i) => { b.name = names[i]; b.el.querySelector('.name').textContent = names[i]; });
    this.boards.forEach((b) => { b.setActive(null); b.sel.clear(); b.syncUI(); });
    requestAnimationFrame(() => {
      this.boards.forEach((b) => vis.includes(b) && b.resize());
      if (this.layout === 'notes') this.syncPlaygroundPage();
    });
    this.focusBoard(vis[vis.length - 1]);
  }

  // ---------- top bar ----------
  bindTop() {
    document.querySelectorAll('[data-layout]').forEach((b) => (b.onclick = () => this.setLayout(b.dataset.layout)));
    document.getElementById('btn-settings').onclick = () => this.openSettings();
    document.getElementById('btn-help').onclick = () => this.openHelp();
    document.getElementById('btn-read').onclick = () => this.paper.pick(this.current);
    document.getElementById('btn-print').onclick = () => this.paper.print(this.layout === 'notes' ? this.notes : this.current);
    document.getElementById('btn-full').onclick = () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.();
    };
  }
  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, [contenteditable]')) return;
      if (document.querySelector('.modal')) return;
      const b = this.current;
      const k = e.key.toLowerCase();
      // Notes in Type mode: just start typing, no click needed
      if (this.layout === 'notes' && this.notes.tool === 'text' && !e.ctrlKey && !e.metaKey && !e.altKey
        && ((e.key.length === 1 && e.key !== ' ') || e.key === 'Enter')) {
        e.preventDefault();
        this.focusBoard(this.notes);
        this.notes.typeAnywhere(e.key === 'Enter' ? '' : e.key);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? b.doRedo() : b.doUndo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); b.doRedo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === ' ') { b.spaceDown = true; b.canvas.style.cursor = 'grab'; e.preventDefault(); return; }
      const map = { v: 'select', s: 'smart', p: 'pen', h: 'hl', e: 'eraser', t: 'text' };
      if (map[k]) { b.setTool(map[k]); return; }
      if ((k === 'delete' || k === 'backspace') && b.sel.size) {
        b.checkpoint();
        b.page.objects = b.objects.filter((o) => !b.sel.has(o.id));
        b.sel.clear(); b.syncSelBar(); b.setActive(null); b.changed();
      }
      if (k === 'escape') { b.sel.clear(); b.syncSelBar(); b.setActive(null); b.closeRadial(); b.dirty(); }
      if (k === 'pagedown') b.gotoPage(b.doc.page + 1);
      if (k === 'pageup') b.gotoPage(b.doc.page - 1);
      if (k === '0') b.fitAll();
    });
    window.addEventListener('keyup', (e) => { if (e.key === ' ') { this.boards.forEach((b) => { b.spaceDown = false; b.syncUI(); }); } });
  }

  // ---------- modals ----------
  modal(html, cls = '') {
    document.querySelectorAll('.modal').forEach((m) => m.remove());
    const m = document.createElement('div');
    m.className = 'modal ' + cls;
    m.innerHTML = `<div class="card">${html}<button class="close" title="Close">✕</button></div>`;
    m.addEventListener('pointerdown', (e) => { if (e.target === m) m.remove(); });
    m.querySelector('.close').onclick = () => m.remove();
    document.body.appendChild(m);
    return m;
  }
  openSettings() {
    const s = this.settings;
    const m = this.modal(`
      <h2>Settings</h2>
      <h3>Smart pen 智能笔</h3>
      <label class="tog"><input type="checkbox" data-s="math" ${s.math ? 'checked' : ''}> Handwritten equations → graphs</label>
      <label class="tog"><input type="checkbox" data-s="solids" ${s.solids ? 'checked' : ''}> Sketched solids → 3D models</label>
      <label class="tog"><input type="checkbox" data-s="shapes" ${s.shapes ? 'checked' : ''}> Rough shapes → clean shapes (circle, rectangle, triangle, line…)</label>
      <label class="tog"><input type="checkbox" data-s="shapesPen" ${s.shapesPen ? 'checked' : ''}> Also clean up shapes drawn with the plain Pen</label>
      <label class="tog"><input type="checkbox" data-s="living" ${s.living !== false ? 'checked' : ''}> Living drawings: shapes drawn in your notes come alive in the playground</label>
      <label class="tog"><input type="checkbox" data-s="buddy" ${s.buddy !== false ? 'checked' : ''}> Inky the board buddy answers what you write ("hi", "thank you", numbers, colours…)</label>
      <label class="tog"><input type="checkbox" data-s="topics" ${s.topics !== false ? 'checked' : ''}> Pictures: people, places, events and things you type get a picture card (looks them up on Wikipedia)</label>
      <label class="rng">Recognize after a pause of <input type="range" min="500" max="3000" step="100" data-s="delay" value="${s.delay}"> <b>${(s.delay / 1000).toFixed(1)} s</b></label>
      <label class="rng">Playground answers when notes are quiet for <input type="range" min="1000" max="10000" step="500" data-s="quiet" value="${s.quiet}"> <b>${(s.quiet / 1000).toFixed(1)} s</b></label>
      <h3>Handwriting</h3>
      <p class="muted">${getUserSamples().length} personal samples saved. Teaching a few of your own symbols makes recognition much more accurate.</p>
      <div class="row"><button data-x="teach">✍ Teach symbols</button><button data-x="clearsamples">Delete my samples</button></div>
      <h3>Boards</h3>
      <div class="row"><button data-x="export">⬇ Save boards (.json)</button><label class="filebtn">⬆ Open boards<input type="file" accept=".json,application/json" hidden></label><button data-x="reset" class="danger">Reset everything</button></div>
      <p class="muted">Everything is stored only in this browser. Nothing is uploaded.</p>`);
    m.addEventListener('input', (e) => {
      const k = e.target.dataset.s;
      if (!k) return;
      s[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
      if (k === 'delay' || k === 'quiet') e.target.nextElementSibling.textContent = (s[k] / 1000).toFixed(1) + ' s';
      if (k === 'topics' && this.topics) { this.topics.scan(); this.playground.dirty(); }
      if (k === 'living' && this.living) { if (!s.living) this.living.reset(); this.living.changed(); }
      this.saveNow();
    });
    m.addEventListener('click', (e) => {
      const x = e.target.closest('[data-x]')?.dataset.x;
      if (x === 'teach') this.openTeach();
      if (x === 'clearsamples' && confirm('Delete all of your handwriting samples?')) { clearUserSamples(); this.openSettings(); }
      if (x === 'export') {
        const blob = new Blob([ser({ app: 'InkLab', version: 1, docs: this.boards.map((b) => b.doc), layout: this.layout })], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'inklab-boards.json';
        a.click();
      }
      if (x === 'reset' && confirm('Erase both boards and all pages? (Handwriting samples are kept.)')) {
        this.noSave = true;
        localStorage.removeItem(KEY);
        location.reload();
      }
    });
    m.querySelector('input[type=file]').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!d.docs) throw new Error('Not an InkLab file');
        if (this.layout === 'sync') this.setLayout('dual');
        d.docs.forEach((doc, i) => { if (this.boards[i]) { this.boards[i].doc = doc; this.boards[i].gotoPage(0); } });
        this.saveNow();
        m.remove();
      } catch (err) {
        alert('Could not open that file: ' + err.message);
      }
    });
  }
  openHelp() {
    localStorage.setItem('inklab.seenHelp', '1');
    this.modal(`
      <h2>InkLab Smart Board</h2>
      <p class="muted">An interactive classroom board. Use the <b>Smart pen ✦</b> (default tool) and just write or draw.</p>
      <div class="help">
        <div class="wide"><h3>📝 Notes layout (default)</h3><p>The right side is <b>your notes</b>: switch between <b>✏ Draw</b> (write with mouse, pen or finger) and <b>⌨ Type</b> (type anywhere, Enter = next line, click any line to change it). The left side is a <b>playground that keeps up with you</b>: equations you write or type are graphed, shapes you name or sketch appear in 3D (<i>cube, cylinder, cone, pyramid, 圆柱…</i>), and phrases like <i>“hexagon cross-section”</i>, <i>“net”</i>, <i>“split it”</i>, <i>“parabola”</i> or <i>“sine wave”</i> drive it. Everything there stays interactive. Undo in your notes also undoes what that note made.</p></div>
        <div><h3>✍ Write an equation</h3><p>Write <i>y = x² − 3</i> or <i>y = A sin x + B</i>. Pause for a second and it is graphed. Letters like A, B, k become sliders you can animate ▶. Several lines go on the same graph. Inequalities like <i>y &lt; 2x + 1</i> shade their region. Tap the green label to correct what was recognized.</p></div>
        <div><h3>🧊 Sketch a solid</h3><p>Draw a cube, a cuboid, a prism, a pyramid, a cylinder (two ellipses + sides), a cone or a sphere. It becomes a 3D model. Drag to rotate, flick to spin.</p></div>
        <div><h3>◩ Slice it</h3><p>Section shows a cutting plane and the cross-section in blue, with its true shape and angles beside the solid (triangle → hexagon). Or press ⦁ Points and tap three spots on the edges: the cut goes through them. Drag the pink dot to slide the plane. ✂ splits the solid, ⧉ unfolds it into a net.</p></div>
        <div><h3>🖍️ Neat highlighting</h3><p>Swipe the highlighter over typed or handwritten words, even roughly, and it straightens into a clean bar that covers exactly those words. A swipe over empty space stays as you drew it.</p></div>
        <div><h3>✍️ Writing and drawing that understands you</h3><p>In the Notes layout, write words in print letters and they are read: write "Hi" and Inky, the little ink drop, waves back. Inky answers greetings, thank-yous, "my name is…", feelings, numbers (it counts them) and colours. Write or draw a thing, like "cat", a fish, a rocket or a tree, and a polished version comes alive on the left: animals walk or hop, fish swim, birds and planes fly, cars drive, balls roll, rain falls and balloons rise. The drawing reader knows 345 everyday things; it was trained on Google's Quick, Draw! drawings (CC BY 4.0), the letter reader on EMNIST, and a whole-word reader (xournalpp-htr, MIT) reads joined-up writing too. Maths symbols like π, θ, ÷, ≤ and ≥ are matched against real people's writing from Detexify (ODbL). All run offline in your browser.</p></div>
        <div><h3>✋ Move the math</h3><p>Type an equation like "2x + 3 = 7" and a balance scale shows it on the left. With the text or hand tool, drag a term across the "=" and it changes sign; drag a number in front of x (or under a fraction) across and both sides are divided (or multiplied). Drop a term on a like term to combine them, or between terms to reorder. Each move writes the next line underneath, lined up on "=", with a note saying what was done. Moves that don't work, like dragging x onto a number, are refused with the reason. Drag any number up or down to change it and watch the graph or scale follow. Steps you type yourself are checked too: ✓ with what you did, or ✗ with what the line above really gives.</p></div>
        <div><h3>∑ Math keyboard</h3><p>Tap ∑ Keys above the notes for an on-screen keyboard: numbers and operators, functions, Greek letters, and a ⚗ tab for chemistry and a ψ⟩ tab with kets, bras, ħ and other quantum notation. Keys type into the line you're on, or start a new one.</p></div>
        <div><h3>⚛ Quantum physics</h3><p>Write about quantum ideas and a live simulation appears: particle in a box, harmonic oscillator, a wave packet, tunnelling through a barrier, the double slit, hydrogen orbitals and energy levels with their light colours, the uncertainty principle, qubits on a Bloch sphere (type a state like 0.6|0⟩ + 0.8|1⟩ and measure it), and entangled pairs. Write "n = 3" to change the level. Buttons under each one let you play with it.</p></div>
        <div><h3>⚡ Electrostatics</h3><p>Write about charges and a live field appears: "q1 = +2 µC, q2 = −3 µC, r = 30 cm", "Coulomb's law", "two positive charges", "+q, +q and −2q", "electric field lines" or "equipotentials". Drag the charges and the field lines, potential map and Coulomb forces follow, with the force worked out in SI units. Tap empty space to drop a probe that reads E and V, tap a charge to change or flip it, or drag it off the panel to remove it. "Torque on a dipole in a uniform field" gives a dipole that swings with τ, U and a U(θ) curve. "Gauss's law" with a shell, solid sphere, line or sheet gives a Gaussian surface you drag while q_enc, the flux and E(r) update. "Parallel-plate capacitor" (with A, d, κ or V if you like) gives plates whose gap and size you drag; slide in a dielectric or remove the battery and watch C, Q, V, E and U change.</p></div>
        <div><h3>🍕 Fractions</h3><p>Type a fraction, a division or a decimal ("1/4", "2÷8", "=.25", "1/2 = 0.5"). On the left it shows as a pizza, a chocolate bar, a clock, a hundred grid and a number line, with everything equal to it (2/8, 25%, 15 minutes, 25¢, 90°), and a cake really cut at that amount in 3D. Every line you write gets its own bar, and bars for equal amounts end on one line.</p></div>
        <div><h3>⚗ Chemistry</h3><p>Write a reaction, like "CH4 + O2 → CO2 + H2O", "H2 + O2 = H2O" or "hydrogen + oxygen → water". It is tidied into proper subscripts and arrows and checked: ✓ balanced with the reaction type, the balanced version if you left out the numbers, or ✗ with which atoms don't add up. On the left the molecules are lined up and the atoms come apart and regroup into the products. Atoms left over or missing are marked, and an atom tally and mass check sit underneath. Drag a number in front of a formula up or down (or start dragging from the formula to add one) and watch the atoms and the tally change. Name a molecule ("water", "NH3", "caffeine", "SO4 2-") and it spins in 3D with its shape, bond angle, lone pairs and polarity; drag to turn it. Name an element ("sodium", "Na+", "carbon-14") and its atom is drawn shell by shell; add or remove electrons to make ions. The ⚗ tab on the keyboard has elements, subscripts, charges and arrows.</p></div>
        <div><h3>🖼️ Pictures for what you talk about</h3><p>Type about a person, place, event, animal, planet, invention or anything else in your notes (a short line like "Marie Curie" or "volcanoes", names inside a sentence like "Napoleon lost the Battle of Waterloo", or key terms in any sentence like "The mitochondria is the powerhouse of the cell") and a picture card appears on the left. The picture is sketched in pencil, then fills with colour. People show when they lived, places get a pin on a world map, events their dates, and when two or more have dates they line up on a timeline. Drag a card, tap it to read more, or tap × to hide it. Delete the words and the card goes away. Cards come from Wikipedia and Wikimedia Commons, so they need an internet connection; only the topic words are looked up. Turn them off in Settings.</p></div>
        <div><h3>🌱 Living drawings</h3><p>In the Notes layout, draw in your notes and it comes alive on the left. Circles, boxes and triangles become real objects that fall, roll and stack. Lines and curves become ramps and hills. Draw a box with two circles on its edge and you get a car on wheels. Arrows between shapes make a diagram with flowing dots (water cycle, food chain, flowchart), and writing inside a shape becomes its label. An arrow from a ball into empty space launches it and draws its path. Quick doodles become polished, living versions: a stick figure walks and waves, a sun shines, a house smokes, a tree sways, and smileys, flowers, hearts, stars and clouds work too. Draw a circuit (a battery as the two-line symbol, a long line for + and a short one for −, circles for bulbs, and wires) and the current really flows: bulbs in series share it and glow dimmer, bulbs on their own branch stay bright, a bare wire across the battery is a short circuit, and a gap is an open circuit. Tap a wire on the left to add a switch, tap it again to close it. Draw a level line with tick marks and it becomes a number line: write numbers under the ticks to set the scale, draw arcs between ticks as hops and a frog acts them out while the equation builds (2 + 3 − 1 = 4), put dots on it to mark values, or tap the line on the left to send the frog there. Change a drawing on the right (add to it, erase part of it, undo) and its old reading is undone and it is read again. Grab anything on the left and throw it. The pill at the top has pause, a nudge, Earth / Moon / Space gravity and reset.</p></div>
        <div><h3>▢ Clean shapes</h3><p>A single large circle, rectangle, triangle or line drawn with the Smart pen snaps to a neat shape.</p></div>
        <div><h3>🖐 Navigate</h3><p>Wheel / pinch to zoom, two fingers / space-drag / right-drag to pan. Scroll over a graph to zoom the graph. Shift-drag a graph or solid to move it.</p></div>
        <div><h3>◉ Tool orb</h3><p>The round button opens a ring of 11 kinds of tools, over 160 in all: graphs (∫ and Σ too), algebra balances, solids, shapes, living drawings, molecules and reactions, quantum, pens, backgrounds, pages, files. Pick a kind for its card, or Search to find any tool by name. Tap ☆ on a tool to pin it: pinned and most-used tools gather under ★ Mine, and Search lists your most-used first. Drag the orb anywhere.</p></div>
        <div><h3>⏳ Answers when you pause</h3><p>While you write, the playground shows <i>Loading…</i>; once your notes have been quiet for 5 seconds it answers everything together (change the wait in Settings).</p></div>
        <div><h3>📷 Read a picture</h3><p>📷 in the top bar (or menu orb → Export → <b>Read picture</b>), or drop a picture on the board, or paste one (Ctrl+V). The text in it (a worksheet, a textbook page, a photo of the whiteboard, a screenshot) is read right here on your device and added to your notes line by line, so the playground acts on it just like typed notes: equations graph, reactions balance, charges make fields. Everything else in it (a drawing, a diagram, handwriting, a photo of the whiteboard) is redrawn by the pen as ink, in its own colours, right where you drop it, and read like your own drawing: shapes snap, drawn things come alive and handwritten words are read. One Ctrl+Z takes the whole picture back. Printed text reads best; tap any line to fix a misread. The reader loads the first time you use it (about 10 MB), then works offline.</p></div>
        <div><h3>🖨 Print</h3><p>🖨 in the top bar (or menu orb → Export → <b>Print</b>) prints every page of that board on white paper, one page per sheet. Choose “Save as PDF” in the print window to keep a digital copy.</p></div>
      </div>
      <p class="keys"><kbd>S</kbd> smart pen · <kbd>P</kbd> pen · <kbd>H</kbd> highlighter · <kbd>E</kbd> eraser · <kbd>V</kbd> select · <kbd>T</kbd> text · <kbd>Ctrl Z</kbd>/<kbd>Ctrl Y</kbd> undo/redo · <kbd>0</kbd> fit · <kbd>PgUp</kbd>/<kbd>PgDn</kbd> pages</p>
      <p class="muted">Top bar: <b>Notes</b> playground + your notes · <b>Single</b> one board · <b>Dual</b> two independent boards side by side · <b>Sync</b> both screens show the same board.</p>`, 'wide');
  }
  openTeach() {
    const labels = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', 'y', '+', '=', '(', ')', 'A', 'B', 's', 'i', 'n', 'c', 'o', 't', 'a', 'e', 'k', 'π', 'l', 'g', 'b', 'r', 'f', 'z'];
    const m = this.modal(`
      <h2>Teach my handwriting</h2>
      <p class="muted">Pick a symbol, write it in the box the way you normally do, and save. 2–3 samples per symbol is plenty. Samples stay in this browser.</p>
      <div class="teach">
        <div class="pick">${labels.map((l) => `<button data-l="${escapeHtml(l)}">${escapeHtml(l)}</button>`).join('')}
          <select class="more"><option value="">more…</option>${KNOWN_LABELS.filter((l) => !labels.includes(l)).map((l) => `<option>${escapeHtml(l)}</option>`).join('')}</select></div>
        <div class="padwrap"><canvas class="pad" width="360" height="260"></canvas><div class="guess"></div></div>
        <div class="row"><button data-x="save" class="primary">Save sample for <b class="cur">x</b></button><button data-x="clear">Clear</button></div>
        <p class="muted counts"></p>
      </div>`, 'wide');
    const pad = m.querySelector('.pad');
    const ctx = pad.getContext('2d');
    let cur = 'x', strokes = [], live = null;
    const counts = () => {
      const c = {};
      getUserSamples().forEach((s) => (c[s.label] = (c[s.label] || 0) + 1));
      m.querySelector('.counts').textContent = Object.keys(c).length ? 'Saved: ' + Object.entries(c).map(([k, v]) => `${k}×${v}`).join('  ') : 'No samples yet.';
      m.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('has', !!c[b.dataset.l]));
    };
    const draw = () => {
      ctx.fillStyle = '#1f272d'; ctx.fillRect(0, 0, pad.width, pad.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.moveTo(0, 190); ctx.lineTo(pad.width, 190); ctx.moveTo(0, 70); ctx.lineTo(pad.width, 70); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = ctx.lineJoin = 'round';
      [...strokes, ...(live ? [live] : [])].forEach((s) => { ctx.beginPath(); s.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke(); });
    };
    const guess = () => {
      const g = m.querySelector('.guess');
      if (!strokes.length) { g.textContent = ''; return; }
      const r = recognizeSymbol(strokes).slice(0, 3);
      g.innerHTML = 'Reads as: ' + r.map((c, i) => `<b class="${i ? 'dim' : ''}">${escapeHtml(c.label)}</b>`).join(' ');
    };
    const select = (l) => {
      cur = l;
      m.querySelectorAll('[data-l]').forEach((b) => b.classList.toggle('on', b.dataset.l === l));
      m.querySelector('.cur').textContent = l;
    };
    pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); const r = pad.getBoundingClientRect(); live = [[(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]]; });
    pad.addEventListener('pointermove', (e) => { if (!live) return; const r = pad.getBoundingClientRect(); live.push([(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]); draw(); });
    pad.addEventListener('pointerup', () => { if (live && live.length) { if (live.length === 1) live.push([live[0][0] + 0.5, live[0][1]]); strokes.push(live); } live = null; draw(); guess(); });
    m.addEventListener('click', (e) => {
      const l = e.target.closest('[data-l]')?.dataset.l;
      if (l) select(l);
      const x = e.target.closest('[data-x]')?.dataset.x;
      if (x === 'clear') { strokes = []; draw(); guess(); }
      if (x === 'save' && strokes.length) {
        addUserSample(cur, strokes);
        strokes = []; draw(); guess(); counts();
        const btn = m.querySelector('[data-x="save"]');
        btn.classList.add('flash'); setTimeout(() => btn.classList.remove('flash'), 400);
      }
    });
    m.querySelector('.more').addEventListener('change', (e) => { if (e.target.value) select(e.target.value); });
    select('x');
    draw();
    counts();
  }
}

window.inklab = new App();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
