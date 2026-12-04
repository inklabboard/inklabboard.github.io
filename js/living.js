// Living system: what you draw in your notes comes alive in the playground.
//   • while you draw, the strokes appear on the left as ghosts (board sync)
//   • closed shapes (circle, box, triangle, polygon, closed blob) become physical objects
//   • lines and open curves become fixed ramps / ground
//   • a circle drawn over another shape becomes a wheel on an axle; overlapping shapes weld
//   • grab anything on the left and throw it; erase or undo in the notes and it disappears
// Physics: Matter.js 0.20 (MIT), loaded from vendor/matter.min.js as window.Matter.

import { bbox, dist, rdp, pointSegDist, easeOut } from './util.js';

const GRAVITY = { earth: 1, moon: 0.165, space: 0 };
const GRAVITY_LABEL = { earth: '🌍 Earth', moon: '🌙 Moon', space: '🚀 Space' };
const HOLD_MS = 1400; // new drawings wait a moment so you can keep adding parts (wheels…)

export class Living {
  constructor(app) {
    this.app = app;
    this.M = window.Matter || null;
    this.entries = new Map(); // stroke id -> { key, body, color, kind, cons: [] }
    this.ghostFade = new Map(); // stroke id -> { pts, color, t }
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

  // ---------- notes → playground mapping (same relative place, scaled to fit) ----------
  mapper() {
    const N = this.N, P = this.P;
    const nTop = 40, nH = Math.max(100, N.H - 110);
    const top = 48, bot = 100, pH = Math.max(100, P.H - top - bot);
    const k = Math.min(P.W / Math.max(1, N.W), pH / nH);
    const ox = (P.W - N.W * k) / 2, oy = top + (pH - nH * k) / 2;
    return (p) => {
      const [X, Y] = N.toScreen(p[0], p[1]);
      return P.toWorld(ox + X * k, oy + (Y - nTop) * k);
    };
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
    // anything that ended up below the new floor goes back on top of it
    for (const e of this.entries.values()) if (e.body && !e.body.isStatic && e.body.position.y > b.y1) {
      this.M.Body.setPosition(e.body, { x: e.body.position.x, y: b.y1 - 40 });
    }
  }

  // ---------- which notes strokes are alive ----------
  eligible() {
    return this.N.objects.filter((o) => o.type === 'stroke' && o.living);
  }
  keyOf(s) {
    const a = s.pts[0], z = s.pts[s.pts.length - 1];
    return [s.pts.length, a[0].toFixed(1), a[1].toFixed(1), z[0].toFixed(1), z[1].toFixed(1), s.shape || '', s.color].join('|');
  }
  changed() { this.needRecon = true; this.P && this.P.dirty(); }

  reconcile() {
    this.needRecon = false;
    if (!this.enabled() || !this.P.W || !this.N.W) return;
    this.ensureWalls();
    const { Composite } = this.M;
    const live = this.eligible();
    const ids = new Set(live.map((s) => s.id));
    // removed or edited strokes
    for (const [id, e] of this.entries) {
      const s = live.find((x) => x.id === id);
      if (!ids.has(id) || (s && this.keyOf(s) !== e.key)) this.removeEntry(id);
    }
    // new ones, built together as one batch so their parts can connect
    const fresh = live.filter((s) => !this.entries.has(s.id));
    if (!fresh.length) return;
    const map = this.mapper();
    const now = performance.now();
    const made = [];
    for (const s of fresh) {
      const e = this.build(s, map);
      if (!e) continue;
      e.born = now;
      this.entries.set(s.id, e);
      Composite.add(this.engine.world, e.body);
      made.push(e);
    }
    // keep recent drawings (this batch and the one before) still for a moment
    for (const e of this.entries.values()) if (!e.static && now - e.born < HOLD_MS * 2) this.hold(e, now);
    this.connect(made);
    this.P.dirty();
  }
  removeEntry(id) {
    const e = this.entries.get(id);
    if (!e) return;
    const { Composite } = this.M;
    for (const c of e.cons) {
      Composite.remove(this.engine.world, c);
      for (const o of this.entries.values()) o.cons = o.cons.filter((x) => x !== c);
    }
    Composite.remove(this.engine.world, e.body);
    if (this.grabbed && this.grabbed.body === e.body) this.release();
    this.entries.delete(id);
  }
  reset() {
    for (const id of [...this.entries.keys()]) this.removeEntry(id);
    this.needRecon = true;
    this.P.dirty();
  }

  // ---------- building bodies ----------
  build(s, map) {
    const { Bodies, Body, Vertices } = this.M;
    const pts = s.pts.map(map);
    const b = bbox(pts);
    const size = Math.max(b.w, b.h);
    const color = s.color || '#ffffff';
    const opt = { friction: 0.35, frictionStatic: 0.6, frictionAir: 0.004, restitution: 0.2, density: 0.0012, slop: 0.04 };
    const closed = dist(pts[0], pts[pts.length - 1]) < Math.max(12, size * 0.2);
    let body, kind = s.shape || (closed ? 'blob' : 'curve');
    if (kind === 'circle') {
      body = Bodies.circle(b.cx, b.cy, Math.max(6, (b.w + b.h) / 4), { ...opt, restitution: 0.45, friction: 0.6 });
    } else if (kind === 'rectangle' || kind === 'square') {
      body = Bodies.rectangle(b.cx, b.cy, Math.max(8, b.w), Math.max(8, b.h), opt);
    } else if (kind === 'line') {
      const a = pts[0], z = pts[pts.length - 1];
      const len = Math.max(8, dist(a, z));
      body = Bodies.rectangle((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, len, 5, { isStatic: true, friction: 0.5, angle: Math.atan2(z[1] - a[1], z[0] - a[0]) });
    } else if (kind === 'curve') {
      // open freehand curve → fixed terrain made of short segments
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
      // triangle / quadrilateral / polygon / ellipse / closed blob → convex hull
      let verts = Vertices.hull(pts.map(([x, y]) => ({ x, y })));
      if (verts.length < 3 || Math.abs(Vertices.area(verts)) < 30) return null;
      const c = Vertices.centre(verts);
      body = Bodies.fromVertices(c.x, c.y, [verts], opt);
      if (!body) return null;
      // fromVertices recentres on the centre of mass; put it back where it was drawn
      const vb = bbox(verts.map((v) => [v.x, v.y]));
      const bb = body.bounds;
      Body.translate(body, { x: vb.minX - bb.min.x, y: vb.minY - bb.min.y });
    }
    body.label = 'living';
    return { key: this.keyOf(s), body, color, kind, cons: [], static: body.isStatic, strokeId: s.id };
  }

  hold(e, now) {
    const { Body } = this.M;
    if (e.held) { e.holdUntil = now + HOLD_MS; return; }
    if (e.body.isStatic) return;
    e.held = true;
    e.holdUntil = now + HOLD_MS;
    Body.setStatic(e.body, true);
  }
  releaseHolds(now) {
    const { Body, Sleeping } = this.M;
    const held = [...this.entries.values()].filter((e) => e.held);
    if (!held.length) return;
    // a batch is released together, when the last part's hold runs out
    if (held.some((e) => e.holdUntil > now)) return;
    for (const e of held) {
      e.held = false;
      Body.setStatic(e.body, false);
      Sleeping.set(e.body, false);
    }
  }

  // wheels on axles, welded shapes, pins to fixed lines
  connect(made) {
    const { Constraint, Composite, Vertices, Body } = this.M;
    const all = [...this.entries.values()];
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
          // circle whose centre sits on/in the other shape → axle at the circle's centre
          const c = circle.body.position, r = circle.body.circleRadius;
          const verts = other.body.parts.length > 1 ? other.body.parts.slice(1).flatMap((p) => p.vertices) : other.body.vertices;
          const inside = other.body.parts.length > 1 ? false : Vertices.contains(other.body.vertices, c);
          let near = Infinity;
          for (let i = 0; i < verts.length; i++) { const a = verts[i], z = verts[(i + 1) % verts.length]; near = Math.min(near, pointSegDist([c.x, c.y], [a.x, a.y], [z.x, z.y])); }
          if (inside || near < r * 0.75) {
            if (other.static) link(circle, null, { x: c.x, y: c.y }); // pinned to a fixed line: a pulley / windmill
            else { link(other, circle, { x: c.x, y: c.y }); sameGroup(other, circle); }
            circle.axle = true;
          }
          continue;
        }
        if (!e.static && !o.static && e.kind !== 'circle' && o.kind !== 'circle' && Math.min(e.body.area, o.body.area) > 60) {
          // two overlapping solid shapes weld into one (two pins keep it rigid)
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
    // boards resized (window, layout, full screen): put the drawings back where they belong
    const sig = [this.P.W, this.P.H, this.N.W, this.N.H].map(Math.round).join(',');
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
    let dt = Math.min(100, now - this.lastStep);
    this.lastStep = now;
    if (this.paused) return;
    this.acc += dt;
    let n = 0;
    while (this.acc >= 1000 / 60 && n < 4) { Engine.update(this.engine, 1000 / 60); this.acc -= 1000 / 60; n++; }
    if (n === 4) this.acc = 0;
  }
  // keep animating while something moves
  active() {
    if (!this.enabled()) return false;
    if (this.grabbed || this.ghostFade.size || this.lastGhosts.size) return true;
    for (const e of this.entries.values()) if (e.held || (!e.body.isStatic && !e.body.isSleeping)) return !this.paused || !!this.grabbed;
    return false;
  }

  // ---------- grabbing on the playground ----------
  grab(wx, wy) {
    if (!this.enabled() || this.paused) return false;
    const { Query, Constraint, Composite, Sleeping } = this.M;
    const bodies = [...this.entries.values()].filter((e) => !e.body.isStatic || e.held).map((e) => e.body);
    const hit = Query.point(bodies, { x: wx, y: wy })[0];
    if (!hit) return false;
    const body = hit.parent || hit;
    const ent = [...this.entries.values()].find((e) => e.body === body);
    if (ent && ent.held) { ent.held = false; this.M.Body.setStatic(body, false); }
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
    for (const e of this.entries.values()) if (!e.body.isStatic) this.M.Sleeping.set(e.body, false);
    this.P.dirty();
  }
  nudgeAll() {
    // a little shake: wakes everything up (handy in space)
    for (const e of this.entries.values()) if (!e.body.isStatic) {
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
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ground line
    const [, fy] = P.toScreen(0, this.floorY);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.setLineDash([2, 6]);
    ctx.beginPath(); ctx.moveTo(14, fy + 0.5); ctx.lineTo(P.W - 14, fy + 0.5); ctx.stroke(); ctx.setLineDash([]);
    const s = P.view.s;
    for (const e of this.entries.values()) {
      const B = e.body;
      const grow = easeOut((now - e.born) / 380);
      ctx.globalAlpha = 0.35 + 0.65 * grow;
      ctx.strokeStyle = e.color;
      ctx.fillStyle = hexA(e.color, e.static ? 0 : 0.13);
      ctx.lineWidth = (e.static ? 3 : 2) * Math.max(0.6, s);
      if (e.held) { ctx.setLineDash([5, 4]); ctx.lineDashOffset = -now / 40; }
      if (e.kind === 'circle') {
        const [X, Y] = P.toScreen(B.position.x, B.position.y), r = B.circleRadius * s;
        ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // a spoke so you can see it roll
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + Math.cos(B.angle) * r, Y + Math.sin(B.angle) * r); ctx.stroke();
      } else if (e.kind === 'curve' && B.parts.length > 1) {
        // fixed terrain: draw the smooth simplified curve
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
      ctx.globalAlpha = 1;
    }
    // axles
    for (const e of this.entries.values()) for (const c of e.cons) {
      if (!c._axle) continue;
      const p = this.M.Constraint.pointBWorld ? (c.bodyB ? this.M.Constraint.pointBWorld(c) : c.pointB) : c.pointB;
      const [X, Y] = P.toScreen(p.x, p.y);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(X, Y, 3.2, 0, 7); ctx.fill(); ctx.stroke();
    }
    // the hand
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

  // strokes still being drawn / waiting to be recognized show up on the left right away
  drawGhosts(ctx, now) {
    const N = this.N, P = this.P;
    const map = this.mapper();
    const cur = new Map();
    const delay = (this.app.settings.delay || 1100) + 1600;
    if (N.live && N.live.pts.length > 1 && !N.live.hl) cur.set(N.live.id, { pts: N.live.pts, color: N.live.color });
    for (const p of N.pending || []) {
      if (now - p.t > delay) continue;
      const s = N.find(p.id);
      if (s && s.type === 'stroke') cur.set(s.id, { pts: s.pts, color: s.color });
    }
    // strokes that stopped being ghosts fade out (unless they came alive)
    for (const [id, g] of this.lastGhosts) {
      if (cur.has(id) || this.entries.has(id)) continue;
      const s = N.find(id);
      if (s && s.living) continue;
      this.ghostFade.set(id, { pts: g.pts.map(map), color: g.color, t: now });
    }
    this.lastGhosts = cur;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const k = this.mapScale();
    const stroke = (pts, color, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, 2 * k * P.view.s);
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
  mapScale() {
    const N = this.N, P = this.P;
    return Math.min(P.W / Math.max(1, N.W), Math.max(100, P.H - 148) / Math.max(100, N.H - 110));
  }

  // ---------- little control pill (pause / reset / gravity) ----------
  syncBar() {
    const P = this.P;
    let bar = P.el.querySelector('.livebar');
    const show = this.enabled() && this.entries.size > 0;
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
