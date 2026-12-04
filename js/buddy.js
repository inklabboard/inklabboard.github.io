// Inky, the board buddy: a little ink drop in the playground that answers what you write or type
// in your notes. "Hi" gets a wave, "thank you" a smile, a number gets counted, a colour gets shown,
// "my name is Sam" gets remembered, and things you can draw ("cat", "rocket") are greeted by name.
// Offline and rule-based: no AI service, nothing leaves the board.

import { sketchInfo } from './sketch.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
const COLORS = { red: '#ff5a5f', orange: '#ff9f43', yellow: '#ffd23f', green: '#3ddc97', blue: '#4aa3ff', purple: '#c08bff', pink: '#ff7ac6', brown: '#a0703c', black: '#111111', white: '#ffffff', gray: '#9aa3b2', grey: '#9aa3b2', gold: '#e6b422', silver: '#c0c6cf' };

// a sum with its answer: "2 + 4 =" then "5" on the next line, or "2 + 4 = 5" on one
function arith(e) {
  const x = e.replace(/[×xX*]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').trim();
  if (!/^[\d\s+\-*/().]+$/.test(x) || !/\d\s*[+\-*/]\s*[\d(]/.test(x)) return null;
  try { const v = Function('"use strict";return (' + x + ')')(); return Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null; } catch { return null; }
}
function checkSum(raw, prev) {
  let m = raw.match(/^(.+?)=\s*(-?\d+(?:\.\d+)?)\s*$/), expr, ans;
  if (m) { expr = m[1]; ans = +m[2]; }
  else if (/^-?\d+(?:\.\d+)?$/.test(raw) && prev && (m = String(prev).trim().match(/^(.+?)=\s*$/))) { expr = m[1]; ans = +raw; }
  else return null;
  const v = arith(expr);
  if (v == null) return null;
  const sum = expr.trim().replace(/\s+/g, ' ');
  const count = Number.isInteger(v) && v > 0 && v <= 20 ? v : 0;
  if (v === ans) return { say: pick([`Yes! ${sum} = ${v} 🎉`, `That's right! ${sum} = ${v} ✅`]), mood: 'happy' };
  return { say: `Almost! ${sum} = ${v}${count ? ". Let's count:" : ' 🙂'}`, count, mood: 'think' };
}

export function respond(text, memo, prev = null) {
  const raw = String(text).trim();
  const sum = checkSum(raw, prev);
  if (sum) return sum;
  const t = raw.toLowerCase().replace(/[^\p{L}\p{N}' ?!]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const has = (re) => re.test(t);
  const name = memo.name ? `, ${memo.name}` : '';
  let m;
  if ((m = t.match(/^(?:my name is|my name's|i am|i'm|im|call me)\s+([\p{L}'-]{2,20})$/u)) && !/^(happy|sad|tired|angry|scared|bored|excited|fine|good|ok|okay|hungry|sick|done|ready|here|back|cold|hot)$/.test(m[1])) {
    memo.name = m[1][0].toUpperCase() + m[1].slice(1);
    return { say: `Nice to meet you, ${memo.name}! I'm Inky ✏️`, mood: 'wave' };
  }
  if (has(/^(hi|hello|hey|hiya|howdy|yo|sup|greetings|hola|bonjour|aloha|ciao|salut|good (morning|afternoon|evening)|你好|您好)\b/)) {
    const tod = has(/morning/) ? 'Good morning' : has(/afternoon/) ? 'Good afternoon' : has(/evening/) ? 'Good evening' : null;
    return { say: tod ? `${tod}${name}! ☀️ Ready to learn?` : pick([`Hi there${name}! 👋`, `Hello${name}! Nice to see you 😊`, `Hey${name}! What are we learning today?`]), mood: 'wave' };
  }
  if (has(/how are (you|u)|how's it going|how r u|what's up|whats up/)) return { say: "I'm great, thanks for asking! How about you? 😊", mood: 'happy' };
  if (has(/^(bye|goodbye|good bye|see (you|ya)|later|good night|goodnight)\b/)) return { say: has(/night/) ? 'Good night! 🌙 Sleep well.' : `Bye${name}! See you next time 👋`, mood: 'wave' };
  if (has(/\b(thank|thanks|thx|ty)\b/)) return { say: "You're welcome! 😊", mood: 'happy' };
  if (has(/(what'?s|what is) your name|who are you/)) return { say: "I'm Inky, your board buddy! Write or draw anything ✏️", mood: 'wave' };
  if (has(/^(help|what can you do|what do i do)\b/)) return { say: 'Try: draw an animal, write "hello", type a famous name, or y = x² ✨', mood: 'happy' };
  if (has(/\bi love you\b|^love\b|❤/)) return { say: '❤️ Aww, thank you!', mood: 'love' };
  if (has(/^(sorry|my bad|oops)\b/)) return { say: "That's okay! Mistakes help us learn 🙂", mood: 'happy' };
  if (has(/\b(i'?m|i am|feel|feeling) (sad|upset|down)\b|^sad$/)) return { say: "I'm sorry you feel sad. Want to draw something fun together? 🌈", mood: 'soft' };
  if (has(/\b(i'?m|i am|feel|feeling) (happy|great|good|awesome)\b|^happy$/)) return { say: 'Yay! That makes me happy too 😄', mood: 'happy' };
  if (has(/\b(i'?m|i am|feel|feeling) (tired|sleepy)\b|^tired$/)) return { say: 'Take a deep breath… you can do it 💪', mood: 'soft' };
  if (has(/\b(i'?m|i am|feel|feeling) (scared|angry|mad|bored|hungry)\b/)) return { say: pick(["I hear you. Let's take it one step at a time 💙", 'Thanks for telling me. Want to try something fun? ✏️']), mood: 'soft' };
  if (has(/^(lol|haha+|hehe+|lmao)$/)) return { say: '😂', mood: 'happy' };
  if (has(/^(yes|yeah|yep|yup|sure)$/)) return { say: 'Great! 👍', mood: 'happy' };
  if (has(/^(no|nope|nah)$/)) return { say: 'Okay, no problem 🙂', mood: 'idle' };
  if (has(/^(ok|okay|cool|nice|awesome|wow|great|yay|amazing)!*$/)) return { say: pick(['😄', 'Right?! ✨', '🙌']), mood: 'happy' };
  if (has(/\b(good job|well done|you'?re (smart|cool|awesome|great))\b/)) return { say: 'Thank you! You are too 🌟', mood: 'love' };
  // numbers: count them
  const n = /^\d{1,3}$/.test(raw) ? parseInt(raw, 10) : /\d/.test(t) ? null : NUM[t]; // ".25" or "1/4" is not a count
  if (n != null) return { say: n <= 20 ? `${n}! Let's count:` : `${n}! That's ${n >= 100 ? 'a big number' : 'a lot'} 🔢`, count: n <= 20 ? n : 0, mood: 'happy' };
  if (COLORS[t]) return { say: `🎨 ${t[0].toUpperCase() + t.slice(1)}!`, color: COLORS[t], mood: 'happy' };
  // something you can draw
  const thing = sketchInfo(t) || sketchInfo(t.replace(/s$/, ''));
  if (thing && t.split(' ').length <= 2) return { say: `${thing.emoji} ${cap(thing.name)}! Try drawing one too ✏️`, mood: 'happy' };
  if (/\?$/.test(raw) || has(/^(what|who|why|how|when|where)\b/)) return { say: 'Great question! Let me look… 🔎', mood: 'think' };
  return null;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export class Buddy {
  constructor(app) {
    this.app = app;
    this.seen = new Map(); // message id -> text already answered
    this.memo = {};
    this.msg = null; // { say, mood, t0, count, color }
    this.first = true;
  }
  get P() { return this.app.playground; }
  get N() { return this.app.notes; }
  enabled() { return this.app.layout === 'notes' && this.app.settings.buddy !== false && !!this.P; }
  // the notes' messages in writing order: typed lines and handwritten words
  messages() {
    const out = [];
    for (const o of this.N.objects) {
      if (o.type === 'text' && o.text) for (const [i, line] of o.text.split('\n').entries()) out.push({ id: o.id + ':' + i, text: line });
      else if (o.type === 'stroke' && o.hw && o.hw.text) out.push({ id: 'hw:' + o.id, text: o.hw.text });
    }
    return out;
  }
  changed() {
    if (!this.enabled()) return;
    const list = this.messages();
    if (this.first) { this.first = false; for (const m of list) this.seen.set(m.id, m.text); return; } // don't answer old notes on load
    let newest = null, prev = null;
    list.forEach((m, i) => { if (this.seen.get(m.id) !== m.text) { newest = m; prev = list[i - 1] ? list[i - 1].text : null; this.seen.set(m.id, m.text); } });
    const ids = new Set(list.map((m) => m.id));
    for (const k of [...this.seen.keys()]) if (!ids.has(k)) this.seen.delete(k);
    if (!newest) return;
    const r = respond(newest.text, this.memo, prev);
    if (r) { this.msg = { ...r, t0: performance.now(), about: newest.text }; this.P.dirty(); }
  }
  active() { return this.enabled() && (!!this.msg && performance.now() - this.msg.t0 < 9000 || this.idleBlink()); }
  idleBlink() { return false; }

  draw(ctx) {
    if (!this.enabled()) return;
    const P = this.P, now = performance.now();
    const m = this.msg && now - this.msg.t0 < 9000 ? this.msg : null;
    if (!m && !this.memo.shown) { this.memo.shown = true; }
    if (!m) return; // Inky only pops up to answer, then tucks away
    const age = (now - m.t0) / 1000;
    const inA = Math.min(1, age / 0.35), outA = Math.min(1, (9 - age) / 0.6);
    const a = Math.max(0, Math.min(inA, outA));
    const r = 22;
    const x = 34 + r, y = this.floor() - r - 6 + (1 - inA) * 40;
    ctx.save();
    ctx.globalAlpha = a;
    // the ink drop
    const bob = Math.sin(age * 4) * 2;
    const g = ctx.createRadialGradient(x - 7, y - 10 + bob, 3, x, y + bob, r * 1.3);
    g.addColorStop(0, '#7fb6ff'); g.addColorStop(1, '#2f6fe0');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.55 + bob);
    ctx.bezierCurveTo(x + r * 0.9, y - r * 0.5 + bob, x + r, y + r * 0.2 + bob, x, y + r + bob);
    ctx.bezierCurveTo(x - r, y + r * 0.2 + bob, x - r * 0.9, y - r * 0.5 + bob, x, y - r * 1.55 + bob);
    ctx.fill();
    // face
    const blink = age % 3.2 < 0.12 ? 0.2 : 1;
    ctx.fillStyle = '#fff';
    for (const ex of [-7, 7]) { ctx.beginPath(); ctx.ellipse(x + ex, y - 2 + bob, 4.2, 5 * blink, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#122';
    for (const ex of [-7, 7]) { ctx.beginPath(); ctx.ellipse(x + ex + 1, y - 1 + bob, 2, 2.6 * blink, 0, 0, 7); ctx.fill(); }
    const talking = age < 1.6;
    ctx.fillStyle = '#122';
    ctx.beginPath();
    if (m.mood === 'soft') ctx.ellipse(x, y + 9 + bob, 3.5, 1.5, 0, 0, 7);
    else ctx.ellipse(x, y + 8 + bob, 5, talking ? 2 + Math.abs(Math.sin(age * 14)) * 3 : 2.5, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,120,150,0.5)';
    ctx.beginPath(); ctx.arc(x - 12, y + 5 + bob, 3, 0, 7); ctx.arc(x + 12, y + 5 + bob, 3, 0, 7); ctx.fill();
    // waving arm
    if (m.mood === 'wave' && age < 3) {
      const wa = Math.sin(age * 12) * 0.5;
      ctx.strokeStyle = '#2f6fe0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + r * 0.8, y + bob); ctx.lineTo(x + r * 0.8 + Math.cos(-1.2 + wa) * 14, y + bob + Math.sin(-1.2 + wa) * 14); ctx.stroke();
    }
    if (m.mood === 'love') { ctx.font = '16px "Segoe UI Emoji",sans-serif'; ctx.fillText('❤️', x + 16, y - 30 - age * 8 % 20); }
    // speech bubble
    ctx.font = '700 15px Inter, system-ui, sans-serif';
    const maxW = Math.min(300, P.W - x - 60);
    const lines = wrapLines(ctx, m.say, maxW);
    const extra = m.count ? 26 : m.color ? 30 : 0;
    const bw = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width))) + 28;
    const bh = lines.length * 20 + 18 + extra;
    const bx = x + r + 14, by = y - bh - 6;
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    rr(ctx, bx, by, bw, bh, 14); ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx + 6, by + bh - 14); ctx.lineTo(bx - 10, by + bh + 4); ctx.lineTo(bx + 20, by + bh - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1c2230'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    // type the words out
    const shown = Math.floor(Math.min(1, age / 0.9) * m.say.length);
    let left = shown;
    lines.forEach((l, i) => { const s = l.slice(0, Math.max(0, left)); left -= l.length + 1; ctx.fillText(s, bx + 14, by + 10 + i * 20); });
    if (m.count && age > 0.9) {
      const k = Math.min(m.count, Math.floor((age - 0.9) / 0.18) + 1);
      for (let i = 0; i < k; i++) {
        const cx = bx + 18 + (i % 10) * 14, cy = by + 10 + lines.length * 20 + 8 + Math.floor(i / 10) * 0;
        ctx.fillStyle = ['#ff5a5f', '#ffd23f', '#3ddc97', '#4aa3ff', '#c08bff'][i % 5];
        ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
      }
    }
    if (m.color) { ctx.fillStyle = m.color; rr(ctx, bx + 14, by + 10 + lines.length * 20 + 2, bw - 28, 20, 8); ctx.fill(); }
    ctx.restore();
  }
  floor() {
    const P = this.P;
    let f = P.H - 96;
    const tb = P.el.querySelector('.toolbar, .tools');
    if (tb && P.canvas) {
      const t = tb.getBoundingClientRect().top - P.canvas.getBoundingClientRect().top;
      if (t > P.H * 0.5) f = Math.min(f, t - 10);
    }
    return f;
  }
}
function wrapLines(ctx, text, w) {
  const words = text.split(' '), out = [];
  let line = '';
  for (const wd of words) {
    const t = line ? line + ' ' + wd : wd;
    if (ctx.measureText(t).width > w && line) { out.push(line); line = wd; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
