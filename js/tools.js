// The orb's toolkit: every tool on the board, by kind. Each one does a real thing with the engines the
// board already has: a line typed into the notes (graphs, balances, molecules, reactions, quantum,
// living drawings), ink drawn for the smart pen (shapes, stick figures, hearts), or a board command.
import { uid } from './util.js';
import { SOLID_KINDS } from './solid.js';

// ---- what a tool can do ----
// a line in the notes, answered straight away (a tool press is a clear "go": no waiting for quiet)
function line(app, text) {
  const N = app.notes;
  if (!N || !app.paper) return;
  app.paper.addLines(N, [text], true);
  app.follow.flush();
}
// ink laid in the notes where the next line goes, then read by the smart pen at once
function ink(app, strokes, size = 150) {
  const N = app.notes;
  if (!N) return;
  let [x, y] = N.nextLinePos();
  if (!N.objects.length) [x, y] = N.toWorld(60, 80);
  const s = size / N.view.s;
  N.checkpoint();
  for (const st of strokes) {
    const o = { type: 'stroke', id: uid(), pts: st.map(([u, v]) => [x + u * s, y + v * s]), color: N.color, width: N.width, smart: true };
    N.objects.push(o);
    N.pending.push({ id: o.id, t: performance.now() });
  }
  N.lastInk = 0;
  N.changed();
  app.follow.flush();
}
// unit-sized outlines (0…1), drawn as a hand would: each a list of points
const seg = (a, b, n = 16) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)]);
const path = (P, n = 16) => P.slice(1).flatMap((p, i) => seg(P[i], p, n).slice(i ? 1 : 0));
const ring = (cx, cy, rx, ry, n = 64) => Array.from({ length: n + 1 }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);
const ngon = (k, rot = -Math.PI / 2) => { const V = Array.from({ length: k }, (_, i) => [0.5 + 0.5 * Math.cos(rot + (i / k) * 2 * Math.PI), 0.5 + 0.5 * Math.sin(rot + (i / k) * 2 * Math.PI)]); return path([...V, V[0]]); };
const starPts = () => { const V = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.2 : 0.5, a = -Math.PI / 2 + (i / 10) * 2 * Math.PI; return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]; }); return path([...V, V[0]], 8); };
const heart = () => Array.from({ length: 90 }, (_, i) => { const t = (i / 89) * 2 * Math.PI; return [0.5 + 0.03 * 16 * Math.sin(t) ** 3, 0.45 - 0.03 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; });
const SHAPES = {
  circle: () => [ring(0.5, 0.5, 0.5, 0.5)],
  ellipse: () => [ring(0.5, 0.5, 0.6, 0.35)],
  square: () => [path([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]])],
  rectangle: () => [path([[0, 0.15], [1.5, 0.15], [1.5, 0.85], [0, 0.85], [0, 0.15]])],
  triangle: () => [path([[0.5, 0], [1, 0.9], [0, 0.9], [0.5, 0]])],
  pentagon: () => [ngon(5)], hexagon: () => [ngon(6, 0)],
  star: () => [starPts()],
  line: () => [seg([0, 0.5], [1.4, 0.5], 30)],
  arrow: () => [path([[0, 0.5], [1.2, 0.5], [1.05, 0.38], [1.2, 0.5], [1.05, 0.62]], 12)],
  heart: () => [heart()],
  person: () => [ring(0.5, 0.15, 0.13, 0.13, 40), seg([0.5, 0.28], [0.5, 0.7]), seg([0.25, 0.42], [0.75, 0.42]), seg([0.5, 0.7], [0.3, 1]), seg([0.5, 0.7], [0.7, 1])],
  cube: () => [path([[0, 0.3], [0.7, 0.3], [0.7, 1], [0, 1], [0, 0.3]]), path([[0.3, 0], [1, 0], [1, 0.7]]), seg([0, 0.3], [0.3, 0], 8), seg([0.7, 0.3], [1, 0], 8), seg([0.7, 1], [1, 0.7], 8)],
  house: () => [path([[0, 0.4], [1, 0.4], [1, 1], [0, 1], [0, 0.4]]), path([[-0.05, 0.42], [0.5, 0], [1.05, 0.42]])],
  sun: () => [ring(0.5, 0.5, 0.22, 0.22, 48), ...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * 2 * Math.PI; return seg([0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a)], [0.5 + 0.48 * Math.cos(a), 0.5 + 0.48 * Math.sin(a)], 6); })],
};

// ---- the toolkit ----
const L = (label, text, zh) => ({ label, zh, run: (app) => line(app, text), hint: text });
const D = (label, kind, zh, size) => ({ label, zh, run: (app) => ink(app, SHAPES[kind](), size), hint: 'drawn: ' + kind });
const B = (label, zh, fn) => ({ label, zh, run: (app, board) => fn(board, app) });

const zoom = (b, k) => { const cx = b.W / 2, cy = b.H / 2; b.view.tx = cx - (cx - b.view.tx) * k; b.view.ty = cy - (cy - b.view.ty) * k; b.view.s *= k; b.changed(); };

export function toolkit() {
  return [
    { id: 'graphs', icon: '📈', label: 'Graphs', zh: '函数', items: [
      B('Empty graph', '坐标系', (b) => b.insertGraph()),
      L('Line', 'y = 2x + 1', '直线'), L('Parabola', 'y = x^2 - 3', '抛物线'), L('Cubic', 'y = x^3 - 3x', '三次'),
      L('Sine', 'y = sin(x)', '正弦'), L('Cosine', 'y = cos(x)', '余弦'), L('Tangent', 'y = tan(x)', '正切'),
      L('Exponential', 'y = e^x', '指数'), L('Logarithm', 'y = ln(x)', '对数'), L('Square root', 'y = sqrt(x)', '根号'),
      L('Absolute value', 'y = |x|', '绝对值'), L('Reciprocal', 'y = 1/x', '反比例'), L('Circle', 'x^2 + y^2 = 9', '圆'),
      L('Ellipse', 'x^2/9 + y^2/4 = 1', '椭圆'), L('Hyperbola', 'x^2 - y^2 = 1', '双曲线'), L('Inequality', 'y < 2x + 1', '不等式'),
      L('Sliders', 'y = a sin(b x)', '参数'), L('Two lines meet', 'y = 2x + 1 and y = -x + 4', '交点'), L('Roots', 'roots of y = x^2 - 4', '零点'),
      L('Area ∫', 'f(x) = ∫ x^2 dx', '积分'), L('Series Σ', 'y = Σ(x^n/n!, n, 0, 8)', '级数'), L('Point', 'A(2, 3)', '点'),
    ] },
    { id: 'algebra', icon: '⚖️', label: 'Algebra', zh: '代数', items: [
      L('Balance 2x+3=7', '2x + 3 = 7', '天平'), L('3x − 5 = 10', '3x - 5 = 10'), L('x/2 + 1 = 4', 'x/2 + 1 = 4'),
      L('5x = 2x + 9', '5x = 2x + 9'), L('4(x − 1) = 12', '4(x - 1) = 12'), L('Sum check', '7 + 5 = 12', '算式'),
    ] },
    { id: 'solids', icon: '🧊', label: 'Solids', zh: '立体', items: [
      ...Object.entries(SOLID_KINDS).map(([k, v]) => B(v.name, v.zh, (b) => b.insertSolid(k))),
      L('Cube net', 'net of a cube', '展开图'), L('Cross-section', 'cube cross section', '截面'), L('Spin a cylinder', 'cylinder spin', '旋转'),
      D('Sketch a cube', 'cube', '画立方体', 170),
    ] },
    { id: 'shapes', icon: '🔷', label: 'Shapes', zh: '图形', items: [
      D('Circle', 'circle', '圆'), D('Ellipse', 'ellipse', '椭圆'), D('Square', 'square', '正方形'), D('Rectangle', 'rectangle', '长方形'),
      D('Triangle', 'triangle', '三角形'), D('Pentagon', 'pentagon', '五边形'), D('Hexagon', 'hexagon', '六边形'),
      D('Line', 'line', '线'), D('Arrow', 'arrow', '箭头'),
    ] },
    { id: 'science', icon: '🔬', label: 'Science', zh: '科学', items: [
      L('Animal cell', 'animal cell', '动物细胞'), L('Plant cell', 'plant cell', '植物细胞'), L('DNA', 'DNA double helix', 'DNA'), L('Heart', 'the human heart', '心脏'),
      L('Photosynthesis', 'photosynthesis', '光合作用'), L('Food chain', 'food chain', '食物链'), L('Water cycle', 'water cycle', '水循环'),
      L('Wave', 'transverse wave', '波'), L('Pendulum', 'pendulum', '单摆'), L('Forces', 'free body diagram', '受力分析'), L('Lens', 'refraction through a lens', '折射'),
      L('States of matter', 'states of matter', '物态'), L('Solar system', 'solar system', '太阳系'), L('Moon phases', 'phases of the moon', '月相'),
      L('Life of a star', 'life cycle of a star', '恒星演化'), L('Universe timeline', 'timeline of the universe', '宇宙历史'), L('Micro to macro', 'micro to macro', '尺度'),
      L('Mitosis', 'mitosis', '有丝分裂'), L('Neuron', 'neuron', '神经元'), L('EM spectrum', 'electromagnetic spectrum', '电磁波谱'), L('Magnetic field', 'bar magnet', '磁场'),
      L('Projectile', 'projectile motion', '抛体'), L('Earth layers', 'layers of the earth', '地球结构'), L('Seasons', 'seasons', '四季'), L('Rock cycle', 'rock cycle', '岩石循环'),
      L('pH scale', 'pH scale', '酸碱度'), L('Pythagoras', 'Pythagoras', '勾股定理'), L('Unit circle', 'unit circle', '单位圆'),
      L('World history', 'timeline of world history', '世界历史'), L('World wars', 'World War I and World War II', '世界大战'),
    ] },
    { id: 'chem', icon: '⚗️', label: 'Chemistry', zh: '化学', items: [
      L('Water', 'H2O', '水'), L('Carbon dioxide', 'CO2', '二氧化碳'), L('Methane', 'CH4', '甲烷'), L('Ammonia', 'NH3', '氨'),
      L('Ozone', 'O3', '臭氧'), L('Glucose', 'C6H12O6', '葡萄糖'), L('Ethanol', 'C2H5OH', '乙醇'), L('Salt', 'NaCl', '盐'), L('Sulfuric acid', 'H2SO4', '硫酸'),
      L('Combustion', 'CH4 + 2O2 → CO2 + 2H2O', '燃烧'), L('Making water', '2H2 + O2 → 2H2O', '合成水'), L('Photosynthesis', '6CO2 + 6H2O → C6H12O6 + 6O2', '光合作用'),
      L('Rusting', '4Fe + 3O2 → 2Fe2O3', '生锈'), L('Neutralisation', 'NaOH + HCl → NaCl + H2O', '中和'),
      L('Sodium atom', 'Na', '钠'), L('Iron atom', 'Fe', '铁'), L('Carbon atom', 'C', '碳'), L('Oxygen atom', 'oxygen', '氧'),
    ] },
    { id: 'quantum', icon: '⚛️', label: 'Quantum', zh: '量子', items: [
      L('Particle in a box', 'particle in a box', '势阱'), L('Oscillator', 'harmonic oscillator', '谐振子'), L('Tunnelling', 'quantum tunnelling', '隧穿'),
      L('Double slit', 'double-slit experiment', '双缝'), L('Single slit', 'single-slit diffraction', '单缝'), L('Uncertainty', 'uncertainty principle', '不确定性'),
      L('Entanglement', 'entanglement', '纠缠'), L('Qubit', 'qubit', '量子比特'), L('Superposition', '(|0⟩ + |1⟩)/√2', '叠加'),
      L('Hydrogen atom', 'hydrogen atom', '氢原子'), L('2p orbital', '2p orbital', '2p轨道'), L('3d orbital', '3d orbital', '3d轨道'),
    ] },
    { id: 'pen', icon: '✏️', label: 'Pen', zh: '笔', items: [
      ...[['Smart pen', 'smart', '智能笔'], ['Pen', 'pen', '钢笔'], ['Highlighter', 'hl', '荧光笔'], ['Eraser', 'eraser', '橡皮'], ['Select', 'select', '选择'], ['Type', 'text', '文字'], ['Pan', 'hand', '平移']]
        .map(([a, t, z]) => B(a, z, (b) => { b.setTool(t); if (t === 'text') b.toast('Click anywhere to type'); })),
      ...[['White', '#ffffff'], ['Red', '#ff5a5f'], ['Yellow', '#ffd23f'], ['Green', '#3ddc97'], ['Blue', '#4aa3ff'], ['Purple', '#c08bff'], ['Orange', '#ff9f43']]
        .map(([a, c]) => ({ label: a, swatch: c, run: (app, b) => { b.color = c; if (['eraser', 'select', 'hand'].includes(b.tool)) b.setTool('smart'); b.syncUI(); } })),
      ...[['Fine', 2], ['Medium', 4], ['Bold', 7]].map(([a, w]) => B(a + ' line', '', (b) => { b.width = w; b.syncUI(); })),
    ] },
    { id: 'board', icon: '🎨', label: 'Board', zh: '背景', items: [
      ...[['Slate', 'slate', '石板'], ['Chalkboard', 'green', '黑板'], ['Black', 'black', '黑'], ['White', 'white', '白']].map(([a, k, z]) => B(a, z, (b) => { b.page.bg = k; b.changed(); })),
      ...[['Plain', 'none', '空白'], ['Grid', 'grid', '方格'], ['Lines', 'lines', '横线']].map(([a, k, z]) => B(a, z, (b) => { b.page.pattern = k; b.changed(); })),
    ] },
    { id: 'page', icon: '🗂️', label: 'Page', zh: '页面', items: [
      B('Undo', '撤销', (b) => b.doUndo()), B('Redo', '重做', (b) => b.doRedo()),
      B('New page', '新页', (b) => b.addPage()), B('Previous', '上一页', (b) => b.gotoPage(b.doc.page - 1)), B('Next', '下一页', (b) => b.gotoPage(b.doc.page + 1)),
      B('Fit all', '全览', (b) => b.fitAll()), B('Zoom in', '放大', (b) => zoom(b, 1.25)), B('Zoom out', '缩小', (b) => zoom(b, 0.8)),
      B('Reset view', '复位', (b) => { b.view = { s: 1, tx: 0, ty: 0 }; b.changed(); }),
      B('Full screen', '全屏', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }),
      B('Clear page', '清空', (b) => b.clearPage()),
    ] },
    { id: 'files', icon: '📁', label: 'Files', zh: '文件', items: [
      B('Save PNG', '图片', (b) => b.exportPNG()), B('Print', '打印', (b, app) => app.paper.print(b)), B('Read a picture', '识图', (b, app) => app.paper.pick(b)),
      B('Teach my writing', '笔迹', (b, app) => app.openTeach()), B('Help', '帮助', (b, app) => app.openHelp()),
    ] },
  ];
}
