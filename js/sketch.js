// Sketch recognition: a small offline CNN trained on Google's Quick, Draw! drawings (345 everyday
// things, CC BY 4.0) reads a doodle from the notes. Each thing comes alive on the left as a
// polished version that behaves like itself: animals walk or hop, fish swim, birds and planes fly,
// cars drive, the sun shines, rain falls, balls roll, plants and buildings stand on the ground.

import { netNow, rasterize, classify, topK } from './nets.js';

// e: emoji · b: behaviour · n: name (when it reads better than the category)
// behaviours: walk hop slither drive swim fly drift fall rise spin sky ball prop stand
const T = {
  'aircraft carrier': ['🚢', 'swim'], airplane: ['✈️', 'fly'], 'alarm clock': ['⏰', 'prop'], ambulance: ['🚑', 'drive'], angel: ['👼', 'fly'],
  ant: ['🐜', 'walk'], anvil: ['🪨', 'prop'], apple: ['🍎', 'ball'], arm: ['💪', 'prop'], asparagus: ['🥬', 'prop'], backpack: ['🎒', 'prop'],
  banana: ['🍌', 'prop'], bandage: ['🩹', 'prop'], barn: ['🛖', 'stand'], baseball: ['⚾', 'ball'], 'baseball bat': ['🏏', 'prop'], basket: ['🧺', 'prop'],
  basketball: ['🏀', 'ball'], bat: ['🦇', 'fly'], bathtub: ['🛁', 'stand'], beach: ['🏖️', 'stand'], bear: ['🐻', 'walk'], beard: ['🧔', 'prop'],
  bed: ['🛏️', 'stand'], bee: ['🐝', 'fly'], belt: ['👔', 'prop'], bench: ['🪑', 'stand'], bicycle: ['🚲', 'drive'], binoculars: ['🔭', 'prop'],
  bird: ['🐦', 'fly'], 'birthday cake': ['🎂', 'stand'], blackberry: ['🫐', 'ball'], blueberry: ['🫐', 'ball'], book: ['📘', 'prop'], boomerang: ['🪃', 'spin'],
  bottlecap: ['🔘', 'ball'], bowtie: ['🎀', 'prop'], bracelet: ['📿', 'prop'], brain: ['🧠', 'prop'], bread: ['🍞', 'prop'], bridge: ['🌉', 'stand'],
  broccoli: ['🥦', 'prop'], broom: ['🧹', 'prop'], bucket: ['🪣', 'prop'], bulldozer: ['🚜', 'drive'], bus: ['🚌', 'drive'], bush: ['🌳', 'stand'],
  butterfly: ['🦋', 'fly'], cactus: ['🌵', 'stand'], cake: ['🍰', 'prop'], calculator: ['🧮', 'prop'], calendar: ['📅', 'prop'], camel: ['🐫', 'walk'],
  camera: ['📷', 'prop'], campfire: ['🔥', 'stand'], candle: ['🕯️', 'stand'], canoe: ['🛶', 'swim'], car: ['🚗', 'drive'], carrot: ['🥕', 'prop'],
  castle: ['🏰', 'stand'], cat: ['🐈', 'walk'], 'ceiling fan': ['🌀', 'spin'], cello: ['🎻', 'prop'], 'cell phone': ['📱', 'prop'], chair: ['🪑', 'stand'],
  chandelier: ['💡', 'stand'], church: ['⛪', 'stand'], clarinet: ['🎷', 'prop'], clock: ['🕰️', 'prop'], cloud: ['☁️', 'sky'], 'coffee cup': ['☕', 'prop'],
  compass: ['🧭', 'prop'], computer: ['🖥️', 'stand'], cookie: ['🍪', 'ball'], cooler: ['🧊', 'prop'], couch: ['🛋️', 'stand'], cow: ['🐄', 'walk'],
  crab: ['🦀', 'walk'], crayon: ['🖍️', 'prop'], crocodile: ['🐊', 'walk'], crown: ['👑', 'prop'], 'cruise ship': ['🛳️', 'swim'], cup: ['🥤', 'prop'],
  diamond: ['💎', 'prop'], dishwasher: ['🧺', 'stand'], 'diving board': ['🏊', 'stand'], dog: ['🐕', 'walk'], dolphin: ['🐬', 'swim'], donut: ['🍩', 'ball'],
  door: ['🚪', 'stand'], dragon: ['🐉', 'fly'], dresser: ['🗄️', 'stand'], drill: ['🔧', 'prop'], drums: ['🥁', 'prop'], duck: ['🦆', 'walk'],
  dumbbell: ['🏋️', 'prop'], ear: ['👂', 'prop'], elbow: ['💪', 'prop'], elephant: ['🐘', 'walk'], envelope: ['✉️', 'drift'], eraser: ['🧽', 'prop'],
  eye: ['👁️', 'prop'], eyeglasses: ['👓', 'prop'], face: ['🙂', 'ball'], fan: ['🪭', 'prop'], feather: ['🪶', 'drift'], fence: ['🚧', 'stand'],
  finger: ['👆', 'prop'], 'fire hydrant': ['🧯', 'stand'], fireplace: ['🔥', 'stand'], firetruck: ['🚒', 'drive'], fish: ['🐟', 'swim'], flamingo: ['🦩', 'walk'],
  flashlight: ['🔦', 'prop'], 'flip flops': ['🩴', 'prop'], 'floor lamp': ['💡', 'stand'], flower: ['🌸', 'stand'], 'flying saucer': ['🛸', 'fly'], foot: ['🦶', 'prop'],
  fork: ['🍴', 'prop'], frog: ['🐸', 'hop'], 'frying pan': ['🍳', 'prop'], garden: ['🌷', 'stand'], 'garden hose': ['🪢', 'prop'], giraffe: ['🦒', 'walk'],
  goatee: ['🧔', 'prop'], 'golf club': ['🏌️', 'prop'], grapes: ['🍇', 'prop'], grass: ['🌱', 'stand'], guitar: ['🎸', 'prop'], hamburger: ['🍔', 'prop'],
  hammer: ['🔨', 'prop'], hand: ['✋', 'prop'], harp: ['🎼', 'stand'], hat: ['🎩', 'prop'], headphones: ['🎧', 'prop'], hedgehog: ['🦔', 'walk'],
  helicopter: ['🚁', 'fly'], helmet: ['⛑️', 'prop'], 'hockey puck': ['⚫', 'ball'], 'hockey stick': ['🏒', 'prop'], horse: ['🐎', 'walk'], hospital: ['🏥', 'stand'],
  'hot air balloon': ['🎈', 'rise'], 'hot dog': ['🌭', 'prop'], 'hot tub': ['🛁', 'stand'], hourglass: ['⏳', 'prop'], house: ['🏠', 'stand'], 'house plant': ['🪴', 'stand'],
  hurricane: ['🌀', 'spin'], 'ice cream': ['🍦', 'prop'], jacket: ['🧥', 'prop'], jail: ['🏢', 'stand'], kangaroo: ['🦘', 'hop'], key: ['🔑', 'prop'],
  keyboard: ['⌨️', 'prop'], knee: ['🦵', 'prop'], knife: ['🍴', 'prop'], ladder: ['🪜', 'stand'], lantern: ['🏮', 'stand'], laptop: ['💻', 'prop'],
  leaf: ['🍃', 'drift'], leg: ['🦵', 'prop'], 'light bulb': ['💡', 'prop'], lighter: ['🔥', 'prop'], lighthouse: ['🗼', 'stand'], lightning: ['⚡', 'sky'],
  lion: ['🦁', 'walk'], lipstick: ['💄', 'prop'], lobster: ['🦞', 'walk'], lollipop: ['🍭', 'prop'], mailbox: ['📫', 'stand'], map: ['🗺️', 'prop'],
  marker: ['🖊️', 'prop'], matches: ['🔥', 'prop'], megaphone: ['📣', 'prop'], mermaid: ['🧜', 'swim'], microphone: ['🎤', 'prop'], microwave: ['📺', 'stand'],
  monkey: ['🐒', 'walk'], moon: ['🌙', 'sky'], mosquito: ['🦟', 'fly'], motorbike: ['🏍️', 'drive'], mountain: ['⛰️', 'stand'], mouse: ['🐁', 'walk'],
  moustache: ['🥸', 'prop'], mouth: ['👄', 'prop'], mug: ['☕', 'prop'], mushroom: ['🍄', 'stand'], nail: ['📌', 'prop'], necklace: ['📿', 'prop'],
  nose: ['👃', 'prop'], ocean: ['🌊', 'stand'], octopus: ['🐙', 'swim'], onion: ['🧅', 'ball'], oven: ['🔥', 'stand'], owl: ['🦉', 'fly'],
  paintbrush: ['🖌️', 'prop'], 'paint can': ['🪣', 'prop'], 'palm tree': ['🌴', 'stand'], panda: ['🐼', 'walk'], pants: ['👖', 'prop'], 'paper clip': ['📎', 'prop'],
  parachute: ['🪂', 'drift'], parrot: ['🦜', 'fly'], passport: ['📘', 'prop'], peanut: ['🥜', 'prop'], pear: ['🍐', 'ball'], peas: ['🫛', 'prop'],
  pencil: ['✏️', 'prop'], penguin: ['🐧', 'walk'], piano: ['🎹', 'stand'], 'pickup truck': ['🛻', 'drive'], 'picture frame': ['🖼️', 'prop'], pig: ['🐖', 'walk'],
  pillow: ['🛏️', 'prop'], pineapple: ['🍍', 'prop'], pizza: ['🍕', 'prop'], pliers: ['🔧', 'prop'], 'police car': ['🚓', 'drive'], pond: ['💧', 'stand'],
  pool: ['🏊', 'stand'], popsicle: ['🍡', 'prop'], postcard: ['💌', 'drift'], potato: ['🥔', 'ball'], 'power outlet': ['🔌', 'prop'], purse: ['👛', 'prop'],
  rabbit: ['🐇', 'hop'], raccoon: ['🦝', 'walk'], radio: ['📻', 'prop'], rain: ['🌧️', 'fall'], rainbow: ['🌈', 'sky'], rake: ['🧹', 'prop'],
  'remote control': ['📱', 'prop'], rhinoceros: ['🦏', 'walk'], river: ['🏞️', 'stand'], 'roller coaster': ['🎢', 'stand'], rollerskates: ['🛼', 'drive'], sailboat: ['⛵', 'swim'],
  sandwich: ['🥪', 'prop'], saw: ['🪚', 'prop'], saxophone: ['🎷', 'prop'], 'school bus': ['🚌', 'drive'], scissors: ['✂️', 'prop'], scorpion: ['🦂', 'walk'],
  screwdriver: ['🪛', 'prop'], 'sea turtle': ['🐢', 'swim'], 'see saw': ['🛝', 'stand'], shark: ['🦈', 'swim'], sheep: ['🐑', 'walk'], shoe: ['👟', 'prop'],
  shorts: ['🩳', 'prop'], shovel: ['⛏️', 'prop'], sink: ['🚰', 'stand'], skateboard: ['🛹', 'drive'], skyscraper: ['🏙️', 'stand'], 'sleeping bag': ['🛌', 'prop'],
  'smiley face': ['😀', 'ball'], snail: ['🐌', 'walk'], snake: ['🐍', 'slither'], snorkel: ['🤿', 'prop'], snowflake: ['❄️', 'fall'], snowman: ['⛄', 'stand'],
  'soccer ball': ['⚽', 'ball'], sock: ['🧦', 'prop'], speedboat: ['🚤', 'swim'], spider: ['🕷️', 'walk'], spoon: ['🥄', 'prop'], squirrel: ['🐿️', 'walk'],
  stairs: ['🪜', 'stand'], star: ['⭐', 'sky'], steak: ['🥩', 'prop'], stereo: ['📻', 'prop'], stethoscope: ['🩺', 'prop'], stitches: ['🩹', 'prop'],
  'stop sign': ['🛑', 'stand'], stove: ['🔥', 'stand'], strawberry: ['🍓', 'prop'], streetlight: ['💡', 'stand'], 'string bean': ['🫛', 'prop'], submarine: ['🛥️', 'swim'],
  suitcase: ['🧳', 'prop'], sun: ['☀️', 'sky'], swan: ['🦢', 'swim'], sweater: ['🧥', 'prop'], 'swing set': ['🛝', 'stand'], syringe: ['💉', 'prop'],
  table: ['🪵', 'stand'], teapot: ['🫖', 'prop'], 'teddy-bear': ['🧸', 'prop'], telephone: ['☎️', 'prop'], television: ['📺', 'stand'], 'tennis racquet': ['🎾', 'prop'],
  tent: ['⛺', 'stand'], 'The Eiffel Tower': ['🗼', 'stand', 'the Eiffel Tower'], 'The Great Wall of China': ['🧱', 'stand', 'the Great Wall of China'], 'The Mona Lisa': ['🖼️', 'stand', 'the Mona Lisa'],
  tiger: ['🐅', 'walk'], toaster: ['🍞', 'prop'], toe: ['🦶', 'prop'], toilet: ['🚽', 'stand'], tooth: ['🦷', 'prop'], toothbrush: ['🪥', 'prop'],
  toothpaste: ['🪥', 'prop'], tornado: ['🌪️', 'spin'], tractor: ['🚜', 'drive'], 'traffic light': ['🚦', 'stand'], train: ['🚂', 'drive'], tree: ['🌳', 'stand'],
  trombone: ['🎺', 'prop'], truck: ['🚚', 'drive'], trumpet: ['🎺', 'prop'], 't-shirt': ['👕', 'prop'], umbrella: ['☂️', 'drift'], underwear: ['🩲', 'prop'],
  van: ['🚐', 'drive'], vase: ['🏺', 'prop'], violin: ['🎻', 'prop'], 'washing machine': ['🧺', 'stand'], watermelon: ['🍉', 'ball'], waterslide: ['🛝', 'stand'],
  whale: ['🐋', 'swim'], wheel: ['🛞', 'ball'], windmill: ['🌬️', 'stand'], 'wine bottle': ['🍾', 'prop', 'a bottle'], 'wine glass': ['🥛', 'prop', 'a glass'], wristwatch: ['⌚', 'prop'],
  yoga: ['🧘', 'walk', 'a person'], zebra: ['🦓', 'walk'],
};
// things left to the shape tools (and things not drawn here)
const SKIP = new Set(['circle', 'square', 'triangle', 'hexagon', 'octagon', 'line', 'squiggle', 'zigzag', 'animal migration', 'camouflage', 'spreadsheet',
  'rifle', 'sword', 'cannon', 'axe', 'skull']);
// categories that the hand-made doodle art already draws beautifully
export const NATIVE = { house: 'house', sun: 'sun', tree: 'tree', flower: 'flower', 'smiley face': 'smiley', cloud: 'cloud', star: 'star' };

export function sketchInfo(cat) {
  const t = T[cat];
  if (!t) return null;
  const [e, b, n] = t;
  return { emoji: e, beh: b, name: n || (/^[aeiou]/i.test(cat) ? 'an ' : 'a ') + cat };
}
// body for the physics world
export const SKETCH_BODY = { walk: 'walker', hop: 'walker', slither: 'walker', drive: 'walker', ball: 'ball', prop: 'prop', stand: 'block' };

// strokes (notes objects) → { cat, p, second } or null
export function recognizeSketch(strokes) {
  const net = netNow('sketchnet');
  if (!net) return null;
  const s = strokes.filter((x) => !x.hl && x.pts && x.pts.length);
  if (!s.length) return null;
  const img = rasterize(s.map((x) => x.pts), { box: 22, half: 0.65 });
  const top = topK(classify(net, img), 3);
  const first = top[0], cat = net.cats[first.i];
  return { cat, p: first.p, second: net.cats[top[1].i], p2: top[1].p, skip: SKIP.has(cat), known: !!T[cat] };
}

// ---------- drawing the living thing ----------
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
export function drawSketchThing(ctx, cat, x, y, w, h, t, st) {
  const info = sketchInfo(cat);
  if (!info) return;
  const size = Math.max(22, Math.min(260, Math.max(w, h) * 1.05));
  const b = info.beh;
  let dx = 0, dy = 0, rot = 0, sx = 1, sy = 1;
  const ph = (st && st.phase) || 0;
  if (b === 'walk' || b === 'drive') { dy = -Math.abs(Math.sin(ph * 2)) * size * (b === 'walk' ? 0.06 : 0.015); rot = b === 'walk' ? Math.sin(ph * 2) * 0.06 : 0; }
  if (b === 'hop') { const k = Math.abs(Math.sin(ph)); dy = -k * size * 0.35; sy = 1 - (1 - k) * 0.12; sx = 1 + (1 - k) * 0.08; }
  if (b === 'slither') { rot = Math.sin(ph * 3) * 0.08; sx = 1 + Math.sin(ph * 3) * 0.06; }
  if (b === 'swim') { dy = Math.sin(t * 2 + x * 0.01) * size * 0.06; rot = Math.sin(t * 2 + x * 0.01) * 0.08; }
  if (b === 'fly') { rot = Math.sin(t * 6) * 0.06; sy = 1 + Math.sin(t * 18) * 0.05; }
  if (b === 'sky') { sx = sy = 1 + Math.sin(t * 2) * 0.04; }
  if (b === 'spin') rot = t * 4;
  if (b === 'drift') rot = Math.sin(t * 1.3) * 0.25;
  const face = st && st.dir === 1 ? -1 : 1; // emoji animals mostly face left; turn them to face the way they go
  ctx.save();
  if (b === 'sky' && (cat === 'sun' || cat === 'star' || cat === 'lightning' || cat === 'moon')) {
    const g = ctx.createRadialGradient(x, y, size * 0.1, x, y, size * 0.9);
    g.addColorStop(0, 'rgba(255,220,120,0.35)'); g.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, size * 0.9, 0, 7); ctx.fill();
  }
  // soft shadow on the ground for things that stand or move on it
  if (['walk', 'hop', 'drive', 'slither', 'stand', 'prop', 'ball'].includes(b)) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(x, y + size * 0.46, size * 0.36 * (1 + dy / size), size * 0.07, 0, 0, 7); ctx.fill();
  }
  ctx.translate(x + dx, y + dy);
  ctx.rotate(rot);
  ctx.scale(sx * (['walk', 'hop', 'drive', 'swim', 'slither', 'fly'].includes(b) ? face : 1), sy);
  ctx.font = `${size}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(info.emoji, 0, size * 0.04);
  ctx.restore();
  if (b === 'fall' && (cat === 'rain' || cat === 'snowflake')) {
    // a little weather under it
    ctx.save();
    ctx.fillStyle = cat === 'rain' ? 'rgba(120,180,255,0.8)' : 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 9; i++) {
      const px = x + ((i * 37) % 100 - 50) / 100 * size, py = y + size * 0.4 + ((t * 120 + i * 31) % (size * 1.4));
      ctx.beginPath();
      if (cat === 'rain') ctx.ellipse(px, py, 1.5, 4, 0, 0, 7); else ctx.arc(px, py, 2.2, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }
}
