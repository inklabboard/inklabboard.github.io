// 3D solids for the board: convex polyhedra builders, textbook-style wireframe
// rendering with dashed hidden edges, plane cross-sections, splitting along the
// section plane, animated unfolding into a net, vertex labels and measurements.

import { v3, quat, mat3, aff, polyArea2D } from './util.js';

export const SOLID_KINDS = {
  cube: { name: 'Cube', zh: '正方体' },
  cuboid: { name: 'Cuboid', zh: '长方体' },
  triPrism: { name: 'Triangular prism', zh: '三棱柱' },
  hexPrism: { name: 'Hexagonal prism', zh: '六棱柱' },
  tetrahedron: { name: 'Tetrahedron', zh: '正四面体' },
  squarePyramid: { name: 'Square pyramid', zh: '四棱锥' },
  octahedron: { name: 'Octahedron', zh: '正八面体' },
  cylinder: { name: 'Cylinder', zh: '圆柱' },
  cone: { name: 'Cone', zh: '圆锥' },
  frustum: { name: 'Frustum', zh: '圆台' },
  sphere: { name: 'Sphere', zh: '球' },
};

// default dimensions (in "units"; the model is normalised to fit for display)
export function defaultDims(kind) {
  switch (kind) {
    case 'cube': return { a: 2 };
    case 'cuboid': return { w: 3, h: 2, d: 1.6 };
    case 'triPrism': case 'hexPrism': return { a: 2, h: 2.4 };
    case 'tetrahedron': case 'octahedron': return { a: 2 };
    case 'squarePyramid': return { a: 2, h: 2 };
    case 'cylinder': return { r: 1, h: 2.4 };
    case 'cone': return { r: 1.1, h: 2.4 };
    case 'frustum': return { r1: 1.2, r2: 0.7, h: 2 };
    case 'sphere': return { r: 1.2 };
  }
  return {};
}
export const DIM_LABELS = { a: 'edge a', w: 'length', h: 'height', d: 'width', r: 'radius r', r1: 'bottom r₁', r2: 'top r₂' };

function ring(n, r, y, phase = 0) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = phase + (i / n) * Math.PI * 2;
    out.push([r * Math.cos(t), y, r * Math.sin(t)]);
  }
  return out;
}
function prism(n, r, h, phase, r2 = r) {
  const V = [...ring(n, r, -h / 2, phase), ...ring(n, r2, h / 2, phase)];
  const F = [];
  F.push([...Array(n).keys()]);
  F.push([...Array(n).keys()].map((i) => n + i));
  for (let i = 0; i < n; i++) F.push([i, (i + 1) % n, n + (i + 1) % n, n + i]);
  return { V, F };
}
function pyramid(n, r, h, phase) {
  const V = [...ring(n, r, -h / 2, phase), [0, h / 2, 0]];
  const F = [[...Array(n).keys()]];
  for (let i = 0; i < n; i++) F.push([i, (i + 1) % n, n]);
  return { V, F };
}
// make every face wind counter-clockwise seen from outside
function orient(P) {
  const c = P.V.reduce((a, v) => v3.add(a, v), [0, 0, 0]).map((x) => x / P.V.length);
  P.F = P.F.map((f) => {
    const n = faceNormal(P.V, f);
    const fc = faceCentroid(P.V, f);
    return v3.dot(n, v3.sub(fc, c)) < 0 ? f.slice().reverse() : f;
  });
  return P;
}
export function faceNormal(V, f) {
  // Newell's method
  let n = [0, 0, 0];
  for (let i = 0; i < f.length; i++) {
    const a = V[f[i]], b = V[f[(i + 1) % f.length]];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return v3.norm(n);
}
function faceCentroid(V, f) {
  const c = [0, 0, 0];
  for (const i of f) { c[0] += V[i][0]; c[1] += V[i][1]; c[2] += V[i][2]; }
  return c.map((x) => x / f.length);
}

// Build polyhedron in real units. Returns {V, F, labels, smooth, unfoldRoot, weights}
export function buildSolid(kind, d) {
  let P, labels = null, root = 0, smooth = false;
  switch (kind) {
    case 'cube': case 'cuboid': {
      const w = kind === 'cube' ? d.a : d.w, h = kind === 'cube' ? d.a : d.h, dp = kind === 'cube' ? d.a : d.d;
      const x = w / 2, y = h / 2, z = dp / 2;
      P = {
        V: [[-x, -y, z], [x, -y, z], [x, -y, -z], [-x, -y, -z], [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]],
        F: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]],
      };
      labels = ['A', 'B', 'C', 'D', 'A₁', 'B₁', 'C₁', 'D₁'];
      root = 0;
      break;
    }
    case 'triPrism': {
      const r = d.a / Math.sqrt(3);
      P = prism(3, r, d.h, Math.PI / 2);
      labels = ['A', 'B', 'C', 'A₁', 'B₁', 'C₁'];
      root = 2;
      break;
    }
    case 'hexPrism': {
      P = prism(6, d.a, d.h, Math.PI / 6);
      labels = ['A', 'B', 'C', 'D', 'E', 'F', 'A₁', 'B₁', 'C₁', 'D₁', 'E₁', 'F₁'];
      root = 0;
      break;
    }
    case 'tetrahedron': {
      const r = d.a / Math.sqrt(3), h = d.a * Math.sqrt(2 / 3);
      P = pyramid(3, r, h, Math.PI / 2);
      labels = ['A', 'B', 'C', 'P'];
      break;
    }
    case 'squarePyramid': {
      P = pyramid(4, d.a / Math.SQRT2, d.h, Math.PI / 4);
      labels = ['A', 'B', 'C', 'D', 'P'];
      break;
    }
    case 'octahedron': {
      const s = d.a / Math.SQRT2;
      P = {
        V: [[s, 0, 0], [0, 0, -s], [-s, 0, 0], [0, 0, s], [0, s, 0], [0, -s, 0]],
        F: [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]],
      };
      labels = ['A', 'B', 'C', 'D', 'E', 'F'];
      break;
    }
    case 'cylinder': P = prism(48, d.r, d.h, 0); smooth = true; root = 2; break;
    case 'frustum': P = prism(48, d.r1, d.h, 0, d.r2); smooth = true; root = 2; break;
    case 'cone': P = pyramid(48, d.r, d.h, 0); smooth = true; root = 1; break;
    case 'sphere': {
      const r = d.r, la = 12, lo = 28, V = [[0, r, 0]];
      for (let i = 1; i < la; i++) {
        const phi = (i / la) * Math.PI;
        for (let j = 0; j < lo; j++) {
          const th = (j / lo) * Math.PI * 2;
          V.push([r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th)]);
        }
      }
      V.push([0, -r, 0]);
      const F = [], S = V.length - 1, idx = (i, j) => 1 + (i - 1) * lo + (j % lo);
      for (let j = 0; j < lo; j++) F.push([0, idx(1, j + 1), idx(1, j)]);
      for (let i = 1; i < la - 1; i++) for (let j = 0; j < lo; j++) F.push([idx(i, j), idx(i, j + 1), idx(i + 1, j + 1), idx(i + 1, j)]);
      for (let j = 0; j < lo; j++) F.push([S, idx(la - 1, j), idx(la - 1, j + 1)]);
      P = { V, F };
      smooth = true;
      break;
    }
    default: return buildSolid('cube', defaultDims('cube'));
  }
  orient(P);
  P.labels = labels;
  P.smooth = smooth;
  P.unfoldRoot = root;
  P.kind = kind;
  return P;
}

// ---------- measurements ----------
export function measure(kind, d) {
  const PI = Math.PI;
  switch (kind) {
    case 'cube': return { V: d.a ** 3, S: 6 * d.a ** 2, Vf: 'a³', Sf: '6a²' };
    case 'cuboid': return { V: d.w * d.h * d.d, S: 2 * (d.w * d.h + d.w * d.d + d.h * d.d), Vf: 'abc', Sf: '2(ab+bc+ca)' };
    case 'triPrism': { const B = (Math.sqrt(3) / 4) * d.a ** 2; return { V: B * d.h, S: 2 * B + 3 * d.a * d.h, Vf: 'S·h', Sf: '2S + 3ah' }; }
    case 'hexPrism': { const B = ((3 * Math.sqrt(3)) / 2) * d.a ** 2; return { V: B * d.h, S: 2 * B + 6 * d.a * d.h, Vf: 'S·h', Sf: '2S + 6ah' }; }
    case 'tetrahedron': return { V: d.a ** 3 / (6 * Math.SQRT2), S: Math.sqrt(3) * d.a ** 2, Vf: '√2a³/12', Sf: '√3a²' };
    case 'octahedron': return { V: (Math.SQRT2 / 3) * d.a ** 3, S: 2 * Math.sqrt(3) * d.a ** 2, Vf: '√2a³/3', Sf: '2√3a²' };
    case 'squarePyramid': { const sl = Math.hypot(d.h, d.a / 2); return { V: (d.a ** 2 * d.h) / 3, S: d.a ** 2 + 2 * d.a * sl, Vf: 'a²h/3', Sf: 'a² + 2a·l' }; }
    case 'cylinder': return { V: PI * d.r ** 2 * d.h, S: 2 * PI * d.r * (d.r + d.h), Vf: 'πr²h', Sf: '2πr(r+h)' };
    case 'cone': { const l = Math.hypot(d.r, d.h); return { V: (PI * d.r ** 2 * d.h) / 3, S: PI * d.r * (d.r + l), Vf: 'πr²h/3', Sf: 'πr(r+l)' }; }
    case 'frustum': { const l = Math.hypot(d.r1 - d.r2, d.h); return { V: (PI * d.h * (d.r1 ** 2 + d.r1 * d.r2 + d.r2 ** 2)) / 3, S: PI * (d.r1 ** 2 + d.r2 ** 2 + (d.r1 + d.r2) * l), Vf: 'πh(R²+Rr+r²)/3', Sf: 'π(R²+r²+(R+r)l)' }; }
    case 'sphere': return { V: (4 / 3) * PI * d.r ** 3, S: 4 * PI * d.r ** 2, Vf: '4πr³/3', Sf: '4πr²' };
  }
  return { V: 0, S: 0 };
}
export function counts(P) {
  const E = new Set();
  for (const f of P.F) for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; E.add(Math.min(a, b) + '_' + Math.max(a, b)); }
  return { V: P.V.length, E: E.size, F: P.F.length };
}

// ---------- plane helpers ----------
export function planeBasis(n) {
  const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = v3.norm(v3.cross(a, n));
  const w = v3.cross(n, u);
  return [u, w];
}
export function normalFromAngles(az, el) {
  return [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
}
// range of n·v over vertices
export function planeRange(P, n) {
  let lo = Infinity, hi = -Infinity;
  for (const v of P.V) { const d = v3.dot(n, v); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  return [lo, hi];
}

function orderPolygon(pts, n) {
  if (pts.length < 3) return pts;
  const c = pts.reduce((a, p) => v3.add(a, p), [0, 0, 0]).map((x) => x / pts.length);
  const [u, w] = planeBasis(n);
  return pts.map((p) => ({ p, a: Math.atan2(v3.dot(v3.sub(p, c), w), v3.dot(v3.sub(p, c), u)) }))
    .sort((a, b) => a.a - b.a).map((o) => o.p);
}
function dedupe(pts, eps = 1e-6) {
  const out = [];
  for (const p of pts) if (!out.some((q) => v3.dist(p, q) < eps)) out.push(p);
  return out;
}

// cross-section polygon of the convex solid with plane n·p = d (in model units)
export function sectionPolygon(P, n, d) {
  const pts = [];
  const seen = new Set();
  for (const f of P.F) for (let i = 0; i < f.length; i++) {
    const a = f[i], b = f[(i + 1) % f.length];
    const key = Math.min(a, b) + '_' + Math.max(a, b);
    if (seen.has(key)) continue;
    seen.add(key);
    const A = P.V[a], B = P.V[b];
    const da = v3.dot(n, A) - d, db = v3.dot(n, B) - d;
    if (Math.abs(da) < 1e-9) pts.push(A);
    if (Math.abs(db) < 1e-9) pts.push(B);
    if (da * db < 0) pts.push(v3.lerp(A, B, da / (da - db)));
  }
  const poly = orderPolygon(dedupe(pts, 1e-5), n);
  if (poly.length < 3) return null;
  const [u, w] = planeBasis(n);
  const flat = poly.map((p) => [v3.dot(p, u), v3.dot(p, w)]);
  const area = Math.abs(polyArea2D(flat));
  let per = 0;
  for (let i = 0; i < poly.length; i++) per += v3.dist(poly[i], poly[(i + 1) % poly.length]);
  return { poly, flat, area, perimeter: per };
}

// Simplify collinear points (for counting section sides on curved solids)
export function polygonSides(flat) {
  const n = flat.length;
  if (n > 12) return n; // curve
  let k = 0;
  for (let i = 0; i < n; i++) {
    const a = flat[(i + n - 1) % n], b = flat[i], c = flat[(i + 1) % n];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (Math.abs(cr) > 1e-4 * L) k++;
  }
  return k;
}
export function sectionName(flat, curved) {
  if (curved && flat.length > 12) {
    const xs = flat.map((p) => p[0]), ys = flat.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    return Math.abs(w - h) < 0.03 * Math.max(w, h) ? 'Circle 圆' : 'Ellipse 椭圆';
  }
  const k = polygonSides(flat);
  const names = { 3: 'Triangle 三角形', 4: 'Quadrilateral 四边形', 5: 'Pentagon 五边形', 6: 'Hexagon 六边形', 7: 'Heptagon', 8: 'Octagon' };
  let name = names[k] || k + '-gon';
  if (k === 4) {
    const s = sideLens(flat, k), ang = cornerAngles(flat);
    const right = ang.every((a) => Math.abs(a - 90) < 1);
    const eqS = Math.max(...s) - Math.min(...s) < 1e-3 * Math.max(...s);
    name = right ? (eqS ? 'Square 正方形' : 'Rectangle 矩形') : eqS ? 'Rhombus 菱形' : 'Quadrilateral 四边形';
  }
  if (k === 3) {
    const s = sideLens(flat, k);
    if (Math.max(...s) - Math.min(...s) < 1e-3 * Math.max(...s)) name = 'Equilateral triangle 正三角形';
  }
  if (k === 6) {
    const s = sideLens(flat, k);
    if (Math.max(...s) - Math.min(...s) < 1e-3 * Math.max(...s)) name = 'Regular hexagon 正六边形';
  }
  return name;
}
function cornerVerts(flat) {
  const n = flat.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = flat[(i + n - 1) % n], b = flat[i], c = flat[(i + 1) % n];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (Math.abs(cr) > 1e-4 * L) out.push(b);
  }
  return out;
}
function sideLens(flat) {
  const v = cornerVerts(flat);
  return v.map((p, i) => Math.hypot(v[(i + 1) % v.length][0] - p[0], v[(i + 1) % v.length][1] - p[1]));
}
function cornerAngles(flat) {
  const v = cornerVerts(flat), n = v.length;
  return v.map((b, i) => {
    const a = v[(i + n - 1) % n], c = v[(i + 1) % n];
    const u = [a[0] - b[0], a[1] - b[1]], w = [c[0] - b[0], c[1] - b[1]];
    return (Math.acos((u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w))) * 180) / Math.PI;
  });
}

// Clip convex polyhedron keeping side s*(n·p - d) <= 0. Returns face soup with cap flag.
export function clipSolid(P, n, d, s = 1) {
  const faces = [];
  const capPts = [];
  for (const f of P.F) {
    const poly = f.map((i) => P.V[i]);
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length];
      const da = s * (v3.dot(n, A) - d), db = s * (v3.dot(n, B) - d);
      if (da <= 0) out.push(A);
      if (da * db < 0) { const p = v3.lerp(A, B, da / (da - db)); out.push(p); capPts.push(p); }
    }
    if (out.length >= 3) faces.push({ pts: out, cap: false });
  }
  const cap = orderPolygon(dedupe(capPts, 1e-5), v3.mul(n, s));
  if (cap.length >= 3) {
    // wind cap outward (+s*n)
    const nn = faceNormalPts(cap);
    faces.push({ pts: v3.dot(nn, n) * s < 0 ? cap.reverse() : cap, cap: true });
  }
  return weld(faces);
}
function faceNormalPts(pts) {
  let n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return v3.norm(n);
}
function weld(faces) {
  const V = [], map = new Map(), F = [], caps = [];
  const key = (p) => p.map((c) => Math.round(c * 1e4)).join(',');
  for (const f of faces) {
    const idx = [];
    for (const p of f.pts) {
      const k = key(p);
      if (!map.has(k)) { map.set(k, V.length); V.push(p); }
      const id = map.get(k);
      if (idx[idx.length - 1] !== id) idx.push(id);
    }
    if (idx.length > 1 && idx[0] === idx[idx.length - 1]) idx.pop();
    if (idx.length >= 3) { F.push(idx); caps.push(f.cap); }
  }
  return { V, F, caps };
}

// ---------- unfolding ----------
function edgeMap(P) {
  const m = new Map();
  P.F.forEach((f, fi) => {
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      const k = Math.min(a, b) + '_' + Math.max(a, b);
      if (!m.has(k)) m.set(k, { a, b, faces: [] });
      m.get(k).faces.push(fi);
    }
  });
  return m;
}
// Spanning tree (Prim) preferring smooth (side-to-side) hinges so curved surfaces unroll as one strip.
export function buildNet(P) {
  if (P.kind === 'sphere') return null;
  const E = edgeMap(P);
  const normals = P.F.map((f) => faceNormal(P.V, f));
  const adj = P.F.map(() => []);
  for (const e of E.values()) {
    if (e.faces.length !== 2) continue;
    const [f1, f2] = e.faces;
    const smooth = v3.dot(normals[f1], normals[f2]) > Math.cos((25 * Math.PI) / 180);
    const w = smooth ? 0 : 1;
    adj[f1].push({ f: f2, e, w });
    adj[f2].push({ f: f1, e, w });
  }
  const root = P.unfoldRoot || 0;
  const parent = new Array(P.F.length).fill(-1), hinge = [], inTree = new Set([root]);
  const treeEdges = new Set();
  const frontier = [...adj[root].map((x) => ({ ...x, from: root }))];
  while (frontier.length) {
    frontier.sort((a, b) => a.w - b.w);
    const it = frontier.shift();
    if (inTree.has(it.f)) continue;
    inTree.add(it.f);
    parent[it.f] = it.from;
    hinge[it.f] = it.e;
    treeEdges.add(Math.min(it.e.a, it.e.b) + '_' + Math.max(it.e.a, it.e.b));
    for (const nx of adj[it.f]) if (!inTree.has(nx.f)) frontier.push({ ...nx, from: it.f });
  }
  // fold angle for each face about its hinge so that it lands in the parent's plane
  const angle = [];
  P.F.forEach((f, fi) => {
    if (parent[fi] < 0) return;
    const e = hinge[fi];
    const A = P.V[e.a], B = P.V[e.b];
    const u = v3.norm(v3.sub(B, A));
    const nf = normals[fi], np = normals[parent[fi]];
    angle[fi] = { u, A, th: Math.atan2(v3.dot(u, v3.cross(nf, np)), v3.dot(nf, np)) };
  });
  // order faces so parents come first
  const order = [];
  const visit = (fi) => { order.push(fi); P.F.forEach((_, c) => { if (parent[c] === fi) visit(c); }); };
  visit(root);
  return { parent, angle, order, treeEdges, normals, edges: E };
}
// face vertex positions at unfold amount t ∈ [0,1]
export function netFaces(P, net, t) {
  const M = [];
  for (const fi of net.order) {
    if (net.parent[fi] < 0) M[fi] = aff.id();
    else {
      const a = net.angle[fi];
      M[fi] = aff.compose(M[net.parent[fi]], aff.hinge(a.A, a.u, a.th * t));
    }
  }
  return P.F.map((f, fi) => f.map((i) => aff.apply(M[fi] || aff.id(), P.V[i])));
}

// ---------- rendering ----------
const DPR_LINE = 1;
export function project(R, S, cx, cy, D) {
  return (p) => {
    const r = mat3.apply(R, p);
    const k = D / (D - r[2]);
    return { x: cx + r[0] * k * S, y: cy - r[1] * k * S, z: r[2], r };
  };
}

// obj: {kind, dims, q, section:{on, az, el, d}, split, unfold:{t}, labels, style, color}
// geom: cached {P, scale} ; ctx in screen space ; cx, cy screen centre ; S pixels per model unit
export function drawSolid(ctx, obj, geom, cx, cy, S, opts = {}) {
  const P = geom.P;
  const R = quat.toMat(obj.q);
  const D = geom.norm * 5; // camera distance in model units
  const proj = project(R, S, cx, cy, D);
  const cam = [0, 0, D];
  const ink = obj.color || '#f4f7fb';
  const sec = obj.section && obj.section.on ? sectionState(P, obj.section) : null;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (obj.unfold && obj.unfold.t > 0.001 && geom.net) {
    // while unfolding, turn the net to face the viewer and shrink/recentre it so it stays on screen
    const t = obj.unfold.t, e = t * t * (3 - 2 * t);
    if (!geom.netInfo) {
      const pts = netFaces(P, geom.net, 1).flat();
      const c = v3.mul(pts.reduce((a, p) => v3.add(a, p), [0, 0, 0]), 1 / pts.length);
      const r = Math.max(...pts.map((p) => Math.hypot(...v3.sub(p, c))));
      geom.netInfo = { c, r, n: geom.net.normals[P.unfoldRoot || 0] };
    }
    const { c, r, n } = geom.netInfo;
    let m = mat3.apply(R, n);
    if (m[2] < 0) m = v3.mul(m, -1);
    const ax = v3.cross(m, [0, 0, 1]);
    const ang = Math.acos(Math.max(-1, Math.min(1, m[2])));
    const R2 = Math.hypot(...ax) > 1e-6 ? mat3.mul(quat.toMat(quat.axis(ax, ang * e)), R) : R;
    const S2 = S * (1 + e * (Math.min(1, (geom.norm * 0.95) / r) - 1));
    const base = project(R2, S2, cx, cy, D * (1 + e * 3));
    const proj2 = (p) => base(v3.sub(p, v3.mul(c, e)));
    drawNet(ctx, P, geom.net, t, proj2, R2, [0, 0, D * (1 + e * 3)], ink, S2);
    ctx.restore();
    return { sec: null };
  }

  if (sec && obj.split) {
    const gap = 0.22 * geom.norm;
    const parts = [clipSolid(P, sec.n, sec.d, 1), clipSolid(P, sec.n, sec.d, -1)];
    const offs = [v3.mul(sec.n, -gap), v3.mul(sec.n, gap)];
    // draw farther part first
    const depth = offs.map((o) => mat3.apply(R, o)[2]);
    const order = depth[0] < depth[1] ? [0, 1] : [1, 0];
    for (const i of order) {
      const Q = { V: parts[i].V.map((v) => v3.add(v, offs[i])), F: parts[i].F, caps: parts[i].caps, smooth: P.smooth };
      drawPoly(ctx, Q, proj, R, cam, ink, obj.style, S, true);
    }
    ctx.restore();
    return { sec };
  }

  drawPoly(ctx, P, proj, R, cam, ink, obj.style, S, false, sec);
  if (obj.labels && P.labels) drawLabels(ctx, P, proj, ink, S);
  if (P.kind === 'sphere' && obj.labels) {
    const o = proj([0, 0, 0]);
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.arc(o.x, o.y, 2.5, 0, 7); ctx.fill();
    ctx.font = `italic ${Math.max(12, S * 0.18)}px "Times New Roman", serif`;
    ctx.fillText('O', o.x + 5, o.y - 5);
  }
  ctx.restore();
  return { sec, proj };
}

export function sectionState(P, s) {
  const n = normalFromAngles(s.az, s.el);
  const [lo, hi] = planeRange(P, n);
  const d = lo + (hi - lo) * s.d; // s.d in [0,1]
  const poly = sectionPolygon(P, n, d);
  return { n, d, lo, hi, poly };
}

function drawPoly(ctx, P, proj, R, cam, ink, style, S, isPart, sec) {
  const pts = P.V.map(proj);
  const nrm = P.F.map((f) => mat3.apply(R, faceNormal(P.V, f)));
  const front = P.F.map((f, fi) => {
    const c = pts[f[0]].r;
    return v3.dot(nrm[fi], v3.sub(cam, c)) > 0;
  });
  const solidStyle = style === 'solid';
  const light = v3.norm([-0.4, 0.6, 0.8]);

  // faces
  const order = P.F.map((f, fi) => ({ fi, z: f.reduce((a, i) => a + pts[i].z, 0) / f.length })).sort((a, b) => a.z - b.z);
  for (const { fi } of order) {
    const f = P.F[fi];
    const isCap = P.caps && P.caps[fi];
    if (!solidStyle && !front[fi] && !isCap) continue;
    ctx.beginPath();
    f.forEach((i, k) => (k ? ctx.lineTo(pts[i].x, pts[i].y) : ctx.moveTo(pts[i].x, pts[i].y)));
    ctx.closePath();
    if (isCap) {
      ctx.fillStyle = 'rgba(56, 132, 255, 0.78)';
      ctx.fill();
    } else if (solidStyle) {
      if (!front[fi]) continue;
      const l = Math.max(0, v3.dot(nrm[fi], light));
      const base = [120, 170, 235];
      const k = 0.45 + 0.55 * l;
      ctx.fillStyle = `rgba(${base.map((c) => Math.round(c * k)).join(',')},0.92)`;
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fill();
    }
  }

  // section plane + polygon (drawn before visible edges)
  if (sec && sec.poly) {
    const { n, d } = sec;
    const [u, w] = planeBasis(n);
    const c0 = v3.mul(n, d);
    const ext = 1.35 * Math.max(...P.V.map((v) => v3.len(v)));
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => proj(v3.add(c0, v3.add(v3.mul(u, a * ext), v3.mul(w, b * ext)))));
    ctx.beginPath();
    corners.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    // the video shows only the blue section, so the cutting plane is just a faint hint
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.setLineDash([]);
    const sp = sec.poly.poly.map(proj);
    ctx.beginPath();
    sp.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(43, 140, 255, 0.72)';
    ctx.fill();
    ctx.strokeStyle = '#7fb2ff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // edges
  const E = edgeMap(P);
  const featCos = Math.cos((22 * Math.PI) / 180);
  const lw = Math.max(1.6, S * 0.022);
  const visible = [], hidden = [];
  for (const e of E.values()) {
    const fs = e.faces;
    let feature = true, sil = false, vis;
    if (fs.length === 2) {
      const [a, b] = fs;
      const isCapEdge = P.caps && (P.caps[a] !== P.caps[b]);
      feature = isCapEdge || v3.dot(nrm[a], nrm[b]) < featCos;
      sil = front[a] !== front[b];
      vis = front[a] || front[b];
    } else vis = fs.some((f) => front[f]);
    if (!feature && !sil) continue;
    (vis ? visible : hidden).push(e);
  }
  const line = (e) => { ctx.moveTo(pts[e.a].x, pts[e.a].y); ctx.lineTo(pts[e.b].x, pts[e.b].y); };
  if (!solidStyle) {
    ctx.beginPath();
    hidden.forEach(line);
    ctx.setLineDash([Math.max(5, lw * 3), Math.max(4, lw * 2.4)]);
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = lw * 0.85;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  ctx.beginPath();
  visible.forEach(line);
  ctx.strokeStyle = solidStyle ? 'rgba(20,40,70,0.9)' : ink;
  ctx.lineWidth = lw;
  ctx.stroke();

  // smooth decorations (sphere equator) with per-segment visibility
  if (P.kind === 'sphere' && !isPart) {
    const r = Math.max(...P.V.map((v) => v3.len(v)));
    const N = 96;
    for (let i = 0; i < N; i++) {
      const t1 = (i / N) * Math.PI * 2, t2 = ((i + 1) / N) * Math.PI * 2;
      const p1 = [r * Math.cos(t1), 0, r * Math.sin(t1)], p2 = [r * Math.cos(t2), 0, r * Math.sin(t2)];
      const nz = mat3.apply(R, v3.norm(v3.lerp(p1, p2, 0.5)));
      const a = proj(p1), b = proj(p2);
      const vis = v3.dot(nz, v3.sub(cam, a.r)) > 0;
      if (!vis && solidStyle) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.setLineDash(vis ? [] : [5, 5]);
      ctx.globalAlpha = vis ? 1 : 0.55;
      ctx.strokeStyle = solidStyle ? 'rgba(20,40,70,0.7)' : ink;
      ctx.lineWidth = lw * 0.8;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
}

function drawLabels(ctx, P, proj, ink, S) {
  const c = P.V.reduce((a, v) => v3.add(a, v), [0, 0, 0]).map((x) => x / P.V.length);
  const pc = proj(c);
  ctx.font = `italic ${Math.max(13, S * 0.2)}px "Times New Roman", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  P.V.forEach((v, i) => {
    if (!P.labels[i]) return;
    const p = proj(v);
    let dx = p.x - pc.x, dy = p.y - pc.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    ctx.fillText(P.labels[i], p.x + dx * 14, p.y + dy * 14);
  });
}

function drawNet(ctx, P, net, t, proj, R, cam, ink, S) {
  const faces = netFaces(P, net, t);
  const items = faces.map((pts, fi) => {
    const pp = pts.map(proj);
    return { fi, pts, pp, z: pp.reduce((a, p) => a + p.z, 0) / pp.length };
  }).sort((a, b) => a.z - b.z);
  const lw = Math.max(1.6, S * 0.02);
  const hues = [205, 160, 40, 330, 270, 15, 100, 190];
  for (const it of items) {
    const n = mat3.apply(R, faceNormalPts(it.pts));
    const facing = v3.dot(n, v3.sub(cam, it.pp[0].r)) > 0;
    const isSmoothSide = P.smooth && P.F[it.fi].length === 4;
    const hue = P.smooth ? (isSmoothSide || P.F[it.fi].length === 3 ? 205 : 40) : hues[it.fi % hues.length];
    ctx.beginPath();
    it.pp.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = `hsla(${hue}, 70%, ${facing ? 62 : 42}%, 0.55)`;
    ctx.fill();
    // edges: draw if feature edge or cut
    const f = P.F[it.fi];
    ctx.beginPath();
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      const key = Math.min(a, b) + '_' + Math.max(a, b);
      const e = net.edges.get(key);
      let draw = true;
      if (e && e.faces.length === 2 && net.treeEdges.has(key)) {
        const [f1, f2] = e.faces;
        draw = v3.dot(net.normals[f1], net.normals[f2]) < Math.cos((22 * Math.PI) / 180);
      }
      if (!draw) continue;
      ctx.moveTo(it.pp[i].x, it.pp[i].y);
      ctx.lineTo(it.pp[(i + 1) % f.length].x, it.pp[(i + 1) % f.length].y);
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

// draw the section's true shape (flattened) as a separate figure
export function drawTrueShape(ctx, sec, x, y, size, curved) {
  if (!sec || !sec.poly) return;
  const f = sec.poly.flat;
  const xs = f.map((p) => p[0]), ys = f.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const k = size / Math.max(w, h, 1e-6);
  const mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2;
  ctx.save();
  ctx.beginPath();
  f.forEach((p, i) => {
    const X = x + (p[0] - mx) * k, Y = y - (p[1] - my) * k;
    i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(43,140,255,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // interior angle at each corner, like the video (60°, 120°…)
  if (!curved && f.length <= 10) {
    const P2 = f.map((p) => [x + (p[0] - mx) * k, y - (p[1] - my) * k]);
    const cx2 = P2.reduce((a, p) => a + p[0], 0) / P2.length, cy2 = P2.reduce((a, p) => a + p[1], 0) / P2.length;
    ctx.fillStyle = '#ffffff';
    ctx.font = `${Math.max(9, Math.min(12, size * 0.11))}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    P2.forEach((p, i) => {
      const a = P2[(i + P2.length - 1) % P2.length], b = P2[(i + 1) % P2.length];
      const u1 = [a[0] - p[0], a[1] - p[1]], u2 = [b[0] - p[0], b[1] - p[1]];
      const ang = Math.acos(Math.max(-1, Math.min(1, (u1[0] * u2[0] + u1[1] * u2[1]) / (Math.hypot(...u1) * Math.hypot(...u2) || 1)))) * 180 / Math.PI;
      if (ang > 178) return;
      const t = Math.min(0.42, 16 / (Math.hypot(cx2 - p[0], cy2 - p[1]) || 1));
      ctx.fillText(Math.round(ang) + '°', p[0] + (cx2 - p[0]) * t, p[1] + (cy2 - p[1]) * t);
    });
  }
  ctx.restore();
  return sectionName(f, curved);
}

// presets: find plane orientations that give a k-sided section
export function findSectionPreset(P, k) {
  const normals = [
    [0, 1, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 1, 0.5], [1, 0.5, 0.25], [2, 1, 1], [1, 2, 0.7], [0.3, 1, 0.6], [1, 0.2, 0], [0.6, 1, 0.15],
  ];
  let best = null;
  for (const nn of normals) {
    const n = v3.norm(nn);
    const [lo, hi] = planeRange(P, n);
    for (let s = 0.05; s <= 0.951; s += 0.025) {
      const d = lo + (hi - lo) * s;
      const sp = sectionPolygon(P, n, d);
      if (!sp) continue;
      const sides = polygonSides(sp.flat);
      if (sides !== k) continue;
      const sl = sideLens(sp.flat);
      const reg = Math.min(...sl) / Math.max(...sl);
      const score = sp.area * (1 - Math.abs(s - 0.5) * 0.6) * (0.4 + reg);
      if (!best || score > best.score) {
        const el = Math.asin(n[1]), az = Math.atan2(n[2], n[0]);
        best = { score, az, el, d: s };
      }
    }
  }
  return best;
}

// sphere inscribed in a cube / cuboid: shaded ball with a red great circle and a green equator (as in the video)
export function drawInscribedSphere(ctx, P, proj, S) {
  const xs = P.V.map((v) => v[0]), ys = P.V.map((v) => v[1]), zs = P.V.map((v) => v[2]);
  const r = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Math.max(...zs) - Math.min(...zs)) / 2;
  const c = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, (Math.max(...zs) + Math.min(...zs)) / 2];
  const o = proj(c), e = proj([c[0] + r, c[1], c[2]]), e2 = proj([c[0], c[1] + r, c[2]]);
  const R = Math.max(Math.hypot(e.x - o.x, e.y - o.y), Math.hypot(e2.x - o.x, e2.y - o.y), r * S * 0.9);
  ctx.save();
  const gr = ctx.createRadialGradient(o.x - R * 0.35, o.y - R * 0.4, R * 0.1, o.x, o.y, R);
  gr.addColorStop(0, 'rgba(150,205,255,0.95)'); gr.addColorStop(0.55, 'rgba(48,140,250,0.9)'); gr.addColorStop(1, 'rgba(20,80,190,0.92)');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(o.x, o.y, R, 0, Math.PI * 2); ctx.fill();
  const ring = (axisA, axisB, color, w) => {
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const t = (i / 72) * Math.PI * 2;
      pts.push(proj([c[0] + r * (Math.cos(t) * axisA[0] + Math.sin(t) * axisB[0]), c[1] + r * (Math.cos(t) * axisA[1] + Math.sin(t) * axisB[1]), c[2] + r * (Math.cos(t) * axisA[2] + Math.sin(t) * axisB[2])]));
    }
    const zc = o.z;
    for (const front of [false, true]) {
      ctx.beginPath();
      let on = false;
      pts.forEach((p) => {
        const isFront = p.z >= zc;
        if (isFront !== front) { on = false; return; }
        on ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); on = true;
      });
      ctx.strokeStyle = color; ctx.globalAlpha = front ? 1 : 0.35; ctx.lineWidth = front ? w : w * 0.6; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  ring([1, 0, 0], [0, 0, 1], '#9be15d', Math.max(2, R * 0.07)); // equator
  ring([0, 1, 0], [0, 0, 1], '#ff3b4f', Math.max(2, R * 0.07)); // great circle
  ctx.restore();
  return { o, R };
}
