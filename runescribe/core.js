'use strict';
// Saved state, layout, the learning model and text generation. No drawing here.
const $ = s => document.querySelector(s);
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

/* ---------- saved state ---------- */
const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const PRESETS = [
  { speed: .7, density: .8, hearts: 8, miss: 0, adapt: 1 },
  { speed: 1, density: 1, hearts: 5, miss: 1, adapt: 1 },
  { speed: 1.2, density: 1.15, hearts: 3, miss: 2, adapt: 1 },
];
const HEARTS = [3, 5, 8, 99]; // 99 = cannot lose
const fresh = () => ({ stars: [], keys: {}, pairs: {}, best: 0, trial: 0, ease: 1, days: {} });
const guessUi = () => { const l = (navigator.language || 'ru').slice(0, 2); return l === 'uk' ? 'uk' : l === 'ru' ? 'ru' : 'en'; };
let S = { lang: 'en', ui: guessUi(), preset: 1, diff: { ...PRESETS[1] }, hints: 0, hands: 1, ap: mac ? 0 : 1, open: 0, mute: 0, music: 2, tips: 1, casts: 0, did: null, gems: 0, spells: {}, book: ['frost', 'wind', 'storm'], en: fresh(), uk: fresh() };
try {
  const old = JSON.parse(localStorage.getItem('klyaksopad') || '{}'); // the key keeps the first name of the game so progress survives
  if ('pace' in old && !('preset' in old)) { old.preset = old.pace; old.diff = { ...PRESETS[old.pace] }; delete old.pace; }
  if (old.mute && !('music' in old)) old.music = 0; // who had the sound off wants silence
  S = Object.assign(S, old);
  for (const l of ['en', 'uk']) S[l] = Object.assign(fresh(), S[l]);
  S.diff = { ...PRESETS[1], ...S.diff };
} catch (e) { /* first visit or storage blocked */ }
const save = () => { try { localStorage.setItem('klyaksopad', JSON.stringify(S)); } catch (e) { /* storage blocked */ } };
const t = () => T[S.ui];
const P = () => S[S.lang];
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const won = () => P().stars.filter(x => x >= 1).length;

/* ---------- layout ---------- */
let codeOf = {}, charAt = {};
function setLayout() {
  const rows = CHARS[S.lang === 'en' ? 'en' : S.ap ? 'ukWin' : 'ukMac'];
  codeOf = { ' ': 'Space' }; charAt = {};
  ROWS.forEach(([, codes], r) => codes.forEach((c, i) => { codeOf[rows[r][i]] = c; charAt[c] = rows[r][i]; }));
}
setLayout();
const low = ch => ch.toLowerCase();
const isCap = ch => ch !== low(ch);
const fingerOf = ch => FINGER[codeOf[low(ch)]] ?? 8;
const shiftFor = ch => fingerOf(ch) < 4 ? 'ShiftRight' : 'ShiftLeft';
const normCode = c => c === 'IntlBackslash' ? 'Backquote' : c;

function matches(ch, e) {
  const l = low(ch), code = normCode(e.code);
  if (isCap(ch) && !e.shiftKey && e.key !== ch) return false;
  if (code === codeOf[l]) return true;
  const k = e.key === 'ʼ' || e.key === '’' ? "'" : e.key;
  return low(k) === l && !(l === "'" && code === 'Quote' && S.lang === 'uk');
}

/* ---------- per-key learning model ---------- */
const GOAL_MS = 380, today = Math.floor(Date.now() / 864e5);
function conf(ch) {
  const k = P().keys[low(ch)];
  if (!k) return 0;
  const rust = clamp(1 - .03 * Math.max(0, today - (k.d ?? today)), .6, 1); // unused keys are slowly forgotten
  return clamp(k.n / 25, 0, 1) * clamp((k.a - .8) / .16, 0, 1) * clamp(GOAL_MS / k.ms + .15, 0, 1) * rust;
}
function learn(ch, ok, ms) {
  if (ch === ' ') return;
  const m = P().keys, k = m[low(ch)] || (m[low(ch)] = { n: 0, a: .9, ms: 1300 });
  k.a += ((ok ? 1 : 0) - k.a) * .08;
  if (ok) { k.n++; k.d = today; if (ms) k.ms += (clamp(ms, 80, 2500) - k.ms) * Math.max(.12, 1 / (k.n + 1)); }
}
function learnPair(pr, gap) {
  if (pr.includes(' ')) return;
  const m = P().pairs; m[pr] = Math.round((m[pr] ?? gap) * .8 + Math.min(gap, 2500) * .2);
}
function logDay(ms, ok) {
  const d = P().days, k = dayKey(), x = d[k] || (d[k] = { ms: 0, ok: 0, err: 0 });
  x.ms += ms; if (ok) x.ok++; else x.err++;
}
function dayStreak() {
  const all = { ...S.en.days, ...S.uk.days }, d = new Date(); let n = 0;
  if (!all[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (all[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
const need = ch => 1.15 - conf(ch); // how much practice this key still needs
const weakest = (known, n) => [...known].filter(c => /\p{L}/u.test(c)).sort((a, b) => conf(a) - conf(b)).slice(0, n);
function msPerChar(known) {
  const m = P().keys, seen = [...known].filter(c => m[c]?.n > 2), mean = seen.length ? seen.reduce((s, c) => s + m[c].ms, 0) / seen.length : 1100;
  const avg = [...known].reduce((s, c) => s + (m[c]?.n > 2 ? m[c].ms : mean * 1.3), 0) / known.size; // unseen keys start a bit slower than the rest
  return (S.diff.adapt ? clamp(avg, 170, 1500) : 480) * P().ease;
}

/* ---------- content ---------- */
const lists = {}, chain = {};
for (const l of ['en', 'uk']) {
  lists[l] = [...new Set(WORDS[l].split(/\s+/).filter(Boolean))];
  chain[l] = {};
  for (const w of lists[l]) for (let i = 1; i < w.length; i++) { const c = (chain[l][w[i - 1]] ??= {}); c[w[i]] = (c[w[i]] || 0) + 1; }
}
function weighted(items, w) {
  let sum = 0; const ws = items.map(x => { const v = Math.max(.001, w(x)); sum += v; return v; });
  let r = Math.random() * sum;
  for (let i = 0; i < items.length; i++) if ((r -= ws[i]) <= 0) return items[i];
  return items[items.length - 1];
}
// g = { known:Set, focus:[], caps:bool } in every generator
const letters = set => [...set].filter(c => /[\p{L}']/u.test(c));
function genPair(g) {
  const ls = [...g.known], out = [];
  for (const a of ls) for (const b of ls) {
    const f = chain[S.lang][a]?.[b] || 0, foc = g.focus.includes(a) || g.focus.includes(b);
    if (!f && !(foc && g.known.size < 9)) continue;
    const st = P().pairs[a + b];
    out.push([a + b, (Math.sqrt(f) + .4) * (foc ? 3 : 1) * (st ? clamp(st / 350, .5, 3) : 1.3) * (need(a) + need(b))]);
  }
  return out.length ? weighted(out, x => x[1])[0] : pick(ls) + pick(ls);
}
function genFake(g, len) {
  const ls = letters(g.known), c = chain[S.lang];
  for (let tries = 0; tries < 30; tries++) {
    let w = weighted(ls, x => need(x) * (g.focus.includes(x) ? 3 : 1));
    while (w.length < len) {
      const nx = Object.keys(c[w.at(-1)] || {}).filter(x => g.known.has(x) && !(w.at(-1) === x && w.at(-2) === x));
      w += nx.length ? weighted(nx, x => Math.sqrt(c[w.at(-1)][x]) * (g.focus.includes(x) ? 3 : 1)) : pick(ls);
    }
    if (!BAD.test(w)) return w;
  }
  return pick(ls) + pick(ls);
}
function genWord(g, max = 7, used, min = 2) {
  const all = lists[S.lang].filter(w => w.length <= max && w.length >= min && !used?.has(w) && [...w].every(c => g.known.has(c)));
  const foc = all.filter(w => g.focus.some(c => w.includes(c)));
  const pool = foc.length >= 5 && Math.random() < .75 ? foc : all;
  const w = pool.length >= 6 || (pool.length && Math.random() < .5)
    ? weighted(pool, x => [...x].reduce((s, c) => s + need(c), 0) / x.length)
    : genFake(g, Math.floor(clamp(rnd(3, 5), min, max)));
  used?.add(w);
  return w;
}
function dress(g, w) { // punctuation and capitals once they are taught
  const punct = g.focus.filter(c => ';,./'.includes(c));
  if (punct.length && Math.random() < .45) w += pick(punct);
  if (g.caps && Math.random() < .7) w = Math.random() < .5 ? pick(NAMES[S.lang]) : w[0].toUpperCase() + w.slice(1);
  return w;
}
function genPhrase(g) {
  if (g.trial) { const all = PHRASES[S.lang].filter(p => p.length > 11).sort((a, b) => a.length - b.length), n = Math.ceil(all.length / 3); g.said = pick(all.slice(g.chapter * n, g.chapter * n + n).filter(p => p !== g.said)); return g.caps ? g.said[0].toUpperCase() + g.said.slice(1) : g.said; }
  const cand = PHRASES[S.lang].filter(p => [...p].every(c => c === ' ' || g.known.has(c))).slice(-4);
  let p = cand.length && Math.random() < .75 ? pick(cand) : null;
  if (!p) { const u = new Set(); p = Array.from({ length: 3 }, () => genWord(g, 5, u)).join(' '); }
  return g.caps ? p[0].toUpperCase() + p.slice(1) : p;
}
// lines for the quiet hall: 0 weak keys, 1 pairs, 2 words, 3 phrases
function genLines(g, kind, n = 6, width = 30) {
  if (kind === 0) g.focus = weakest(g.known, 3);
  return Array.from({ length: n }, () => {
    if (kind === 3 && Math.random() < .8) return genPhrase(g);
    const u = new Set(); let s = '';
    while (s.length < width - 5) { const w = kind === 1 ? (p => p + p)(genPair(g)) : dress(g, genWord(g, kind === 0 ? 7 : 9, u)); s += (s ? ' ' : '') + w; }
    return s;
  });
}
// what the player has really met: won lessons and keys typed right a few times. Open lessons do not count, their keys would always look the weakest
function learned(min = 0) {
  const st = STAGES[S.lang], set = new Set(), won = i => P().stars[i] >= 1;
  st.forEach((s, i) => { for (const c of s) if (c !== '^' && (i <= min || won(i) || P().keys[c]?.n >= 5)) set.add(c); });
  return { known: set, caps: st.some((s, i) => s.includes('^') && won(i)) };
}
const allLetters = () => ({ known: new Set(letters(STAGES[S.lang].join(''))), caps: false });
const newcomer = () => ['en', 'uk'].every(l => !S[l].stars.length && !S[l].trial && !S[l].best && !Object.keys(S[l].keys).length);
const knownUpTo = i => { const all = STAGES[S.lang].slice(0, i + 1).join(''); return { known: new Set([...all].filter(c => c !== '^')), caps: all.includes('^') }; };
S.did ||= { base: newcomer() ? 0 : 1, book: 0 }; // which first steps the player has been through
