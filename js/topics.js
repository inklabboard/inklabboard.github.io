// Topics: when your notes talk about a person, place, event, animal, invention… a picture card
// appears in the playground. The picture is sketched in pencil first, then fills with colour.
// People show their lifespan, places get a pin on a small world map, events their dates, and
// everything with dates lands on a shared timeline at the bottom. Cards can be dragged; tap one
// to read more; × hides it. Remove the words from the notes and the card goes away.
//
// Data: Wikipedia page summaries and Wikidata facts (free, no key). Only the words that look like
// a topic are looked up, and results are cached in the browser. Offline, nothing appears.

import { TOPIC_SKIP } from './follow.js';
import { WORDS } from './lexicon.js';

const CACHE_KEY = 'inklab-topics-v2';
const MAP_URL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/Equirectangular_projection_SW.jpg/500px-Equirectangular_projection_SW.jpg';
const STOP = new Set(('i a an the this that these those it he she they we you my our your his her their today yesterday tomorrow ' +
  'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december ' +
  'agenda homework notes note warm warmup review quiz test exam objective objectives goal goals lesson class recap summary introduction intro ' +
  'example examples practice exercise exercises question questions answer answers title date name todo reminder reminders vocab vocabulary ' +
  'definition definitions key points chapter unit section page part step steps topic topics hello hi ok okay yes no and or but so then also ' +
  'what who when where why how mr mrs ms dr chapter project group groups due read write draw graph solve find show explain compare').split(/\s+/));
const COMMON = new Set(WORDS);
// classroom words that name no particular thing
const GENERIC = new Set(('experiment theory process method result system problem solution concept reason example question information '
  + 'structure function property properties material object amount number value factor effect cause change type kind form level stage '
  + 'model idea topic subject lesson study research data evidence pattern rule law fact detail part piece section unit chapter term '
  + 'particle particles barrier barriers equation formula answer total').split(' '));
const KIND = {
  person: { icon: '👤', label: 'Person', color: '#4aa3ff' },
  place: { icon: '📍', label: 'Place', color: '#3ddc97' },
  event: { icon: '📅', label: 'Event', color: '#ff9f43' },
  life: { icon: '🌿', label: 'Living thing', color: '#7ee081' },
  space: { icon: '🪐', label: 'Space', color: '#c08bff' },
  thing: { icon: '✨', label: 'Topic', color: '#ffd23f' },
};
const EVENT_TYPES = new Set(['Q178561', 'Q198', 'Q1190554', 'Q13418847', 'Q645883', 'Q124734', 'Q8065', 'Q3839081', 'Q7283', 'Q2001676', 'Q131569', 'Q1656682', 'Q350604', 'Q3024240']);
const SPACE_TYPES = new Set(['Q634', 'Q523', 'Q3504248', 'Q2537', 'Q128207', 'Q318', 'Q3863', 'Q1022867', 'Q83373', 'Q17444909']);

const CJK = /[㐀-鿿]/;
const fmtYear = (y) => (y == null ? '' : y < 0 ? `${-y} BC` : y < 1000 ? `AD ${y}` : String(y));
const easeOut = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

// ---------- finding topic words in the notes ----------
export function extractCandidates(lines) {
  const out = [];
  const add = (q, mode) => {
    q = q.replace(/^[\s"'“”‘’(\[]+|[\s"'“”‘’)\].,:;!?]+$/g, '').replace(/\s+/g, ' ');
    if (!q || q.length < 3 || q.length > 60) return;
    if (STOP.has(q.toLowerCase())) return;
    if (/\d{3,}|[=+*/^<>]|\d\s*[a-z]\b/i.test(q) && !/^\w+ \d+$/.test(q)) return;
    if (!out.some((o) => o.q.toLowerCase() === q.toLowerCase())) out.push({ q, mode });
  };
  for (const raw of lines) for (let line of String(raw).split(/\n/)) {
    line = line.trim();
    if (!line || /[=]/.test(line)) continue;
    if (TOPIC_SKIP.some((re) => re.test(line))) continue; // graphs and 3D solids are handled elsewhere
    if (CJK.test(line)) {
      const runs = line.match(/[㐀-鿿·]{2,10}/g) || [];
      if (runs.length === 1 && line.replace(/[\s，。、！？：:,.!?]/g, '').length <= 10) add(runs[0], 'line');
      continue;
    }
    const words = line.replace(/[^\p{L}\p{M}'’\- .]/gu, ' ').trim().split(/\s+/).filter(Boolean);
    // a short line is a topic by itself ("volcanoes", "abraham lincoln", "the great wall of china")
    if (words.length >= 1 && words.length <= 5 && !/[.!?]\s/.test(line)) {
      const meaningful = words.filter((w) => !STOP.has(w.toLowerCase()));
      if (meaningful.length) add(words.join(' '), 'line');
    }
    // key terms in ordinary sentences: words that are not everyday words
    // ("the mitochondria is the powerhouse of the cell" → mitochondria)
    {
      const lw = line.toLowerCase().replace(/[^\p{L}\p{M}'’\- ]/gu, ' ').split(/\s+/).filter(Boolean);
      const rare = (w) => w.length >= 5 && !STOP.has(w) && !COMMON.has(w) && !COMMON.has(w.replace(/(es|s)$/, '')) && !/['’]/.test(w)
        && !GENERIC.has(w.replace(/s$/, '')) && !/(ness|ful|less|able|ible|ably|ibly|ingly|edly)$/.test(w);
      let n = 0;
      for (let k = 0; k < lw.length && n < 3; k++) {
        if (!rare(lw[k])) continue;
        // a two-word term first ("cell membrane", "solar system"), then the word itself
        const nxt = lw[k + 1], prv = lw[k - 1];
        if (prv && !STOP.has(prv) && !COMMON.has(prv) && prv.length >= 3) add(prv + ' ' + lw[k], 'term');
        if (nxt && !STOP.has(nxt) && !COMMON.has(nxt) && nxt.length >= 3) add(lw[k] + ' ' + nxt, 'term');
        add(lw[k], 'term'); n++;
      }
    }
    // "… about X", "the life of X"
    const ab = line.match(/\b(?:about|meet|learn(?:ing)?\s+about|stud(?:y|ying)|the\s+life\s+of|biography\s+of|who\s+was|what\s+(?:is|was|are|were))\s+(?:the\s+)?([\p{L}'’\-, ]{3,80}?)(?=[.;:!?]|$|\s+(?:who|which|in|on|at|during|because|with|from|to)\b)/iu);
    if (ab) for (const part of ab[1].split(/\s*,\s*|\s+and\s+/)) if (part.split(/\s+/).length <= 5) add(part.replace(/^(?:the|a|an)\s+/i, ''), 'about');
    // Capitalised names inside sentences: "Marie Curie", "Battle of Hastings", "Leonardo da Vinci"
    const re = /\b([A-Z][\p{L}'’\-]+(?:\s+(?:of|the|de|da|di|del|van|von|der|la|le|al|bin|ibn|and|du)?\s*[A-Z][\p{L}'’\-.]+)*)/gu;
    let m;
    while ((m = re.exec(line))) {
      const name = m[1];
      const n = name.split(/\s+/).length;
      const start = m.index === 0 || /[.!?:]\s*$/.test(line.slice(0, m.index));
      if (n === 1 && name.length < 4) continue;
      // a sentence's first word is only kept if it turns out to be a person, place or event
      add(name.replace(/^The\s+(?=\S+\s+\S)/, ''), n > 1 ? 'name' : start ? 'start' : 'word');
    }
  }
  // a long paragraph should not flood the board: keep the first few key terms
  let terms = 0;
  return out.filter((c) => c.mode !== 'term' || ++terms <= 10);
}

// ---------- looking things up ----------
async function getJSON(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw Object.assign(new Error('http ' + r.status), { status: r.status });
  return r.json();
}
const claimIds = (c, p) => ((c && c[p]) || []).map((x) => x.mainsnak && x.mainsnak.datavalue && x.mainsnak.datavalue.value && x.mainsnak.datavalue.value.id).filter(Boolean);
const claimYear = (c, p) => {
  const v = c && c[p] && c[p][0] && c[p][0].mainsnak && c[p][0].mainsnak.datavalue && c[p][0].mainsnak.datavalue.value;
  if (!v || !v.time) return null;
  const y = parseInt(v.time, 10);
  return isFinite(y) ? y : null;
};
const sizedThumb = (s) => {
  const img = s.thumbnail && s.thumbnail.source;
  if (!img) return null;
  const clean = img.split('?')[0];
  // Wikimedia serves standard thumbnail widths; 500 px is plenty for a card
  if (s.originalimage && s.originalimage.width && s.originalimage.width <= 500) return s.originalimage.source.split('?')[0];
  return /\/\d+px-/.test(clean) ? clean.replace(/\/\d+px-/, '/500px-') : clean;
};

export async function lookupTopic(c) {
  const lang = CJK.test(c.q) ? 'zh' : 'en';
  const base = `https://${lang}.wikipedia.org`;
  const summary = async (title) => {
    try { return await getJSON(`${base}/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}?redirect=true`); }
    catch (e) { if (e.status === 404) return null; throw e; }
  };
  let s = await summary(c.mode === 'line' || c.mode === 'about' ? c.q.charAt(0).toUpperCase() + c.q.slice(1) : c.q);
  if (!s || s.type !== 'standard') {
    if (c.mode === 'word' || c.mode === 'start' || c.mode === 'term') return null; // a single word must be an exact article
    const sr = await getJSON(`${base}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(c.q)}&srlimit=1&format=json&origin=*`);
    const hit = sr.query && sr.query.search && sr.query.search[0];
    if (!hit) return null;
    // the article has to be about these words, not just mention them
    const words = c.q.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
    const title = hit.title.toLowerCase();
    if (lang === 'en' && words.length && !words.every((w) => title.includes(w.replace(/s$/, '')))) return null;
    s = await summary(hit.title);
    if (!s || s.type !== 'standard') return null;
  }
  if (/disambiguation|topics referred to by the same term|Wikimedia list article/i.test(s.description || '')) return null;
  // and the article must be about that word (mitochondria → Mitochondrion is fine, store → Retail is not)
  if (c.mode === 'term') { const t = s.title.toLowerCase(), q = c.q.toLowerCase(); if (!t.startsWith(q.slice(0, Math.min(5, q.length - 1)))) return null; }
  // a plain word in a sentence means the thing, not a film, band or surname of that name
  if (c.mode === 'term' && /\b(film|album|song|single|band|surname|given name|television|tv series|video game|novel|magazine|newspaper|company|brand|rapper|singer|musician|footballer|wrestler)\b/i.test(s.description || '')) return null;
  const img = sizedThumb(s);
  if (!img && c.mode !== 'name') return null; // the picture is the point
  const d = {
    key: lang + ':' + s.title, title: s.title, lang, desc: s.description || '', extract: s.extract || '',
    img, url: s.content_urls && s.content_urls.desktop && s.content_urls.desktop.page, kind: 'thing',
    start: null, end: null, coords: s.coordinates ? [s.coordinates.lat, s.coordinates.lon] : null,
  };
  if (s.wikibase_item) {
    try {
      const w = await getJSON(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${s.wikibase_item}&props=claims&format=json&origin=*`);
      const cl = w.entities && w.entities[s.wikibase_item] && w.entities[s.wikibase_item].claims;
      const types = claimIds(cl, 'P31');
      if (types.includes('Q5')) { d.kind = 'person'; d.start = claimYear(cl, 'P569'); d.end = claimYear(cl, 'P570'); }
      else if (types.includes('Q16521') || types.includes('Q55983715') || claimIds(cl, 'P105').length || cl.P171 || cl.P225 ||
        /\b(mammal|bird|reptile|amphibian|fish|insect|spider|plant|tree|flower|fungus|species|genus|animal|organism|cell|organelle)\b/i.test(d.desc)) d.kind = 'life';
      else if (types.some((t) => SPACE_TYPES.has(t)) || /planet|star|galaxy|moon|comet|asteroid|nebula/i.test(d.desc)) d.kind = 'space';
      else if (types.some((t) => EVENT_TYPES.has(t)) || cl.P580 || cl.P585) {
        d.kind = 'event';
        d.start = claimYear(cl, 'P580') ?? claimYear(cl, 'P585');
        d.end = claimYear(cl, 'P582');
      } else if (cl.P625 || d.coords) {
        d.kind = 'place';
        const v = cl.P625 && cl.P625[0].mainsnak.datavalue && cl.P625[0].mainsnak.datavalue.value;
        if (v && v.globe && !/Q2$/.test(v.globe)) d.coords = null; // not on Earth
        else if (v) d.coords = [v.latitude, v.longitude];
        d.start = claimYear(cl, 'P571');
      } else { d.start = claimYear(cl, 'P571') ?? claimYear(cl, 'P575'); }
    } catch { /* facts are optional */ }
  }
  if (c.mode === 'start' && !['person', 'place', 'event'].includes(d.kind)) return null;
  return d;
}

// ---------- the cards ----------
export class Topics {
  constructor(app) {
    this.app = app;
    this.cards = new Map(); // key -> card
    this.inflight = new Set();
    this.dismissed = new Set();
    this.drag = null;
    this.order = [];
    try { this.cache = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { this.cache = {}; }
    this.cache.q = this.cache.q || {}; // candidate -> key | ''
    this.cache.d = this.cache.d || {}; // key -> data
    this.map = null;
  }
  get P() { return this.app.playground; }
  get N() { return this.app.notes; }
  enabled() { return this.app.layout === 'notes' && this.app.settings.topics !== false && !!this.P; }
  save() {
    try {
      const keys = Object.keys(this.cache.q);
      if (keys.length > 600) for (const k of keys.slice(0, keys.length - 500)) delete this.cache.q[k];
      localStorage.setItem(CACHE_KEY, JSON.stringify(this.cache));
    } catch { /* full storage: keep going without the cache */ }
  }
  changed() {
    clearTimeout(this.t);
    this.t = setTimeout(() => this.scan(), 900);
  }
  scan() {
    if (!this.enabled()) { if (this.cards.size) { this.cards.clear(); this.P && this.P.dirty(); } return; }
    // typed text that is still being edited is read once it settles
    const texts = this.N.objects.filter((o) => o.type === 'text' && o.text && !o.link).map((o) => o.text)
      .concat(this.N.objects.filter((o) => o.type === 'stroke' && o.hw && o.hw.text).map((o) => o.hw.text)); // handwritten words too
    // lines that already became a graph, solid or simulation only give named topics, not key terms
    const linked = this.N.objects.filter((o) => o.type === 'text' && o.text && o.link && !o.link.chem).map((o) => o.text);
    const cands = extractCandidates(texts).concat(extractCandidates(linked).filter((c) => c.mode !== 'term'));
    const wanted = [];
    for (const c of cands) {
      const ck = c.mode + ':' + c.q.toLowerCase();
      if (ck in this.cache.q) {
        const k = this.cache.q[ck];
        if (k && this.cache.d[k] && !wanted.includes(k)) wanted.push(k);
        continue;
      }
      if (this.inflight.has(ck) || this.inflight.size > 4) continue;
      this.inflight.add(ck);
      lookupTopic(c).then((d) => {
        this.cache.q[ck] = d ? d.key : '';
        if (d) this.cache.d[d.key] = d;
        this.save();
      }).catch(() => { /* offline or rate limited: try again on the next change */ })
        .finally(() => { this.inflight.delete(ck); this.changed(); });
    }
    // one card per article; a name inside a longer phrase can point to the same one
    let changed = false;
    for (const k of [...this.cards.keys()]) if (!wanted.includes(k)) { this.cards.delete(k); changed = true; }
    for (const k of [...this.dismissed]) if (!wanted.includes(k)) this.dismissed.delete(k);
    for (const k of wanted) if (!this.cards.has(k) && !this.dismissed.has(k)) { this.cards.set(k, this.makeCard(this.cache.d[k])); changed = true; }
    this.order = wanted.filter((k) => this.cards.has(k));
    if (changed) { this.P.dirty(); this.layout(); if (this.app.follow && this.P.objects.some((o) => o.type !== 'stroke')) this.app.follow.arrange(); }
  }
  makeCard(d) {
    const c = { d, born: performance.now(), off: [0, 0], open: false, img: null, sketch: null, ready: 0 };
    if (d.img) {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => { c.img = im; c.sketch = makeSketch(im); c.ready = performance.now(); this.P.dirty(); };
      im.onerror = () => { c.ready = performance.now(); this.P.dirty(); };
      im.src = d.img;
    } else c.ready = performance.now();
    if (d.kind === 'place' && d.coords && !this.map) {
      const m = new Image();
      m.crossOrigin = 'anonymous';
      m.onload = () => { this.map = m; this.P.dirty(); };
      m.src = MAP_URL;
      this.map = 'loading';
    }
    return c;
  }
  active() {
    if (!this.enabled() || !this.cards.size) return false;
    const now = performance.now();
    for (const c of this.cards.values()) if (!c.ready || now - c.ready < 2600 || now - c.born < 2600) return true;
    return !!this.drag;
  }

  // ---------- layout ----------
  layout() {
    const P = this.P, list = this.order.map((k) => this.cards.get(k)).filter(Boolean);
    // an empty playground becomes a gallery; next to graphs, solids or drawings the cards keep to the right
    const busy = P.objects.length > 0 || (this.app.living && this.app.living.entries.size > 0);
    const top = 58, bottom = (this.timeline() ? this.floor() - 96 : this.floor()) - 8;
    const areaW = busy ? Math.max(190, Math.min(280, P.W * 0.34)) : P.W - 36;
    const areaH = bottom - top;
    const sizeOf = (c, W, compact) => {
      const imgH = c.d.img && !compact ? Math.round(W * 0.72) : 0;
      const mapH = c.d.kind === 'place' && c.d.coords && !compact ? Math.round((W - 20) * 0.5) + 8 : 0;
      return { imgH, mapH, h: imgH + (compact ? 74 : 84) + (c.open ? 120 : 0) + mapH };
    };
    // the biggest cards that still fit
    let best = null;
    for (const compact of [false, true]) {
      for (let cols = 1; cols <= 5 && !best; cols++) {
        const W = Math.min(compact ? 250 : 270, (areaW - (cols - 1) * 12) / cols);
        if (W < 150) break;
        const colH = new Array(cols).fill(0);
        list.forEach((c) => { const k = colH.indexOf(Math.min(...colH)); colH[k] += sizeOf(c, W, compact).h + 12; });
        if (Math.max(...colH) - 12 <= areaH) best = { cols, W, compact };
      }
      if (best) break;
    }
    if (!best) best = { cols: Math.max(1, Math.floor(areaW / 162)), W: 150, compact: true };
    const { cols, W, compact } = best;
    const totalW = cols * W + (cols - 1) * 12;
    const left = busy ? P.W - totalW - 18 : (P.W - totalW) / 2;
    this.reserve = busy && list.length ? totalW + 30 : 0; // living things keep out of this column
    const colH = new Array(cols).fill(top);
    for (const c of list) {
      const k = colH.indexOf(Math.min(...colH));
      const sz = sizeOf(c, W, compact);
      c.box = { x: left + k * (W + 12) + c.off[0], y: colH[k] + c.off[1], w: W, h: sz.h, imgH: sz.imgH, compact, mapH: sz.mapH };
      colH[k] += sz.h + 12;
    }
    return list;
  }
  // just above the AI orb / toolbar
  floor() {
    const P = this.P;
    let f = P.H - 96;
    const orb = P.el.querySelector('.orb');
    if (orb && P.canvas) {
      const t = orb.getBoundingClientRect().top - P.canvas.getBoundingClientRect().top;
      if (t > P.H * 0.5) f = Math.min(f, t - 10);
    }
    return f;
  }
  timeline() {
    const items = this.order.map((k) => this.cards.get(k)).filter((c) => c && c.d.start != null);
    return items.length >= 2 ? items : null;
  }

  // ---------- interaction (screen coordinates) ----------
  hit(X, Y) {
    if (!this.enabled()) return null;
    const list = this.layout();
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i].box;
      if (b && X >= b.x && X <= b.x + b.w && Y >= b.y && Y <= b.y + b.h) return list[i];
    }
    return null;
  }
  grab(X, Y) {
    const c = this.hit(X, Y);
    if (!c) return false;
    const b = c.box;
    if (X > b.x + b.w - 26 && Y < b.y + 26) { this.dismissed.add(c.d.key); this.cards.delete(c.d.key); this.order = this.order.filter((k) => k !== c.d.key); this.P.dirty(); return true; }
    this.drag = { c, X, Y, off: c.off.slice(), moved: false };
    return true;
  }
  move(X, Y) {
    const g = this.drag;
    if (!g) return;
    if (Math.hypot(X - g.X, Y - g.Y) > 5) g.moved = true;
    g.c.off = [g.off[0] + X - g.X, g.off[1] + Y - g.Y];
    this.P.dirty();
  }
  release() {
    const g = this.drag;
    this.drag = null;
    if (g && !g.moved) { g.c.open = !g.c.open; this.P.dirty(); }
  }

  // ---------- drawing ----------
  draw(ctx) {
    if (!this.enabled() || !this.cards.size) return;
    const now = performance.now();
    const list = this.layout();
    ctx.save();
    const tl = this.timeline();
    if (tl) this.drawTimeline(ctx, tl, now);
    for (const c of list) this.drawCard(ctx, c, now);
    ctx.restore();
  }
  drawCard(ctx, c, now) {
    const { x, y, w, h, imgH, compact, mapH } = c.box;
    const d = c.d, K = KIND[d.kind] || KIND.thing;
    const grow = easeOut((now - c.born) / 450);
    ctx.save();
    ctx.globalAlpha = grow;
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(0.94 + 0.06 * grow, 0.94 + 0.06 * grow); ctx.translate(-(x + w / 2), -(y + h / 2));
    // paper card
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.fillStyle = 'rgba(28,32,44,0.94)';
    rr(ctx, x, y, w, h, 14); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 14); ctx.stroke();
    let ty = y + 12;
    let tx = x + 12, tw = w - 24;
    // picture: sketched in pencil, then coloured
    if (d.img) {
      if (compact) {
        const s = 58;
        this.drawPicture(ctx, c, x + 10, y + 10, s, s, now, 10);
        tx = x + s + 20; tw = w - s - 30;
      } else {
        this.drawPicture(ctx, c, x + 8, y + 8, w - 16, imgH - 8, now, 10);
        ty = y + imgH + 8;
      }
    }
    // kind badge, title, facts
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    ctx.fillStyle = K.color;
    ctx.fillText(`${K.icon} ${K.label.toUpperCase()}`, tx, ty);
    ty += 15;
    ctx.fillStyle = '#ffffff'; ctx.font = `800 ${compact ? 14 : 16}px Inter, system-ui, sans-serif`;
    ty = wrap(ctx, d.title, tx, ty, tw, compact ? 17 : 20, 2);
    const fact = facts(d);
    ctx.font = '600 11.5px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,226,120,0.95)';
    if (fact) ty = wrap(ctx, fact, tx, ty + 1, tw, 15, 1);
    ctx.font = '500 11.5px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.72)';
    if (d.desc) ty = wrap(ctx, cap(d.desc), tx, ty + 1, compact ? tw : w - 24, 15, compact ? 1 : 2);
    if (c.open && d.extract) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ty = wrap(ctx, d.extract, x + 12, ty + 6, w - 24, 15, 7);
      ctx.font = '500 9.5px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillText('Text & picture: Wikipedia / Wikimedia Commons', x + 12, ty + 4);
    }
    // place: a pin on a small world map
    if (mapH && this.map && this.map !== 'loading') {
      const mx = x + 10, my = y + h - mapH - 2, mw = w - 20, mh = mapH - 8;
      ctx.save(); rr(ctx, mx, my, mw, mh, 8); ctx.clip();
      ctx.globalAlpha = grow * 0.9; ctx.drawImage(this.map, mx, my, mw, mh); ctx.restore();
      const [lat, lon] = d.coords;
      const px = mx + ((lon + 180) / 360) * mw, py = my + ((90 - lat) / 180) * mh;
      const pulse = (now / 1000) % 1.6 / 1.6;
      ctx.strokeStyle = `rgba(255,90,95,${1 - pulse})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 3 + pulse * 12, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ff5a5f'; ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // close
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '600 14px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('×', x + w - 13, y + 13);
    ctx.restore();
  }
  drawPicture(ctx, c, x, y, w, h, now, r) {
    ctx.save();
    rr(ctx, x, y, w, h, r); ctx.clip();
    ctx.fillStyle = '#f3efe6'; ctx.fillRect(x, y, w, h);
    if (!c.img) {
      // waiting: a pencil scribbling
      const t = now / 1000;
      ctx.strokeStyle = 'rgba(60,60,70,0.35)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 40; i++) { const a = t * 3 + i * 0.5; const px = x + w / 2 + Math.cos(a) * w * 0.25 * Math.sin(i * 0.3), py = y + h / 2 + Math.sin(a * 1.3) * h * 0.2; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke();
      ctx.restore();
      return;
    }
    // cover fit, faces sit high in portraits
    const im = c.img, k = Math.max(w / im.width, h / im.height);
    const dw = im.width * k, dh = im.height * k;
    const dx = x + (w - dw) / 2, dy = y + (dh > h ? -(dh - h) * (c.d.kind === 'person' ? 0.15 : 0.5) : (h - dh) / 2);
    const e = (now - c.ready) / 1000;
    const sketchP = Math.min(1, e / 1.5), colourP = Math.max(0, Math.min(1, (e - 1.6) / 0.9));
    if (c.sketch && colourP < 1) {
      // the pencil sweeps across, leaving the drawing behind it
      ctx.save();
      ctx.beginPath();
      const front = -0.3 + sketchP * 1.6;
      ctx.moveTo(x, y);
      for (let i = 0; i <= 12; i++) {
        const v = i / 12;
        const fx = x + (front - v * 0.3 + Math.sin(v * 9 + e * 6) * 0.02) * w;
        ctx.lineTo(fx, y + v * h);
      }
      ctx.lineTo(x, y + h); ctx.closePath(); ctx.clip();
      ctx.drawImage(c.sketch, dx, dy, dw, dh);
      ctx.restore();
      if (sketchP < 1) {
        const v = (e * 2.2) % 1;
        const px = x + (front - v * 0.3) * w, py = y + v * h;
        ctx.fillStyle = '#2b2b33'; ctx.beginPath(); ctx.arc(px, py, 3, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,210,63,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 14, py - 14); ctx.stroke();
      }
      if (colourP > 0) { ctx.globalAlpha = colourP; ctx.drawImage(im, dx, dy, dw, dh); }
    } else {
      ctx.globalAlpha = c.sketch ? 1 : Math.min(1, e / 0.6);
      ctx.drawImage(im, dx, dy, dw, dh);
    }
    ctx.restore();
  }
  drawTimeline(ctx, items, now) {
    const P = this.P;
    const x0 = 28, x1 = P.W - 28, y = this.floor() - 40;
    let lo = Math.min(...items.map((c) => c.d.start)), hi = Math.max(...items.map((c) => c.d.end ?? c.d.start));
    if (hi - lo < 10) { lo -= 5; hi += 5; }
    const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    const X = (yr) => x0 + ((yr - lo) / (hi - lo)) * (x1 - x0);
    const grow = easeOut((now - Math.max(...items.map((c) => c.born))) / 600);
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = 'rgba(20,24,34,0.75)'; rr(ctx, x0 - 14, y - 46, x1 - x0 + 28, 82, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + (x1 - x0) * grow, y); ctx.stroke();
    // year marks
    const span = hi - lo;
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((s) => span / s <= 8) || 10000;
    ctx.font = '600 10px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let yr = Math.ceil(lo / step) * step; yr <= hi; yr += step) {
      const px = X(yr);
      ctx.fillRect(px - 0.5, y - 3, 1, 6);
      ctx.fillText(fmtYear(yr), px, y + 7);
    }
    // each person / event / thing
    const rows = [];
    const sorted = items.slice().sort((a, b) => a.d.start - b.d.start);
    ctx.font = '700 10.5px Inter, system-ui, sans-serif';
    for (const c of sorted) {
      const K = KIND[c.d.kind] || KIND.thing;
      const a = X(c.d.start), b = c.d.end != null ? X(c.d.end) : a;
      const label = c.d.title.length > 22 ? c.d.title.slice(0, 21) + '…' : c.d.title;
      const lw = ctx.measureText(label).width + 8;
      let row = 0;
      while (rows[row] != null && rows[row] > a - 4) row++;
      rows[row] = Math.max(a + lw, b);
      const ry = y - 14 - row * 14;
      ctx.fillStyle = K.color;
      if (b - a > 2) { rr(ctx, a, ry, b - a, 7, 3.5); ctx.fill(); } else { ctx.beginPath(); ctx.arc(a, ry + 3.5, 4, 0, 7); ctx.fill(); }
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillStyle = '#ffffff';
      if (row < 2) ctx.fillText(label, a, ry - 1);
    }
    ctx.restore();
  }
}

function facts(d) {
  if (d.kind === 'person' && d.start != null) {
    if (d.end != null) return `${fmtYear(d.start)} – ${fmtYear(d.end)} · lived about ${d.end - d.start} years`;
    return `Born ${fmtYear(d.start)}`;
  }
  if (d.kind === 'event' && d.start != null) return d.end != null && d.end !== d.start ? `${fmtYear(d.start)} – ${fmtYear(d.end)}` : fmtYear(d.start);
  if (d.kind === 'place' && d.coords) {
    const [la, lo] = d.coords;
    return `${Math.abs(la).toFixed(1)}° ${la >= 0 ? 'N' : 'S'}, ${Math.abs(lo).toFixed(1)}° ${lo >= 0 ? 'E' : 'W'}` + (d.start != null ? ` · since ${fmtYear(d.start)}` : '');
  }
  if (d.start != null) return `Since ${fmtYear(d.start)}`;
  return '';
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// pencil drawing of a picture: grey, inverted + blurred, colour-dodged back (the classic sketch trick)
function makeSketch(im) {
  try {
    const w = Math.min(500, im.width), h = Math.round((im.height * w) / im.width);
    const a = document.createElement('canvas'); a.width = w; a.height = h;
    const ac = a.getContext('2d', { willReadFrequently: true });
    ac.drawImage(im, 0, 0, w, h);
    const base = ac.getImageData(0, 0, w, h);
    const b = document.createElement('canvas'); b.width = w; b.height = h;
    const bc = b.getContext('2d', { willReadFrequently: true });
    bc.filter = `grayscale(1) invert(1) blur(${Math.max(2, w / 120)}px)`;
    bc.drawImage(im, 0, 0, w, h);
    const blur = bc.getImageData(0, 0, w, h).data;
    const p = base.data;
    for (let i = 0; i < p.length; i += 4) {
      const g = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
      const v = Math.min(255, (g * 255) / Math.max(1, 255 - blur[i]));
      const ink = Math.pow(v / 255, 2.2) * 255; // darker lines
      p[i] = ink * 0.96 + 6; p[i + 1] = ink * 0.94 + 8; p[i + 2] = ink * 0.9 + 12; p[i + 3] = 255;
    }
    ac.putImageData(base, 0, 0);
    return a;
  } catch { return null; } // picture without permission to read pixels: shown without the sketch
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function wrap(ctx, text, x, y, w, lh, maxLines) {
  const cjk = CJK.test(text);
  const words = cjk ? [...String(text)] : String(text).split(/\s+/);
  const sep = cjk ? '' : ' ';
  let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + sep + words[i] : words[i];
    if (ctx.measureText(test).width > w && line) {
      n++;
      if (n >= maxLines) { ctx.fillText(line.replace(/[,;:.]?$/, '…'), x, y); return y + lh; }
      ctx.fillText(line, x, y); y += lh; line = words[i];
    } else line = test;
  }
  if (line) { ctx.fillText(line, x, y); y += lh; }
  return y;
}
