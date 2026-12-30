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
const fresh = () => ({ stars: [], keys: {}, pairs: {}, best: 0, trial: 0, ease: 1, days: {}, owe: [] }); // owe: letters the dragon still remembers, they return in the next task of the day
const LANGS = Object.keys(STAGES), home2 = (navigator.language || 'ru').slice(0, 2);
const guessUi = () => home2 in T ? home2 : 'en';
const guessLang = () => ISO.includes(home2) ? home2 : 'en'; // their keyboards differ from the English one
let S = { lang: guessLang(), ui: guessUi(), preset: 1, diff: { ...PRESETS[1] }, hints: 0, hands: 1, ap: mac ? 0 : 1, open: 0, vol: 55, sfx: 80, tips: 1, casts: 0, kb: 0, did: null, gems: 0, spells: {}, book: ['frost', 'wind', 'storm'], day: null, wear: null };
for (const l of LANGS) S[l] = fresh();
try {
  const old = JSON.parse(localStorage.getItem('klyaksopad') || '{}'); // the key keeps the first name of the game so progress survives
  if ('pace' in old && !('preset' in old)) { old.preset = old.pace; old.diff = { ...PRESETS[old.pace] }; delete old.pace; }
  if (!('vol' in old)) { old.vol = [0, 28, 55, 100][old.music ?? (old.mute ? 0 : 2)] ?? 55; old.sfx = old.mute ? 0 : 80; } delete old.music; delete old.mute; // four steps became a slider
  S = Object.assign(S, old);
  const sane = (o, d) => { for (const k in d) if (o[k] == null || typeof o[k] !== typeof d[k] || Array.isArray(o[k]) !== Array.isArray(d[k])) o[k] = d[k]; return o; }; // a damaged save loses the broken part, not the game
  for (const l of LANGS) S[l] = sane(Object.assign({}, S[l]), fresh());
  if (!LANGS.includes(S.lang)) S.lang = 'en'; if (!(S.ui in T)) S.ui = guessUi();
  if (!Array.isArray(S.book)) S.book = ['frost', 'wind', 'storm']; S.spells = S.spells || {}; S.gems = +S.gems || 0;
  for (const k of ['vol', 'sfx']) if (!(S[k] >= 0 && S[k] <= 100)) S[k] = 55;
  S.diff = { ...PRESETS[1], ...S.diff };
} catch (e) { /* first visit or storage blocked */ }
const save = () => { try { localStorage.setItem('klyaksopad', JSON.stringify(S)); } catch (e) { /* storage blocked */ } };
const t = () => T[S.ui];
const many = (n, [one, few, lots]) => S.ui === 'ru' || S.ui === 'uk' ? (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 > 1 && n % 10 < 5 && !(n % 100 > 11 && n % 100 < 15) ? few : lots) : n === 1 || (S.ui === 'fr' && !n) ? one : few; // 1 кристалл, 2 кристалла, 5 кристаллов
const P = () => S[S.lang];
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const won = () => P().stars.filter(x => x >= 1).length;

/* ---------- layout ---------- */
let codeOf = {}, charAt = {};
function setLayout() {
  const rows = CHARS[S.lang === 'uk' ? S.ap ? 'ukWin' : 'ukMac' : S.lang];
  codeOf = { ' ': 'Space' }; charAt = {};
  ROWS.forEach(([, codes], r) => codes.forEach((c, i) => { codeOf[rows[r][i]] = c; charAt[c] = rows[r][i]; }));
}
setLayout();
const low = ch => ch.toLowerCase();
const up = s => [...s].map(c => c === 'ß' ? c : c.toUpperCase()).join(''); // ß has no capital on the keyboard
const capital = w => /[éèçàùìòß]/.test(w[0]) ? w : up(w[0]) + w.slice(1); // on the French, Italian and German keyboards Shift with these keys gives another character
const digitsUsed = () => [...STAGES[S.lang].join('')].some(c => ROWS[0][1].includes(codeOf[c]));
const isCap = ch => ch !== low(ch);
const fingerOf = ch => FINGER[codeOf[low(ch)]] ?? 8;
const shiftFor = ch => fingerOf(ch) < 4 ? 'ShiftRight' : 'ShiftLeft';
const normCode = c => c === 'IntlBackslash' ? 'Backquote' : c;

const OWN = { en: /^[a-z]$/, uk: /^[а-щьюяіїєґ]$/, de: /^[a-zäöüß]$/, fr: /^[a-zéèçàù]$/, es: /^[a-zñ]$/, it: /^[a-zàèéìòù]$/, ru: /^[а-яё]$/ };
const QWERTY = {}; ROWS.forEach(([, codes], r) => codes.forEach((c, i) => { QWERTY[c] = CHARS.en[r][i]; }));
function matches(ch, e) {
  const l = low(ch), code = normCode(e.code), k = low(e.key === 'ʼ' || e.key === '’' ? "'" : e.key || '');
  if (isCap(ch) && !e.shiftKey) return false; // Caps Lock does not replace Shift
  const asQwerty = S.lang !== 'en' && k === QWERTY[code] && k !== charAt[code]; // QWERTZ or AZERTY is learnt while the system still types QWERTY: the letter lies, the position does not
  if (OWN[S.lang].test(k) && !asQwerty) return k === l; // the system types in the language of the lesson: believe the letter (Dvorak and the like)
  if (code && code === codeOf[l]) return true; // another alphabet is on: believe the position
  return k === l && !asQwerty && !(l === "'" && code === 'Quote' && S.lang === 'uk');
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
/* the task of the day: a key lights up for every day with a finished task, seven keys bring a gift. A missed day puts out one key, but never one of a finished week */
if (!S.day || !(S.day.n >= 0) || typeof S.day.last !== 'string') { // saves from before the task: the days in a row up to yesterday count
  const all = Object.assign({}, ...LANGS.map(l => S[l].days)), d = new Date(); d.setDate(d.getDate() - 1); const last = all[dayKey(d)] ? dayKey(d) : ''; let n = 0;
  while (n < 6 && all[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  S.day = { n, last, warm: '' };
}
if (!S.wear || typeof S.wear !== 'object') S.wear = { staff: '', cape: '' };
const dayNo = k => { const [y, m, d] = k.split('-'); return Date.UTC(y, m - 1, d) / 864e5; };
const dayDone = () => S.day.last === dayKey();
const lit = () => Math.max(S.day.n - S.day.n % 7, S.day.n - (S.day.last ? Math.max(0, dayNo(dayKey()) - dayNo(S.day.last) - 1) : 0)); // keys that shine now
const markDay = () => { if (dayDone()) return false; S.day.n = lit() + 1; S.day.last = dayKey(); return true; };
const prizesWon = () => Math.min(PRIZES.length, Math.floor(S.day.n / 7));
const worn = part => { const i = PRIZES.findIndex(p => p.part === part && p.id === S.wear[part]); return i >= 0 && i < prizesWon() ? PRIZES[i] : null; };
const nextPrize = () => { const n = lit(), i = Math.floor(n / 7); return [t().prizes[i] || `${WEEK_GEMS} ${many(WEEK_GEMS, t().gems)}`, 7 - n % 7]; };
const fill = (s, ...a) => s.replace(/\{(\d)\}/g, (_, i) => a[i]);
const need = ch => 1.15 - conf(ch); // how much practice this key still needs
const slowest = (known, n) => [...known].filter(c => /\p{L}/u.test(c) && P().keys[c]?.n > 2).sort((a, b) => P().keys[b].ms / P().keys[b].a ** 3 - P().keys[a].ms / P().keys[a].a ** 3).slice(0, n);
const weakest = (known, n) => [...known].filter(c => /\p{L}/u.test(c)).sort((a, b) => conf(a) - conf(b)).slice(0, n);
function msPerChar(known) {
  const m = P().keys, seen = [...known].filter(c => m[c]?.n > 2), mean = seen.length ? seen.reduce((s, c) => s + m[c].ms, 0) / seen.length : 1100;
  const avg = [...known].reduce((s, c) => s + (m[c]?.n > 2 ? m[c].ms : mean * 1.3), 0) / known.size; // unseen keys start a bit slower than the rest
  return (S.diff.adapt ? clamp(avg, 100, 1500) : 480) * P().ease;
}

/* ---------- content ---------- */
const lists = {}, chain = {}, nouns = {}; // nouns: German writes them with a capital
for (const l of LANGS) {
  nouns[l] = {}; lists[l] = [...new Set(WORDS[l].split(/\s+/).filter(Boolean).map(w => { if (isCap(w[0])) nouns[l][low(w)] = w; return low(w); }))];
  chain[l] = {};
  for (const w of lists[l]) for (let i = 1; i < w.length; i++) { const c = (chain[l][w[i - 1]] = chain[l][w[i - 1]] ?? {}); c[w[i]] = (c[w[i]] || 0) + 1; }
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
function genWith(g, part, max = 8, used) { // a real word with these letters in it, or nothing
  const all = lists[S.lang].filter(w => w.length <= max && w.includes(part) && !used?.has(w) && [...w].every(c => g.known.has(c))); if (!all.length) return null;
  const w = pick(all); used?.add(w); return w;
}
const cased = (g, w) => g.caps && nouns[S.lang][w] ? capital(w) : w;
function dress(g, w) { // punctuation and capitals once they are taught
  const punct = g.focus.filter(c => ';,./'.includes(c));
  if (punct.length && Math.random() < .45) w += pick(punct);
  if (g.caps && nouns[S.lang][low(w)]) return capital(w);
  if (g.caps && Math.random() < .7) w = Math.random() < .5 ? pick(NAMES[S.lang].filter(x => [...low(x)].every(c => g.known.has(c))).concat(capital(w))) : capital(w);
  return w;
}
function genPhrase(g) {
  if (g.trial) { const all = PHRASES[S.lang].filter(p => p.length > 11 && p.length < 46).sort((a, b) => a.length - b.length), n = Math.ceil(all.length / 3); g.said = pick(all.slice(g.chapter * n, g.chapter * n + n).filter(p => p !== g.said)); return g.caps ? capital(g.said) : low(g.said); }
  const cand = PHRASES[S.lang].filter(p => p !== g.said && [...low(p)].every(c => c === ' ' || g.known.has(c))), foc = cand.filter(p => g.focus.some(c => p.includes(c))), from = foc.length > 2 ? foc : cand;
  let p = from.length && Math.random() < .8 ? pick(from) : null;
  if (!p) { const u = new Set(); p = Array.from({ length: 3 }, () => genWord(g, 5, u)).join(' '); }
  g.said = p;
  return g.caps ? capital(p) : low(p);
}
// the overlord throws the mistakes of this run back: a phrase of words that hold them, with the places marked
function genEcho(g) {
  const parts = Object.entries(g.miss).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]), used = new Set(), words = []; if (!parts.length) return null;
  const got = parts.filter(p => { const w = genWith(g, p, 8, used) || genWith(g, p = p.at(-1), 8, used); if (w) words.push(w); return w; }); if (!got.length) return null;
  while (words.length < 3) words.push(genWord(g, 6, used, 3));
  const txt = words.join(' '), marks = new Set();
  for (const p of got) for (const q of txt.includes(p) ? [p] : [p.at(-1)]) for (let i = txt.indexOf(q); i >= 0; i = txt.indexOf(q, i + 1)) for (let k = 0; k < q.length; k++) marks.add(i + k);
  return { txt: g.caps ? capital(txt.split(' ').map(w => cased(g, w)).join(' ')) : txt, marks, parts: got };
}
// lines for the quiet hall: 0 weak keys, 1 pairs, 2 words, 3 phrases
const weakWord = (g, c, u) => genWith(g, c, 8, u) || genFake({ ...g, focus: [c] }, 4).replace(/^./, c); // every weak key comes back all the time
function genLines(g, kind, n = 6, width = 30) {
  if (kind === 0) g.focus = weakest(g.known, 3);
  return Array.from({ length: n }, () => {
    if (kind === 3 && Math.random() < .8) return genPhrase(g);
    const u = new Set(); let s = '', k = 0;
    while (s.length < width - 5) { const w = kind === 1 ? (p => p + p)(genPair(g)) : kind === 0 ? weakWord(g, g.focus[k++ % g.focus.length], u) : dress(g, genWord(g, 9, u)); s += (s ? ' ' : '') + w; }
    return s;
  });
}
// what the player has really met: won lessons and keys typed right a few times. Open lessons do not count, their keys would always look the weakest
function learned(min = 0) {
  const st = STAGES[S.lang], set = new Set(), won = i => P().stars[i] >= 1;
  st.forEach((s, i) => { for (const c of s) if (c !== '^' && (i <= min || won(i) || P().keys[c]?.n >= 5)) set.add(c); });
  return { known: set, caps: st.some((s, i) => s.includes('^') && won(i)) };
}
const owed = known => P().owe.filter(p => typeof p === 'string' && /^[\p{L}']{1,3}$/u.test(p) && [...p].every(c => known.has(c)));
const repeats = known => { const o = owed(known); return o.length ? o : weakest(known, 2); }; // what the task of the day repeats: the last mistakes, without them the weakest keys
const allLetters = () => ({ known: new Set(letters(STAGES[S.lang].join(''))), caps: false });
const newcomer = () => LANGS.every(l => !S[l].stars.length && !S[l].trial && !S[l].best && !Object.keys(S[l].keys).length);
const knownUpTo = i => { const all = STAGES[S.lang].slice(0, i + 1).join(''); return { known: new Set([...all].filter(c => c !== '^')), caps: all.includes('^') }; };
S.did = S.did || ({ base: newcomer() ? 0 : 1, book: 0 }); // which first steps the player has been through
