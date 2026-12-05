// Living system: what you draw in your notes comes alive in the playground.
//   • while you draw, the strokes appear on the left as ghosts (board sync)
//   • closed shapes (circle, box, triangle, polygon, closed blob) become physical objects
//   • lines and open curves become fixed ramps / ground
//   • a circle drawn over another shape becomes a wheel on an axle; overlapping shapes weld
//   • an arrow from one shape to another makes a diagram: the shapes hold still and dots
//     flow along the arrows (cycles, food chains, flowcharts)
//   • an arrow from an object into open space is its launch velocity (with a trail)
//   • writing inside a shape is its label and rides along with it
//   • grab anything on the left and throw it; erase or undo in the notes and it disappears
// Physics: Matter.js 0.20 (MIT), loaded from vendor/matter.min.js as window.Matter.

import { bbox, dist, rdp, pointSegDist, easeOut } from './util.js';
import { drawDoodle, DOODLE_BODY } from './doodles.js';
import { drawSketchThing, sketchInfo, SKETCH_BODY } from './sketch.js';
import { buildCircuit, drawCircuit, circuitHit } from './circuit.js';
import { buildNumberLine, drawNumberLine, numberLineHit, frogAt } from './numberline.js';

const GRAVITY = { earth: 1, moon: 0.165, space: 0 };
const GRAVITY_LABEL = { earth: '🌍 Earth', moon: '🌙 Moon', space: '🚀 Space' };
const HOLD_MS = 1400; // new drawings wait a moment so you can keep adding parts (wheels, arrows…)
const LAUNCH = 0.055; // arrow length (px) → launch speed (px per physics step)
// toy physics (shapes that fall, roll and get thrown; ramps; launch arrows) is off: drawn shapes only
// show on the left as parts of an arrow diagram, next to circuits and number lines
const TOY = false;
const CLOSED = new Set(['circle', 'ellipse', 'rectangle', 'square', 'triangle', 'quadrilateral', 'polygon', 'star', 'blob']);

export class Living {
  constructor(app) {
    this.app = app;
    this.M = window.Matter || null;
    this.entries = new Map(); // stroke id -> entry
    this.circuitSwitches = new Map(); // circuit group -> open switches (notes coordinates, survive resizes)
    this.links = []; // diagram arrows: { arrow, from, to }
    this.ghostFade = new Map();
    this.lastGhosts = new Map();
    this.paused = false;
    this.gravity = 'earth';
    this.grabbed = null;
    this.wallsFor = '';
    if (!this.M) { console.warn('Matter.js missing: living drawings disabled'); return; }
    const { Engine } = this.M;
    this.engine = Engine.create({ enableSleeping: true, constraintIterations: 4, positionIterations: 8, velocityIterations: 6 });
    this.engine.gravity.y = GRAVITY.earth;
    this.acc = 0;
    this.lastStep = 0;
    this.needRecon = true;
  }
  get P() { return this.app.playground; }
  get N() { return this.app.notes; }
  enabled() { return !!this.M && this.app.layout === 'notes' && this.app.settings.living !== false; }
  bodies() { return [...this.entries.values()].filter((e) => e.body); }

  // ---------- notes → playground mapping (same relative place, scaled to fit) ----------
  mapper() {
    const N = this.N, P = this.P;
    const nTop = 40, nH = Math.max(100, N.H - 110);
    const top = 48, bot = 100, pH = Math.max(100, P.H - top - bot);
    // picture cards keep a column on the right; living things use the space beside it
    const PW = Math.max(200, P.W - this.cardReserve());
    const k = Math.min(PW / Math.max(1, N.W), pH / nH);
    const ox = (PW - N.W * k) / 2, oy = top + (pH - nH * k) / 2;
    const f = (p) => {
      const [X, Y] = N.toScreen(p[0], p[1]);
      return P.toWorld(ox + X * k, oy + (Y - nTop) * k);
    };
    f.k = k * N.view.s / P.view.s; // notes world units → playground world units
    f.inv = (q) => {
      const [X, Y] = P.toScreen(q[0], q[1]);
      return N.toWorld((X - ox) / k, (Y - oy) / k + nTop);
    };
    return f;
  }

  cardReserve() {
    const T = this.app.topics;
    return T && T.enabled() && T.cards.size && T.reserve ? T.reserve : 0;
  }

  // ---------- world bounds ----------
  bounds() {
    const P = this.P;
    // the ground sits just above the AI orb / toolbar so nothing hides behind them
    let floor = P.H - 96;
    const orb = P.el.querySelector('.orb');
    if (orb && P.canvas) {
      const top = orb.getBoundingClientRect().top - P.canvas.getBoundingClientRect().top;
      if (top > P.H * 0.5) floor = Math.min(floor, top - 10);
    }
    const [x0, y0] = P.toWorld(0, 0), [x1, y1] = P.toWorld(P.W, floor);
    return { x0, y0, x1, y1 };
  }
  ensureWalls() {
    const { Bodies, Composite } = this.M;
    const b = this.bounds();
    const sig = [b.x0, b.x1, b.y1].map(Math.round).join(',');
    if (sig === this.wallsFor) return;
    this.wallsFor = sig;
    if (this.walls) Composite.remove(this.engine.world, this.walls);
    const T = 200, w = b.x1 - b.x0, opt = { isStatic: true, friction: 0.6, label: 'wall' };
    this.floorY = b.y1;
    this.walls = [
      Bodies.rectangle((b.x0 + b.x1) / 2, b.y1 + T / 2, w + 2 * T, T, opt),
      Bodies.rectangle(b.x0 - T / 2, b.y1 - 2000, T, 4000 + T, opt),
      Bodies.rectangle(b.x1 + T / 2, b.y1 - 2000, T, 4000 + T, opt),
    ];
    Composite.add(this.engine.world, this.walls);
    for (const e of this.bodies()) if (!e.body.isStatic && e.body.position.y > b.y1) {
      this.M.Body.setPosition(e.body, { x: e.body.position.x, y: b.y1 - 40 });
    }
  }

  // ---------- which notes strokes are alive ----------
  eligible() {
    return this.N.objects.filter((o) => o.type === 'stroke' && o.living && o.living !== 'head' && o.living !== 'doodle' && o.living !== 'circuit' && o.living !== 'numline');
  }
  // circuits are whole drawings too: one per group
  circuitGroups() {
    const g = new Map();
    for (const o of this.N.objects) if (o.type === 'stroke' && o.living === 'circuit' && o.circ) {
      const k = 'c:' + (o.grp || o.id);
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(o);
    }
    return g;
  }
  circuitKey(list) {
    return 'circuit#' + list.map((x) => this.keyOf(x) + ':' + x.circ.role + (x.circ.cell ?? '')).sort().join('/');
  }
  numlineGroups() {
    const g = new Map();
    for (const o of this.N.objects) if (o.type === 'stroke' && o.living === 'numline' && o.nl) {
      const k = 'n:' + (o.grp || o.id);
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(o);
    }
    return g;
  }
  numlineKey(list) {
    return 'numline#' + list.map((x) => this.keyOf(x) + ':' + JSON.stringify(x.nl)).sort().join('/');
  }
  buildNumlineEntry(id, list, map) {
    const items = list.map((x) => ({ pts: x.pts.map(map), nl: x.nl }));
    const model = buildNumberLine(items);
    if (!model) return null;
    const prev = this.numlineState && this.numlineState.get(id);
    return { kind: 'numline', key: this.numlineKey(list), color: '#ffffff', cons: [], body: null, static: true, model, gid: id, st: prev || { t0: performance.now() / 1000 } };
  }
  buildCircuitEntry(id, list, map) {
    const reach = (14 / this.N.view.s) * map.k;
    const items = list.map((x) => ({ pts: x.pts.map(map), circ: x.circ }));
    const e = { kind: 'circuit', key: this.circuitKey(list), color: '#ffffff', cons: [], body: null, static: true, items, reach, gid: id };
    e.switches = (this.circuitSwitches.get(id) || []).map(map);
    e.model = buildCircuit(items, reach, e.switches);
    return e;
  }
  // doodles are whole drawings: one living thing per group of strokes
  doodleGroups() {
    return new Map(); // cartoon doodles are off (old ones on saved boards are dropped too)
    const g = new Map();
    for (const o of this.N.objects) if (o.type === 'stroke' && o.living === 'doodle') {
      const k = 'd:' + (o.grp || o.id);
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(o);
    }
    for (const [k, list] of g) if (!list.some((x) => x.doodle)) g.delete(k);
    // a written or typed thing ("cat") comes alive too: its text box stands in for strokes
    for (const o of this.N.objects) if (o.type === 'text' && o.thing && !o._editing) {
      const w = Math.max(2, o.text.length) * o.size * 0.55, h = o.size * 1.25; // fixed, so the key stays put
      const pts = [[o.x, o.y], [o.x + w, o.y], [o.x + w, o.y + h], [o.x, o.y + h]];
      g.set('t:' + o.id, [{ id: o.id, type: 'stroke', living: 'doodle', doodle: { kind: o.thing }, pts, color: o.color, text: true }]);
    }
    return g;
  }
  doodleKey(list) {
    const lead = list.find((x) => x.doodle);
    return lead.doodle.kind + '#' + list.map((x) => this.keyOf(x)).sort().join('/');
  }
  keyOf(s) {
    const a = s.pts[0], z = s.pts[s.pts.length - 1];
    return [s.living, s.pts.length, a[0].toFixed(1), a[1].toFixed(1), z[0].toFixed(1), z[1].toFixed(1), s.shape || '', s.color, s.arrowHead || '', s.arrowTip || ''].join('|');
  }
  changed() { this.needRecon = true; this.P && this.P.dirty(); }

  reconcile() {
    this.needRecon = false;
    if (!this.enabled() || !this.P.W || !this.N.W) return;
    this.ensureWalls();
    const { Composite } = this.M;
    const live = this.eligible();
    const byId = new Map(live.map((s) => [s.id, s]));
    const dg = this.doodleGroups();
    let changed = false;
    const cg = this.circuitGroups();
    const ng = this.numlineGroups();
    for (const [id, e] of this.entries) {
      if (e.kind === 'numline') {
        const list = ng.get(id);
        if (!list || this.numlineKey(list) !== e.key) { this.removeEntry(id); changed = true; }
        continue;
      }
      if (e.kind === 'circuit') {
        const list = cg.get(id);
        if (!list || this.circuitKey(list) !== e.key) { this.removeEntry(id); changed = true; }
        continue;
      }
      if (e.kind === 'doodle') {
        const list = dg.get(id);
        if (!list || this.doodleKey(list) !== e.key) { this.removeEntry(id); changed = true; }
        continue;
      }
      const s = byId.get(id);
      if (!s || this.keyOf(s) !== e.key) { this.removeEntry(id); changed = true; }
    }
    const fresh = live.filter((s) => !this.entries.has(s.id));
    const map = this.mapper();
    const now = performance.now();
    const made = [];
    for (const [id, list] of dg) {
      if (this.entries.has(id)) continue;
      const e = this.buildDoodle(id, list, map);
      if (!e) continue;
      e.born = now;
      this.entries.set(id, e);
      if (e.body) Composite.add(this.engine.world, e.body);
      changed = true;
      if (e.body) this.hold(e, now);
    }
    for (const [id, list] of ng) {
      if (this.entries.has(id)) continue;
      const e = this.buildNumlineEntry(id, list, map);
      if (!e) continue;
      e.born = now;
      this.entries.set(id, e);
      changed = true;
    }
    for (const [id, list] of cg) {
      if (this.entries.has(id)) continue;
      const e = this.buildCircuitEntry(id, list, map);
      e.born = now;
      this.entries.set(id, e);
      changed = true;
    }
    for (const s of fresh) {
      const e = this.build(s, map);
      if (!e) continue;
      e.born = now;
      this.entries.set(s.id, e);
      if (!TOY && e.body && !e.body.isStatic) this.M.Body.setStatic(e.body, true);
      if (e.body) Composite.add(this.engine.world, e.body);
      made.push(e);
    }
    if (made.length) {
      changed = true;
      for (const e of this.entries.values()) if (e.body && !e.static && !e.node && now - e.born < HOLD_MS * 2) this.hold(e, now);
      this.connect(made.filter((e) => e.body && e.kind !== 'doodle'));
    }
    if (changed) this.classify();
    this.P.dirty();
  }
  removeEntry(id) {
    const e = this.entries.get(id);
    if (!e) return;
    if (e.kind === 'numline') { this.numlineState = this.numlineState || new Map(); this.numlineState.set(id, e.st); }
    const { Composite } = this.M;
    for (const c of e.cons) {
      Composite.remove(this.engine.world, c);
      for (const o of this.entries.values()) o.cons = o.cons.filter((x) => x !== c);
    }
    if (e.body) Composite.remove(this.engine.world, e.body);
    if (this.grabbed && e.body && this.grabbed.body === e.body) this.release();
    this.entries.delete(id);
  }
  reset() {
    for (const id of [...this.entries.keys()]) this.removeEntry(id);
    this.links = [];
    this.needRecon = true;
    this.P.dirty();
  }

  // ---------- building ----------
  build(s, map) {
    const { Bodies, Body, Vertices } = this.M;
    const pts = s.pts.map(map);
    const color = s.color || '#ffffff';
    const base = { key: this.keyOf(s), color, cons: [], strokeId: s.id, src: bbox(s.pts) };
    if (s.living === 'arrow') {
      // shaft from tail to tip
      let shaft = s.arrowTip != null ? pts.slice(0, s.arrowTip + 1) : pts.slice();
      if (s.arrowHead === 'start') shaft.reverse();
      const sh = s.arrowTip != null ? s.pts.slice(0, s.arrowTip + 1) : s.pts.slice();
      if (s.arrowHead === 'start') sh.reverse();
      shaft = rdp(shaft, 1.5);
      return { ...base, kind: 'arrow', body: null, static: true, shaft, tailN: sh[0], tipN: sh[sh.length - 1] };
    }
    const b = bbox(pts);
    const size = Math.max(b.w, b.h);
    const opt = { friction: 0.35, frictionStatic: 0.6, frictionAir: 0.004, restitution: 0.2, density: 0.0012, slop: 0.04 };
    const closed = dist(pts[0], pts[pts.length - 1]) < Math.max(12, size * 0.2);
    let body, kind = s.shape || (closed ? 'blob' : 'curve');
    if (kind === 'circle') {
      body = Bodies.circle(b.cx, b.cy, Math.max(6, (b.w + b.h) / 4), { ...opt, restitution: 0.45, friction: 0.6 });
    } else if (kind === 'rectangle' || kind === 'square') {
      // a tilted box keeps its tilt: sides and angle from its corners
      const v = rdp(pts, 2);
      if (v.length >= 4 && Math.abs(Math.atan2(v[1][1] - v[0][1], v[1][0] - v[0][0])) % (Math.PI / 2) > 0.05) {
        const ang = Math.atan2(v[1][1] - v[0][1], v[1][0] - v[0][0]);
        body = Bodies.rectangle(b.cx, b.cy, Math.max(8, dist(v[0], v[1])), Math.max(8, dist(v[1], v[2])), { ...opt, angle: ang });
      } else body = Bodies.rectangle(b.cx, b.cy, Math.max(8, b.w), Math.max(8, b.h), opt);
    } else if (kind === 'line') {
      const a = pts[0], z = pts[pts.length - 1];
      const len = Math.max(8, dist(a, z));
      body = Bodies.rectangle((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, len, 5, { isStatic: true, friction: 0.5, angle: Math.atan2(z[1] - a[1], z[0] - a[0]) });
    } else if (kind === 'curve') {
      const simp = rdp(pts, 3);
      const parts = [];
      for (let i = 0; i < simp.length - 1; i++) {
        const a = simp[i], z = simp[i + 1], len = dist(a, z);
        if (len < 1) continue;
        parts.push(Bodies.rectangle((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, len + 4, 5, { angle: Math.atan2(z[1] - a[1], z[0] - a[0]) }));
      }
      if (!parts.length) return null;
      body = parts.length === 1 ? parts[0] : Body.create({ parts });
      Body.setStatic(body, true);
      body.friction = 0.5;
      body._simp = simp;
    } else {
      const verts = Vertices.hull(pts.map(([x, y]) => ({ x, y })));
      if (verts.length < 3 || Math.abs(Vertices.area(verts)) < 30) return null;
      const c = Vertices.centre(verts);
      body = Bodies.fromVertices(c.x, c.y, [verts], opt);
      if (!body) return null;
      const vb = bbox(verts.map((v) => [v.x, v.y]));
      Body.translate(body, { x: vb.minX - body.bounds.min.x, y: vb.minY - body.bounds.min.y });
    }
    body.label = 'living';
    return { ...base, kind, body, static: body.isStatic, home: { x: body.position.x, y: body.position.y, a: body.angle } };
  }

  buildDoodle(id, list, map) {
    const { Bodies, Body } = this.M;
    const lead = list.find((x) => x.doodle);
    const dk = lead.doodle.kind;
    const pts = list.flatMap((x) => x.pts.map(map));
    const b = bbox(pts);
    const w = Math.max(20, b.w), h = Math.max(20, b.h);
    const qd = dk.startsWith('qd:') ? sketchInfo(dk.slice(3)) : null;
    const kind = qd ? SKETCH_BODY[qd.beh] || null : DOODLE_BODY[dk];
    let body = null;
    const opt = { friction: 0.6, frictionAir: 0.01, restitution: 0.1, density: 0.0015 };
    const S = Math.max(w, h);
    if (qd && kind) {
      // things recognised from Quick, Draw!: a body the size of the polished picture
      if (kind === 'walker') { body = Bodies.rectangle(b.cx, b.cy, S * 0.72, S * 0.66, { ...opt, friction: 0.05, frictionStatic: 0, chamfer: { radius: S * 0.12 } }); Body.setInertia(body, Infinity); body.sleepThreshold = Infinity; }
      else if (kind === 'ball') body = Bodies.circle(b.cx, b.cy, S * 0.42, { ...opt, restitution: 0.7, friction: 0.3 });
      else if (kind === 'prop') body = Bodies.rectangle(b.cx, b.cy, S * 0.7, S * 0.66, { ...opt, chamfer: { radius: S * 0.1 } });
      else if (kind === 'block') { body = Bodies.rectangle(b.cx, b.cy, S * 0.62, S * 0.82, opt); Body.setInertia(body, Infinity); }
    } else if (kind === 'walker') {
      body = Bodies.rectangle(b.cx, b.cy, Math.max(10, h * 0.22), h, { ...opt, friction: 0.05, frictionStatic: 0 });
      Body.setInertia(body, Infinity);
      body.sleepThreshold = Infinity;
    } else if (kind === 'ball') {
      body = Bodies.circle(b.cx, b.cy, Math.min(w, h) / 2, { ...opt, restitution: 0.75, friction: 0.3 });
    } else if (kind === 'block') {
      body = Bodies.rectangle(b.cx, b.cy, w * (dk === 'house' ? 0.8 : dk === 'tree' ? 0.4 : 0.3), h, opt);
      Body.setInertia(body, Infinity);
    }
    if (body) body.label = 'doodle';
    return {
      kind: 'doodle', dk, key: this.doodleKey(list), color: '#ffffff', cons: [], strokeId: lead.id, body,
      static: !body, w, h, x: b.cx, y: b.cy, src: bbox(list.flatMap((x) => x.pts)),
      home: body ? { x: body.position.x, y: body.position.y, a: 0 } : { x: b.cx, y: b.cy, a: 0 },
      st: { dir: Math.random() < 0.5 ? -1 : 1, phase: 0, walking: false, waving: false, timer: 2 + Math.random() * 3, stuck: 0, seed: Math.random() * 100 },
      beh: qd ? qd.beh : null,
    };
  }
  // the little person walks, turns at walls, stops now and then to wave
  liveDoodles(dtMs) {
    const { Body } = this.M;
    const bnd = this.bounds();
    for (const e of this.entries.values()) {
      const mover = e.dk === 'person' || ['walk', 'hop', 'slither', 'drive'].includes(e.beh);
      if (e.kind !== 'doodle' || !e.body || !mover) continue;
      const B = e.body, st = e.st;
      st.grabbed = !!(this.grabbed && this.grabbed.body === B);
      if (e.held || st.grabbed) { st.walking = false; continue; }
      const onGround = Math.abs(B.velocity.y) < 0.4;
      st.timer -= dtMs / 1000;
      if (st.timer <= 0) {
        if (st.walking && e.beh === 'drive') { st.timer = 2 + Math.random() * 3; if (Math.random() < 0.3) st.dir *= -1; }
        else if (st.walking) { st.walking = false; st.waving = Math.random() < 0.6; st.timer = 1.2 + Math.random() * 1.5; }
        else { st.walking = true; st.waving = false; if (Math.random() < 0.35) st.dir *= -1; st.timer = 3 + Math.random() * 4; }
      }
      const half = e.beh ? Math.max(e.w, e.h) * 0.4 : e.h * 0.25;
      if (B.position.x - half < bnd.x0 + 6) st.dir = 1;
      if (B.position.x + half > bnd.x1 - 6) st.dir = -1;
      if (st.walking && onGround) {
        const S = Math.max(e.w, e.h);
        const speed = e.beh === 'drive' ? Math.max(1.6, S * 0.03) : e.beh === 'slither' ? Math.max(0.4, S * 0.006) : e.beh ? Math.max(0.6, S * 0.012) : Math.max(0.6, e.h * 0.012);
        // hoppers jump along
        if (e.beh === 'hop' && Math.abs(B.velocity.y) < 0.2) { st.hopT = (st.hopT || 0) + dtMs; if (st.hopT > 650) { st.hopT = 0; Body.setVelocity(B, { x: st.dir * speed * 2.2, y: -Math.sqrt(S) * 0.75 }); } st.phase += dtMs * 0.004; continue; }
        if (Math.abs(B.velocity.x) < speed * 0.2) { st.stuck += dtMs; if (st.stuck > 600) { st.dir *= -1; st.stuck = 0; } } else st.stuck = 0;
        Body.setVelocity(B, { x: st.dir * speed, y: B.velocity.y });
        st.phase += Math.abs(B.velocity.x) * dtMs * 0.012;
      }
    }
  }
  // things without a physics body: fish swim and birds fly across, feathers drift down, balloons rise
  floatPos(e, t) {
    const bnd = { ...this.bounds() }, st = e.st, S = Math.max(e.w, e.h);
    const R = this.cardReserve() / this.P.view.s;
    if (R) bnd.x1 -= R; // swim and fly beside the picture cards, not behind them
    const span = Math.max(20, Math.min((bnd.x1 - bnd.x0) * 0.32, Math.min(e.x - bnd.x0, bnd.x1 - e.x) - S * 0.5 + (R ? 0 : (bnd.x1 - bnd.x0) * 0.15)));
    const k = t + st.seed;
    switch (e.beh) {
      case 'swim': case 'fly': {
        const sp = e.beh === 'fly' ? 0.45 : 0.3;
        const x = e.x + Math.sin(k * sp) * span;
        st.dir = Math.cos(k * sp) > 0 ? 1 : -1;
        return [x, e.y + Math.sin(k * (e.beh === 'fly' ? 1.7 : 1.1)) * S * 0.18];
      }
      case 'drift': case 'fall': {
        if (e.beh === 'fall') return [e.x, e.y];
        const fallH = Math.max(10, bnd.y1 - S * 0.5 - e.y);
        const p = (k * 18) % (fallH + 60);
        return [e.x + Math.sin(k * 1.3) * S * 0.6, e.y + Math.min(fallH, p)];
      }
      case 'rise': {
        const up = Math.max(10, e.y - bnd.y0 - S * 0.6);
        return [e.x + Math.sin(k * 0.8) * S * 0.3, e.y - ((k * 14) % up)];
      }
      case 'spin': return [e.x + Math.sin(k * 0.5) * S * 0.6, e.y];
      default: return [e.x, e.y + Math.sin(k * 1.2) * 3];
    }
  }
  hold(e, now) {
    if (!TOY) return;
    if (e.held) { e.holdUntil = now + HOLD_MS; return; }
    if (!e.body || e.body.isStatic) return;
    e.held = true;
    e.holdUntil = now + HOLD_MS;
    this.M.Body.setStatic(e.body, true);
  }
  releaseHolds(now) {
    if (!TOY) return;
    const { Body, Sleeping } = this.M;
    const held = this.bodies().filter((e) => e.held);
    if (!held.length || held.some((e) => e.holdUntil > now)) return;
    for (const e of held) {
      e.held = false;
      if (e.node) continue;
      Body.setStatic(e.body, false);
      Sleeping.set(e.body, false);
      if (e.launch) { Body.setVelocity(e.body, e.launch); e.trail = []; }
    }
  }

  // arrows decide what things are: diagram nodes, launched objects, or plain arrows
  classify() {
    const { Body, Sleeping } = this.M;
    const arrows = [...this.entries.values()].filter((e) => e.kind === 'arrow');
    const shapes = this.bodies().filter((e) => CLOSED.has(e.kind));
    const pad = 14 / Math.max(0.3, this.N.view.s);
    const at = (p) => shapes.find((e) => p[0] > e.src.minX - pad && p[0] < e.src.maxX + pad && p[1] > e.src.minY - pad && p[1] < e.src.maxY + pad);
    const nodes = new Set();
    this.links = [];
    for (const e of shapes) delete e.launch;
    for (const a of arrows) {
      const from = at(a.tailN), to = at(a.tipN);
      a.role = 'plain';
      if (from && to && from !== to) { a.role = 'link'; this.links.push({ arrow: a, from, to }); nodes.add(from); nodes.add(to); }
      else if (TOY && from && !to) {
        a.role = 'launch';
        const [t0, t1] = [a.shaft[0], a.shaft[a.shaft.length - 1]];
        from.launch = { x: (t1[0] - t0[0]) * LAUNCH, y: (t1[1] - t0[1]) * LAUNCH };
        a.target = from;
      }
    }
    for (const e of shapes) {
      const was = !!e.node;
      e.node = nodes.has(e);
      if (e.node && !was) {
        // diagrams stand still where they were drawn
        Body.setStatic(e.body, true);
        Body.setPosition(e.body, { x: e.home.x, y: e.home.y });
        Body.setAngle(e.body, e.home.a);
        e.held = false;
      } else if (TOY && !e.node && was) {
        Body.setStatic(e.body, false);
        Sleeping.set(e.body, false);
      }
    }
    // a new launch arrow on something already resting: send it back and launch it again
    if (TOY) for (const e of shapes) if (e.launch && !e.held && !e.node && !e.launched) {
      Body.setStatic(e.body, true);
      Body.setPosition(e.body, { x: e.home.x, y: e.home.y });
      Body.setAngle(e.body, e.home.a);
      Body.setVelocity(e.body, { x: 0, y: 0 });
      e.held = true; e.holdUntil = performance.now() + 500;
    }
    for (const e of shapes) e.launched = !!e.launch;
  }

  // wheels on axles, welded shapes, pins to fixed lines
  connect(made) {
    const { Constraint, Composite, Vertices, Body } = this.M;
    const all = this.bodies();
    const touching = (a, b, slack) => {
      const A = a.body.bounds, B = b.body.bounds;
      return A.min.x - slack < B.max.x && B.min.x - slack < A.max.x && A.min.y - slack < B.max.y && B.min.y - slack < A.max.y;
    };
    const link = (a, b, ptWorld) => {
      const mk = (body) => {
        if (!body) return { x: ptWorld.x, y: ptWorld.y };
        const dx = ptWorld.x - body.position.x, dy = ptWorld.y - body.position.y;
        const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
        return { x: dx * c - dy * s, y: dx * s + dy * c };
      };
      const con = Constraint.create({ bodyA: a.body, pointA: mk(a.body), bodyB: b ? b.body : undefined, pointB: mk(b ? b.body : null), length: 0, stiffness: 1, damping: 0.1 });
      con._axle = true;
      Composite.add(this.engine.world, con);
      a.cons.push(con);
      if (b) b.cons.push(con);
      return con;
    };
    const sameGroup = (a, b) => {
      const g = a.body.collisionFilter.group < 0 ? a.body.collisionFilter.group : b.body.collisionFilter.group < 0 ? b.body.collisionFilter.group : Body.nextGroup(true);
      a.body.collisionFilter.group = g; b.body.collisionFilter.group = g;
    };
    for (const e of made) {
      for (const o of all) {
        if (o === e || !touching(e, o, 4)) continue;
        if (e.cons.some((c) => c.bodyA === o.body || c.bodyB === o.body)) continue;
        const circle = e.kind === 'circle' ? e : o.kind === 'circle' ? o : null;
        const other = circle === e ? o : e;
        if (circle && other.kind !== 'circle') {
          const c = circle.body.position, r = circle.body.circleRadius;
          const verts = other.body.parts.length > 1 ? other.body.parts.slice(1).flatMap((p) => p.vertices) : other.body.vertices;
          const inside = other.body.parts.length > 1 ? false : Vertices.contains(other.body.vertices, c);
          let near = Infinity;
          for (let i = 0; i < verts.length; i++) { const a = verts[i], z = verts[(i + 1) % verts.length]; near = Math.min(near, pointSegDist([c.x, c.y], [a.x, a.y], [z.x, z.y])); }
          if (inside || near < r * 0.75) {
            if (other.static) link(circle, null, { x: c.x, y: c.y });
            else { link(other, circle, { x: c.x, y: c.y }); sameGroup(other, circle); }
            circle.axle = true;
          }
          continue;
        }
        if (!e.static && !o.static && e.kind !== 'circle' && o.kind !== 'circle' && Math.min(e.body.area, o.body.area) > 60) {
          const A = e.body.bounds, B = o.body.bounds;
          const ix0 = Math.max(A.min.x, B.min.x), ix1 = Math.min(A.max.x, B.max.x), iy0 = Math.max(A.min.y, B.min.y), iy1 = Math.min(A.max.y, B.max.y);
          if (ix1 - ix0 < 3 && iy1 - iy0 < 3) continue;
          const cx = (ix0 + ix1) / 2, cy = (iy0 + iy1) / 2, hx = Math.max(6, (ix1 - ix0) / 2), hy = Math.max(6, (iy1 - iy0) / 2);
          const horiz = hx >= hy;
          link(e, o, horiz ? { x: cx - hx, y: cy } : { x: cx, y: cy - hy });
          link(e, o, horiz ? { x: cx + hx, y: cy } : { x: cx, y: cy + hy });
          for (const c of e.cons.slice(-2)) c._axle = false;
          sameGroup(e, o);
        }
      }
    }
  }

  // ---------- simulation ----------
  step(now) {
    if (!this.enabled()) return;
    const sig = [this.P.W, this.P.H, this.N.W, this.N.H, this.cardReserve()].map(Math.round).join(',');
    if (sig !== this.sizeSig) {
      const had = this.sizeSig;
      this.sizeSig = sig;
      if (had && this.entries.size) { for (const id of [...this.entries.keys()]) this.removeEntry(id); this.needRecon = true; }
    }
    if (this.needRecon) this.reconcile();
    this.ensureWalls();
    this.releaseHolds(now);
    const { Engine } = this.M;
    if (!this.lastStep) this.lastStep = now;
    const dt = Math.min(100, now - this.lastStep);
    this.lastStep = now;
    if (this.paused) return;
    this.acc += dt;
    let n = 0;
    while (this.acc >= 1000 / 60 && n < 4) { this.liveDoodles(1000 / 60); Engine.update(this.engine, 1000 / 60); this.acc -= 1000 / 60; n++; }
    if (n === 4) this.acc = 0;
    // trails of launched things
    for (const e of this.bodies()) if (e.trail && !e.body.isSleeping && !e.body.isStatic) {
      const p = e.body.position, last = e.trail[e.trail.length - 1];
      if (!last || Math.hypot(p.x - last[0], p.y - last[1]) > 6) e.trail.push([p.x, p.y]);
      if (e.trail.length > 400) e.trail.shift();
    }
  }
  active() {
    if (!this.enabled()) return false;
    if (this.grabbed || this.ghostFade.size || this.lastGhosts.size) return true;
    if (this.paused) return false;
    if (this.links.length) return true; // flowing diagram arrows
    for (const e of this.entries.values()) if (e.kind === 'doodle' || e.kind === 'numline') return true; // suns shine, frogs hop
    for (const e of this.entries.values()) if (e.kind === 'circuit' && (e.model.status !== 'open' || performance.now() - e.born < 600)) return true; // current flows
    for (const e of this.bodies()) if (e.held || (!e.body.isStatic && !e.body.isSleeping)) return true;
    return false;
  }

  // ---------- grabbing on the playground ----------
  grab(wx, wy) {
    if (!this.enabled() || this.paused) return false;
    // tapping a circuit wire opens a switch there; tapping the switch closes it
    const tol = 14 / this.P.view.s;
    // tapping a number line sends the frog hopping there
    for (const e of this.entries.values()) if (e.kind === 'numline') {
      const k = numberLineHit(e.model, [wx, wy], tol);
      if (k == null) continue;
      const t = performance.now() / 1000;
      const from = frogAt(e.model, e.st, t);
      if (from !== k) e.st.tap = { from, to: k, t0: t, above: 1 };
      this.P.dirty();
      return true;
    }
    for (const e of this.entries.values()) if (e.kind === 'circuit') {
      const h = circuitHit(e.model, [wx, wy], tol);
      if (!h) continue;
      if (h.kind === 'switch') e.switches.splice(e.switches.indexOf(h.at), 1);
      else e.switches.push(h.at);
      const inv = this.mapper().inv;
      this.circuitSwitches.set(e.gid, e.switches.map(inv));
      e.model = buildCircuit(e.items, e.reach, e.switches);
      this.P.dirty();
      return true;
    }
    if (!TOY) return false;
    const { Query, Constraint, Composite, Sleeping, Body } = this.M;
    const cands = this.bodies().filter((e) => !e.node && (!e.body.isStatic || e.held));
    const hit = Query.point(cands.map((e) => e.body), { x: wx, y: wy })[0];
    if (!hit) return false;
    const body = hit.parent || hit;
    const ent = cands.find((e) => e.body === body);
    if (ent && ent.held) { ent.held = false; Body.setStatic(body, false); }
    const dx = wx - body.position.x, dy = wy - body.position.y, c = Math.cos(-body.angle), s = Math.sin(-body.angle);
    const con = Constraint.create({ pointA: { x: wx, y: wy }, bodyB: body, pointB: { x: dx * c - dy * s, y: dx * s + dy * c }, stiffness: 0.12, damping: 0.08, length: 0 });
    Composite.add(this.engine.world, con);
    Sleeping.set(body, false);
    this.grabbed = { con, body };
    this.P.dirty();
    return true;
  }
  drag(wx, wy) {
    if (!this.grabbed) return;
    this.grabbed.con.pointA = { x: wx, y: wy };
    this.M.Sleeping.set(this.grabbed.body, false);
    this.P.dirty();
  }
  release() {
    if (!this.grabbed) return;
    this.M.Composite.remove(this.engine.world, this.grabbed.con);
    this.grabbed = null;
    this.P.dirty();
  }

  setGravity(g) {
    this.gravity = g;
    this.engine.gravity.y = GRAVITY[g];
    for (const e of this.bodies()) if (!e.body.isStatic) this.M.Sleeping.set(e.body, false);
    this.P.dirty();
  }
  nudgeAll() {
    for (const e of this.bodies()) if (!e.body.isStatic) {
      this.M.Sleeping.set(e.body, false);
      this.M.Body.setVelocity(e.body, { x: (Math.random() - 0.5) * 6, y: -3 - Math.random() * 4 });
      this.M.Body.setAngularVelocity(e.body, (Math.random() - 0.5) * 0.2);
    }
    this.P.dirty();
  }

  // ---------- drawing ----------
  draw(ctx) {
    if (!this.enabled()) return;
    const P = this.P;
    const now = performance.now();
    this.drawGhosts(ctx, now);
    if (!this.entries.size) { this.syncBar(); return; }
    const map = this.mapper();
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const s = P.view.s;
    if (TOY && this.bodies().some((e) => !e.node)) {
      const [, fy] = P.toScreen(0, this.floorY);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.setLineDash([2, 6]);
      ctx.beginPath(); ctx.moveTo(14, fy + 0.5); ctx.lineTo(P.W - 14, fy + 0.5); ctx.stroke(); ctx.setLineDash([]);
    }
    // trails
    for (const e of this.bodies()) if (e.trail && e.trail.length > 1) {
      ctx.strokeStyle = hexA(e.color, 0.5); ctx.lineWidth = 1.5; ctx.setLineDash([2, 5]);
      ctx.beginPath();
      e.trail.forEach((p, i) => { const [X, Y] = P.toScreen(p[0], p[1]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    // arrows (under the shapes so the heads meet the edges cleanly)
    for (const e of this.entries.values()) if (e.kind === 'numline') drawNumberLine(ctx, e.model, (x, y) => P.toScreen(x, y), s, now, e.born, e.st);
    for (const e of this.entries.values()) if (e.kind === 'circuit') drawCircuit(ctx, e.model, (x, y) => P.toScreen(x, y), s, now, e.born);
    for (const e of this.entries.values()) if (e.kind === 'arrow' && (TOY || e.role === 'link')) this.drawArrow(ctx, e, now);
    // doodles: sky things first, then the rest
    const ds = [...this.entries.values()].filter((e) => e.kind === 'doodle').sort((a, b) => (a.body ? 1 : 0) - (b.body ? 1 : 0));
    for (const e of ds) {
      const grow = easeOut((now - e.born) / 500);
      let x, y;
      if (e.body) { x = e.body.position.x; y = e.body.position.y; }
      else if (e.beh) [x, y] = this.floatPos(e, now / 1000);
      else { x = e.x + (e.dk === 'cloud' ? Math.sin(now / 4000 + e.x) * 30 : 0); y = e.y + (e.dk === 'heart' || e.dk === 'star' ? Math.sin(now / 900 + e.x) * 4 : 0); }
      const [X, Y] = P.toScreen(x, y);
      ctx.save();
      ctx.globalAlpha = grow;
      ctx.translate(X, Y); ctx.scale(0.85 + 0.15 * grow, 0.85 + 0.15 * grow); ctx.translate(-X, -Y);
      if (e.beh) drawSketchThing(ctx, e.dk.slice(3), X, Y, e.w * s, e.h * s, now / 1000, e.st);
      else drawDoodle(ctx, e.dk, X, Y, e.w * s, e.h * s, now / 1000, e.st);
      ctx.restore();
    }
    for (const e of this.bodies()) {
      if (e.kind === 'doodle' || (!TOY && !e.node)) continue;
      const B = e.body;
      const grow = easeOut((now - e.born) / 380);
      ctx.globalAlpha = 0.35 + 0.65 * grow;
      ctx.strokeStyle = e.color;
      let glow = 0;
      if (e.node) for (const l of this.links) if (l.to === e) glow = Math.max(glow, this.arrivalGlow(l, now));
      ctx.fillStyle = hexA(e.color, e.static && !e.node ? 0 : 0.13 + 0.25 * glow);
      ctx.lineWidth = (e.static && !e.node ? 3 : 2) * Math.max(0.6, s);
      if (e.held) { ctx.setLineDash([5, 4]); ctx.lineDashOffset = -now / 40; }
      if (e.kind === 'circle') {
        const [X, Y] = P.toScreen(B.position.x, B.position.y), r = B.circleRadius * s;
        ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (!e.node) { ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + Math.cos(B.angle) * r, Y + Math.sin(B.angle) * r); ctx.stroke(); }
      } else if (e.kind === 'curve' && B.parts.length > 1) {
        ctx.beginPath();
        B._simp.forEach((p, i) => { const [X, Y] = P.toScreen(p[0], p[1]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
        ctx.stroke();
      } else {
        const parts = B.parts.length > 1 ? B.parts.slice(1) : [B];
        for (const part of parts) {
          ctx.beginPath();
          part.vertices.forEach((v, i) => { const [X, Y] = P.toScreen(v.x, v.y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      if (CLOSED.has(e.kind)) this.drawLabels(ctx, e, map);
      ctx.globalAlpha = 1;
    }
    // axles
    for (const e of this.bodies()) for (const c of e.cons) {
      if (!c._axle) continue;
      const p = c.bodyB ? this.M.Constraint.pointBWorld(c) : c.pointB;
      const [X, Y] = P.toScreen(p.x, p.y);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(X, Y, 3.2, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (this.grabbed) {
      const c = this.grabbed.con, a = c.pointA, b = this.M.Constraint.pointBWorld(c);
      const [ax, ay] = P.toScreen(a.x, a.y), [bx, by] = P.toScreen(b.x, b.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(bx, by, 4, 0, 7); ctx.fill();
    }
    ctx.restore();
    this.syncBar();
  }

  drawArrow(ctx, e, now) {
    const P = this.P;
    const pts = e.shaft.map((p) => P.toScreen(p[0], p[1]));
    if (pts.length < 2) return;
    const launch = e.role === 'launch';
    const t = e.target;
    const fade = launch && t && t.trail && t.trail.length > 3 ? 0.3 : 1;
    ctx.globalAlpha = fade * easeOut((now - e.born) / 380);
    ctx.strokeStyle = e.color; ctx.fillStyle = e.color;
    ctx.lineWidth = 2 * Math.max(0.6, P.view.s);
    if (launch) ctx.setLineDash([7, 5]);
    ctx.beginPath();
    pts.forEach(([X, Y], i) => (i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y)));
    ctx.stroke();
    ctx.setLineDash([]);
    // head
    const [tx, ty] = pts[pts.length - 1];
    let j = pts.length - 2;
    while (j > 0 && Math.hypot(tx - pts[j][0], ty - pts[j][1]) < 10) j--;
    const ang = Math.atan2(ty - pts[j][1], tx - pts[j][0]), L = 11;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - L * Math.cos(ang - 0.42), ty - L * Math.sin(ang - 0.42));
    ctx.lineTo(tx - L * Math.cos(ang + 0.42), ty - L * Math.sin(ang + 0.42));
    ctx.closePath(); ctx.fill();
    if (launch) {
      ctx.font = 'italic 15px "Times New Roman", serif';
      ctx.fillText('v', tx + 6, ty - 6);
    }
    // flowing dots along diagram links
    if (e.role === 'link' && !this.paused) {
      const segs = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
      const gap = 34, speed = 70;
      const off = ((now / 1000) * speed) % gap;
      for (let d = off; d < total - 12; d += gap) {
        let rem = d, i = 0;
        while (i < segs.length - 1 && rem > segs[i]) { rem -= segs[i]; i++; }
        const f = segs[i] ? rem / segs[i] : 0;
        const X = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, Y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
        ctx.beginPath(); ctx.arc(X, Y, 3.4, 0, 7);
        ctx.fillStyle = '#ffd23f'; ctx.fill();
      }
      e._len = total;
    }
    ctx.globalAlpha = 1;
  }
  // a soft pulse on a node each time a dot arrives
  arrivalGlow(l, now) {
    const gap = 34, speed = 70, total = l.arrow._len || 0;
    if (!total) return 0;
    const phase = (((now / 1000) * speed - (total - 12)) % gap + gap) % gap;
    return Math.max(0, 1 - phase / 14) * 0.6;
  }

  // writing inside a shape (in the notes) is its label and moves with it
  drawLabels(ctx, e, map) {
    const N = this.N, P = this.P, B = e.body;
    const b = e.src, inset = Math.min(b.w, b.h) * 0.04;
    const inside = (x, y) => x > b.minX + inset && x < b.maxX - inset && y > b.minY + inset && y < b.maxY - inset;
    const dx = B.position.x - e.home.x, dy = B.position.y - e.home.y, da = B.angle - e.home.a;
    const c = Math.cos(da), sn = Math.sin(da);
    const place = (p) => {
      const q = map(p);
      const rx = q[0] - e.home.x, ry = q[1] - e.home.y;
      return P.toScreen(e.home.x + dx + rx * c - ry * sn, e.home.y + dy + rx * sn + ry * c);
    };
    let any = false;
    // a read word is one label: all of it inside the shape, or none of it
    const ok = (o) => { const ob = bbox(o.pts); return inside(ob.cx, ob.cy) && Math.max(ob.w, ob.h) <= Math.max(b.w, b.h) * 0.9; };
    const grpOut = new Set();
    for (const o of N.objects) if (o.type === 'stroke' && o.grp && !o.living && !ok(o)) grpOut.add(o.grp);
    for (const o of N.objects) {
      if (o.type === 'stroke' && !o.living && !o.hl) {
        if (!ok(o) || (o.grp && grpOut.has(o.grp))) continue;
        if (!any) { ctx.save(); any = true; }
        ctx.strokeStyle = o.color || '#ffffff';
        ctx.lineWidth = Math.max(1.2, (o.width || 2) * map.k * P.view.s);
        ctx.beginPath();
        o.pts.forEach((p, i) => { const [X, Y] = place(p); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
        ctx.stroke();
      } else if (o.type === 'text' && o.text && !o._editing) {
        const lines = o.text.split('\n');
        const w = lines.reduce((m, l) => Math.max(m, l.length), 0) * o.size * 0.55, h = o.size * 1.25 * lines.length;
        if (!inside(o.x + w / 2, o.y + h / 2)) continue;
        if (!any) { ctx.save(); any = true; }
        const [X, Y] = place([o.x, o.y]);
        ctx.save();
        ctx.translate(X, Y); ctx.rotate(da);
        ctx.fillStyle = o.color || '#ffffff';
        ctx.font = `${o.size * map.k * P.view.s}px "Segoe UI", system-ui, sans-serif`;
        ctx.textBaseline = 'top';
        lines.forEach((l, i) => ctx.fillText(l, 0, i * o.size * 1.25 * map.k * P.view.s));
        ctx.restore();
      }
    }
    if (any) ctx.restore();
  }

  // strokes still being drawn / waiting to be recognized show up on the left right away
  drawGhosts(ctx, now) {
    if (!TOY) return;
    const N = this.N, P = this.P;
    const map = this.mapper();
    const cur = new Map();
    const delay = (this.app.settings.delay || 1100) + 1600;
    if (N.live && N.live.pts.length > 1 && !N.live.hl) cur.set(N.live.id, { pts: N.live.pts, color: N.live.color });
    for (const p of N.pending || []) {
      if (now - p.t > delay) continue;
      const s = N.find(p.id);
      if (s && s.type === 'stroke' && !s.living) cur.set(s.id, { pts: s.pts, color: s.color });
    }
    for (const [id, g] of this.lastGhosts) {
      if (cur.has(id) || this.entries.has(id)) continue;
      const s = N.find(id);
      if (s && s.living) continue;
      this.ghostFade.set(id, { pts: g.pts.map(map), color: g.color, t: now });
    }
    this.lastGhosts = cur;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const stroke = (pts, color, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, 2 * map.k * P.view.s);
      ctx.beginPath();
      pts.forEach((p, i) => { const [X, Y] = P.toScreen(p[0], p[1]); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.stroke();
    };
    for (const g of cur.values()) stroke(g.pts.map(map), g.color, 0.55);
    for (const [id, g] of this.ghostFade) {
      const a = 1 - (now - g.t) / 500;
      if (a <= 0) { this.ghostFade.delete(id); continue; }
      stroke(g.pts, g.color, 0.55 * a);
    }
    ctx.restore();
  }

  // ---------- little control pill (pause / nudge / gravity / reset) ----------
  syncBar() {
    const P = this.P;
    let bar = P.el.querySelector('.livebar');
    const show = TOY && this.enabled() && this.entries.size > 0;
    if (!show) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'livebar';
      bar.innerHTML = '<span class="lt">Living drawings</span><button data-l="pause" title="Pause / play">⏸</button><button data-l="shake" title="Give everything a nudge">〰</button><button data-l="grav" title="Gravity: Earth / Moon / Space"></button><button data-l="reset" title="Put everything back where it was drawn">⟲</button>';
      bar.addEventListener('pointerdown', (e) => e.stopPropagation());
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-l]');
        if (!b) return;
        const a = b.dataset.l;
        if (a === 'pause') { this.paused = !this.paused; this.lastStep = 0; }
        if (a === 'reset') this.reset();
        if (a === 'shake') this.nudgeAll();
        if (a === 'grav') { const order = ['earth', 'moon', 'space']; this.setGravity(order[(order.indexOf(this.gravity) + 1) % 3]); }
        this.renderBar(bar);
        P.dirty();
      });
      P.el.appendChild(bar);
    }
    bar.hidden = false;
    this.renderBar(bar);
  }
  renderBar(bar) {
    const p = bar.querySelector('[data-l="pause"]'), g = bar.querySelector('[data-l="grav"]');
    const pt = this.paused ? '▶' : '⏸';
    if (p.textContent !== pt) p.textContent = pt;
    const gt = GRAVITY_LABEL[this.gravity];
    if (g.textContent !== gt) g.textContent = gt;
  }
}

function hexA(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return `rgba(255,255,255,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
