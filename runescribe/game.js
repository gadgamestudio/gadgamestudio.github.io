'use strict';
// The run itself: waves, spells, mana, the spell book, the quiet hall, menu and input. Drawing is in fx.js, learning in core.js.

/* ---------- sound ---------- */
let ac, noiseBuf, fxBus;
function snd(kind) {
  if (!S.sfx) return;
  try {
    ac = ac || (new (window.AudioContext || window.webkitAudioContext)());
    if (ac.state === 'suspended') ac.resume();
    if (!fxBus) { fxBus = ac.createGain(); fxBus.connect(ac.destination); } fxBus.gain.value = S.sfx / 80;
    const n = ac.currentTime, tone = (f0, f1, d, type, v, at = 0) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, n + at); o.frequency.exponentialRampToValueAtTime(f1, n + at + d);
      g.gain.setValueAtTime(v, n + at); g.gain.exponentialRampToValueAtTime(.001, n + at + d); o.connect(g).connect(fxBus); o.start(n + at); o.stop(n + at + d);
    };
    const hiss = (f0, f1, d, v, type = 'lowpass') => {
      if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = noiseBuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
      const b = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); b.buffer = noiseBuf; q.type = type; q.frequency.setValueAtTime(f0, n); q.frequency.exponentialRampToValueAtTime(f1, n + d);
      g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + d); b.connect(q).connect(g).connect(fxBus); b.start(n); b.stop(n + d);
    };
    // the runes climb a pentatonic scale while the streak lasts
    if (kind === 'key') { const st = [0, 3, 5, 7, 10][(G?.combo || 0) % 5] + 12 * (Math.floor((G?.combo || 0) / 5) % 2); tone(392 * 2 ** (st / 12), 392 * 2 ** (st / 12), .16, 'triangle', .11); hiss(5000, 2500, .025, .05, 'highpass'); }
    if (kind === 'bad') { tone(150, 90, .16, 'sawtooth', .06); hiss(900, 300, .12, .08); }
    if (kind === 'spark') { tone(900, 1500, .08, 'triangle', .07); hiss(6000, 2000, .07, .06, 'highpass'); }
    if (kind === 'bolt') { hiss(7000, 700, .2, .2, 'bandpass'); tone(1200, 90, .14, 'sawtooth', .06); }
    if (kind === 'fire') { hiss(1500, 90, .42, .34); tone(140, 45, .35, 'sine', .25); }
    if (kind === 'ice') { [1320, 1760, 2349].forEach((f, i) => tone(f, f, .4, 'sine', .06, i * .05)); hiss(8000, 3000, .2, .05, 'highpass'); }
    if (kind === 'meteor') { hiss(900, 45, 1, .5); tone(90, 30, .9, 'sine', .4); }
    if (kind === 'wind') hiss(400, 2400, .5, .22, 'bandpass');
    if (kind === 'heal' || kind === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .4, 'triangle', .1, i * .09));
    if (kind === 'ward') { tone(220, 440, .5, 'triangle', .14); tone(330, 660, .5, 'sine', .1); }
    if (kind === 'book') { tone(330, 660, .22, 'sine', .1); tone(495, 990, .26, 'sine', .07, .06); }
    if (kind === 'hurt') { tone(110, 45, .4, 'square', .09); hiss(500, 80, .3, .25); }
    if (kind === 'go') { tone(294, 294, .22, 'triangle', .1); tone(440, 440, .3, 'triangle', .1, .12); }
  } catch (e) { /* no audio available */ }
}

/* ---------- a run ---------- */
const PERKS = Object.keys(T.ru.perks), FLOW = [15, 30, 50];
const HOWTO = -4; // the first run: it teaches, measures and grows with the player
const LIFE = () => S.diff.hearts, endlessLife = () => LIFE() > 20;
const stageKeys = i => [...STAGES[S.lang][i]];
const lastStage = () => STAGES[S.lang].length - 1;
const nextUp = () => { const i = Array.from({ length: lastStage() + 1 }, (_, n) => P().stars[n] >= 1).indexOf(false); return i < 0 ? lastStage() : i; }; // the first lesson that is not won yet
const openTo = () => S.open ? lastStage() : nextUp();
const wonMost = () => Math.max(...LANGS.map(l => S[l].stars.filter(x => x >= 1).length));
const allSpells = () => !!G?.trial || G?.i === HOWTO || (!!G?.endless && !wonMost()); // who came through the trial keeps its book in the siege; the trial and the replay of the first steps lend their own book
const hasSpell = id => !!S.open || allSpells() || wonMost() >= SPELLS[id].after;
const spellLv = id => S.spells[id] || 1;
const myBook = () => (allSpells() ? TRIAL.book : S.book.filter(hasSpell)).slice(0, 3);
const lastWave = () => G.endless ? 0 : G.trial ? TRIAL.acts.length : 4;
const kindOf = f => f.type === 'dot' ? 'spark' : f.type === 'pair' ? 'bolt' : f.type === 'boss' ? 'meteor' : f.cap ? 'ice' : 'fire';
const flowTier = () => FLOW.filter(n => G.combo >= n).length;

function base(i, mode) {
  G = {
    i, endless: i === -1, trial: i === -3, rise: i === HOWTO ? { at: 0, L: 1, q: 0, times: [], err: 0, seen: {}, fresh: [] } : null, hall: mode === 'hall', known: null, caps: false, focus: [], chapter: 0, mode, wave: 0, hp: LIFE(), mana: 20, ward: 0, book: null, foes: [], queue: [], events: [], total: 1, done: 0,
    spawnT: 0, lock: null, kind: 'spark', combo: 0, best: 0, ok: 0, err: 0, typeMs: 0, lastHit: 0, lastKey: now, lastKill: -9e9, perks: {}, flash: {}, press: {}, errAt: -9e9, paused: false, kills: 0, heat: 1, miss: {}, again: [], fixed: new Set(), words: {}, cut: false,
  };
  clearFx(); $('#menu').hidden = true; $('#hud').hidden = false; $('#card').hidden = $('#book').hidden = $('#note').hidden = $('#tip').hidden = $('#coach').hidden = true; document.activeElement?.blur?.();
  document.body.classList.add('run'); focusHint();
}
function start(i, daily = false, again = false) { // i = -1 is the endless siege, -3 the mage's trial, -4 the first run; daily is the task of the day; again: the same battle goes on after its first steps
  if (!again) STAT.quit(G); base(i, 'drill'); G.daily = daily; G.all = daily && won() > lastStage(); // the course is finished: a battle with all the letters
  if (!again) STAT.start(G);
  if (G.rise) { Object.assign(G, knownUpTo(0)); G.focus = [...G.known]; return onward(); }
  const steps = [...(S.did.base ? [] : i === 0 ? ['hands', 'spark', 'word'] : ['spark', 'word']), ...(S.did.book || !myBook().length ? [] : ['book', 'cast'])];
  if (steps.length) { Object.assign(G, G.trial ? allLetters() : G.endless ? learned(3) : knownUpTo(i)); return teach(steps); }
  if (G.trial) { Object.assign(G, allLetters()); return nextWave(); }
  Object.assign(G, G.endless ? learned(3) : knownUpTo(i));
  G.focus = G.endless ? weakest(G.known, 4) : stageKeys(i).filter(c => c !== '^');
  if (!G.focus.length) G.focus = weakest(G.known, 4);
  G.chapter = G.endless ? 0 : chapterOf(i); G.finale = !G.endless && (CHAPTERS.includes(i + 1) || i === lastStage());
  if (daily) {
    if (G.all) G.focus = weakest(G.known, 4);
    for (const p of owed(G.known)) { G.miss[p] = 1; G.again.push({ part: p, at: 0 }); } // the dragon has not forgotten the last mistakes
    if (warmUp()) return;
  }
  enter();
}
function enter() { hud(); if (G.endless || G.all) nextWave(); else drill(); }
/* the task of the day begins with two quiet lines: the last mistakes or the weakest keys */
const warmNeeded = known => known.size >= 8 && S.day.warm !== dayKey();
function warmUp() {
  const { known } = learned(); if (!warmNeeded(known)) return false;
  const parts = repeats(known), g = { ...G, known, caps: false }; G.mode = 'hall'; G.warm = true; G.li = G.ci = 0; G.lastHit = now;
  G.lines = [0, 1].map(n => { const used = new Set(); let s = ''; for (let k = n; s.length < 25; k++) s += (s ? ' ' : '') + weakWord(g, parts[k % parts.length], used); return s; });
  drawHall(); hud(); return true;
}
function warmed() { S.day.warm = dayKey(); Object.assign(G, { warm: false, mode: 'drill', ok: 0, err: 0, typeMs: 0, combo: 0, best: 0 }); $('#card').hidden = true; enter(); } // the accuracy of the lesson is counted from here

/* ---------- first steps: real monsters that stand and wait ---------- */
function teach(steps) { G.tutor = { steps, n: -1 }; if (!G.rise) G.focus = []; G.chapter = Math.max(0, G.i >= 0 ? chapterOf(G.i) : 0); nextStep(); }
const lessonNow = () => G?.tutor?.steps[G.tutor.n];
function nextStep() {
  const T1 = G.tutor; T1.n++; T1.wait = false; const now1 = lessonNow(); G.lock = null; gather();
  if (!now1) return endSteps();
  const put = (type, txt, p, side) => { spawn({ type, txt }); Object.assign(G.foes.at(-1), { p, v: .008, x: W / 2 + side * W }); }; // below the coach and apart from each other
  if (now1 === 'hands') { G.mode = 'drill'; G.seq = [...HOME.map(c => charAt[c]), ' ']; G.si = 0; } else G.mode = 'wave';
  if (now1 === 'spark') { const l = letters(G.known).sort(() => rnd() - .5); [0, 1, 2].forEach(i => put('dot', l[i % l.length], .62 + i * .06, [-.3, .3, -.14][i])); }
  if (now1 === 'word') { put('pair', genPair(G), .72, -.22); put('word', genWord(G, 5, null, 3), .68, .24); }
  if (now1 === 'book') { G.foes = []; G.mana = 100; const used = new Set(); [-.32, .32, -.14].forEach((x, i) => put('word', genWord(G, 5, used, 3), .8 - i * .03, x)); }
  G.lastKey = G.lastHit = now; hud(); drawCoach();
}
function endSteps() {
  if (!G.tutor) return; const { steps } = G.tutor, i = G.i; if (steps.includes('spark')) S.did.base = 1; if (steps.includes('book')) S.did.book = 1; save(); $('#coach').hidden = true;
  if (G.rise) { G.tutor = null; G.foes = []; G.lock = null; onward(); } else start(i, G.daily, true);
}
/* ---------- the first run: straight into the fight, and it grows as fast as the player does ---------- */
const RISE = { quick: 420, sure: 750, jump: [1, 3, 6] }; // ms per key of a quick and of a confident player; how many lessons of new keys each of the three kinds gets after a wave
const riseTop = () => STAGES[S.lang].filter(s => s !== '^').length;
function onward() { // sparks at once, the hands only for those who look for the keys, then waves with a short lesson before anything new
  const r = G.rise, at = r.at++; if (at < 8) STAT.send('rise_step', { step: `${at}_${['sparks', 'hands', 'wave_letters', 'word', 'wave_pairs', 'wave_words', 'book', 'boss'][at]}`, skill: r.q });
  if (at === 0) teach(['spark']);
  else if (at === 1) { grade(); if (r.q < 2) teach(['hands']); else onward(); }
  else if (at === 3) { grade(); teach(['word']); }
  else if (at === 6) { grade(); teach(['book', 'cast']); }
  else if (at > 7) finish(true);
  else { if (at === 5) grade(); nextWave(); }
}
function grade() { // the middle time of a key and the share of mistakes since the last look
  const r = G.rise, all = r.times.sort((a, b) => a - b), n = all.length, ms = n ? all[n >> 1] : 1300, a = n ? n / (n + r.err) : 1, was = r.L;
  r.q = a < .8 ? 0 : ms < RISE.quick && a >= .9 ? 2 : ms < RISE.sure ? 1 : 0; if (r.q === 2) r.fast = (r.fast || 0) + 1;
  r.L = clamp(a < .8 ? r.L - (r.step > 1 ? Math.ceil(r.step / 2) : 0) : r.L + (n < 4 ? Math.ceil(RISE.jump[r.q] / 2) : RISE.jump[r.q]), 1, riseTop()); r.step = r.L - was; r.times = []; r.err = 0;
  Object.assign(G, knownUpTo(r.L - 1)); r.fresh = r.step > 0 ? letters([...STAGES[S.lang].slice(was, r.L).join('')]) : []; G.focus = r.fresh.length ? r.fresh : weakest(G.known, 4);
}
function note(ch, ms) { // ms = 0 is a mistake
  const r = G.rise; if (!r || ch === ' ') return; const k = r.seen[low(ch)] = r.seen[low(ch)] || { ok: 0, err: 0, ms: 0 }; if (ms) { k.ok++; k.ms += ms; if (!G.tutor || lessonNow() === 'spark') r.times.push(ms); } else k.err++;
}
const provenTo = () => { // lessons whose keys came out quickly and cleanly count as passed
  const at = STAGES[S.lang].findIndex((s, i) => { const k = letters(s).map(c => G.rise.seen[c]).filter(Boolean), sum = f => k.reduce((n, x) => n + x[f], 0), ok = sum('ok'); return ok < 2 || sum('err') > ok * (i ? .2 : .4) || (i > 0 && sum('ms') / ok > 750); }); // the first two keys are met by everybody, they ask for no speed
  return at < 0 ? riseTop() : at;
};
function drawCoach() {
  const c = $('#coach'), k = G.tutor, s = lessonNow(); G.coachBox = null; if (!s || G.book || G.paused) { c.hidden = true; return; }
  c.hidden = false; const [a, b] = t().steps[s], all = k.steps.filter(x => x !== 'cast');
  const chip = G.rise && s === 'spark' ? `<button id="bLang"><img src="${pictureUrl('set_kb')}" alt="">${COURSES[S.lang]}</button>` : ''; // the course is a guess: it can be changed at once
  c.innerHTML = `<div class="dots">${all.length < 2 ? '' : all.map((x, i) => `<i class="${i <= all.indexOf(s === 'cast' ? 'book' : s) ? 'on' : ''}"></i>`).join('')}</div><h2>${a}</h2><p>${b}</p>${s === 'hands' ? `<div class="seq">${G.seq.map((x, i) => `<i class="${i < G.si ? 'ok' : i === G.si ? 'cur' : ''}">${x === ' ' ? '<u></u>' : esc(x)}</i>`).join('')}</div>` : ''}<button id="bSkip">${t().skipSteps}</button>${chip}`;
  const box = c.getBoundingClientRect(); G.coachBox = { x: W / 2, y: box.top + box.height / 2, w: box.width, h: box.height }; // the letters of the monsters stay clear of it
}

/* ---------- advice: which spell fits this very moment ---------- */
const FITS = { danger: ['wind', 'frost', 'ward', 'storm', 'meteor'], hurt: ['heal'], crowd: ['storm', 'meteor', 'frost', 'wind'], boss: ['meteor', 'frost', 'wind', 'storm'], full: ['storm', 'meteor', 'frost', 'wind', 'ward'], ready: ['frost', 'wind', 'storm', 'meteor', 'ward'] };
function advice() {
  if (G.mode !== 'wave' || !G.foes.length) return null;
  const can = myBook().filter(id => G.mana >= SPELLS[id].cost && !(id === 'ward' && G.ward)); if (!can.length) return null;
  const ms = msNow(), slow = Math.pow(.88, G.perks.fuse || 0); let work = 0, late = false;
  for (const f of [...G.foes].sort((a, b) => b.p - a.p)) { // is there time to type everybody before they reach the wall?
    work += (f.txt.length - f.i) * ms + 300; const left = (1 - f.p) / (f.v * slow) * 1000 + Math.max(0, f.frozen - now); if (f.p > .3 && left < work * 1.05) late = true;
  }
  const lord = G.foes.find(f => f.type === 'boss');
  const why = { danger: late, hurt: !endlessLife() && G.hp <= LIFE() / 2, crowd: G.foes.length > 3 || (G.foes.length === 3 && G.mana >= 45), boss: lord && lord.p > .3 && lord.txt.length - lord.i > 8 && !(lord.frozen > now), full: G.mana >= 70 && (G.foes.length > 1 || lord), ready: S.casts < 3 };
  for (const k in FITS) if (why[k]) { const id = (k === 'danger' && G.foes.length > 2 ? ['storm', ...FITS[k]] : FITS[k]).find(x => can.includes(x)); if (id) return { id, why: k }; }
  return null;
}
const noBook = () => !!G.rise && G.rise.at < 7; // in the first run the book comes with its own lesson
function drawTip() { // a few times a second; a shown tip stays for a moment so it can be read
  const box = $('#tip'), old = G.tip, urgent = a => a && (a.why === 'danger' || a.why === 'hurt');
  let a = !S.tips || G.tutor || noBook() || G.book || G.mode !== 'wave' ? null : advice();
  if (a && old && old.id === a.id && old.why === a.why) a = old; else if (old && a && now - old.at < 1500 && !urgent(a)) a = old;
  const side = G.foes.some(f => f.type === 'boss') ? ' side' : '', place = `${W}x${H}${side}`; if (a === old && place === G.tipAt) return; G.tip = a; G.tipAt = place; box.hidden = !a; if (!a) return; a.at = a.at ?? now;
  box.className = (urgent(a) ? 'hot' : '') + (S.casts > 5 ? ' slim' : '') + side; // who has cast a few spells knows what they do: one line hides less of the field; // the overlord stands in the middle, his phrase is on the right
  box.innerHTML = `<kbd>${t().space}</kbd><img src="${pictureUrl('icon' + SPELLS[a.id].icon)}" alt=""><div><small>${t().why[a.why]}</small><b>${t().spells[a.id][0]}</b><span>${t().spells[a.id][1]}</span></div>`;
  const b = box.getBoundingClientRect(); G.tipBox = { x: side ? 14 * Z + b.width / 2 : W / 2, y: b.top + b.height / 2, w: b.width, h: b.height };
}

function drill() {
  const k = stageKeys(G.i);
  if (k[0] === '^') G.seq = [...'fjFJdkDK'].map(c => { const r = charAt['Key' + c.toUpperCase()]; return isCap(c) ? up(r) : r; });
  else { const [a, b, c] = k; G.seq = c ? [a, b, c, a, b, c, c, b, a, c] : [a, b, a, b, a, a, b, b, a, b]; }
  G.si = 0; G.lastKey = now; drawDrill();
}
function drawDrill() {
  if (G.tutor) return drawCoach();
  const k = stageKeys(G.i), cap = k[0] === '^', c = $('#card');
  c.className = 'drill'; c.hidden = false;
  const keys = cap ? `<div style="--c:${FCOL[0]}"><b>Shift</b>${esc(t().shiftGo)}</div>`
    : k.map(x => `<div style="--c:${FCOL[fingerOf(x)]}"><b>${esc(up(x))}</b>${t().fingers[fingerOf(x)]}</div>`).join('');
  c.innerHTML = `<h2>${t().drill}</h2><div class="nk">${keys}</div><p>${esc(t().tips[G.i % t().tips.length])}</p><p class="hint">${t().drillGo}</p>
    <div class="seq">${G.seq.map((x, i) => `<i class="${i < G.si ? 'ok' : i === G.si ? 'cur' : ''}">${esc(x)}</i>`).join('')}</div>`;
}

/* ---------- waves ---------- */
// the trial knows nothing about the player yet, so it follows the speed of this very run
const msNow = () => G.rise ? clamp((G.typeMs + 900 * 6) / (G.ok + 6), 90, 1500) : !G.trial ? msPerChar(G.known) : S.diff.adapt ? clamp((G.typeMs + 330 * 20) / (G.ok + 20), 90, 900) * P().ease : 330;
// 0 for learners (their pace stays gentle), 1 for quick typists; the heat grows while monsters fall far from the wall and drops when one gets through
const fast = () => clamp((420 - msNow()) / 250, 0, 1);
const heatUp = p => { const top = 1 + clamp((400 - msNow()) / 130, 0, HEAT_TOP); if (p < .3) G.heat = Math.min(top, G.heat + .05); else if (p > .6) G.heat = Math.max(1, G.heat - .06); };
const HEAT_TOP = 1.7;
function nextWave() {
  if (G.wave) save(); G.mode = 'wave'; G.wave++; G.guard = G.perks.guard ? 1 : 0; $('#card').hidden = true;
  if (G.endless) { G.focus = weakest(G.known, 4); G.chapter = Math.floor((G.wave - 1) / 4) % 3; }
  const q = [], used = new Set(), add = (type, txt) => q.push({ type, txt });
  const single = () => { const c = Math.random() < .7 ? weighted(G.focus, need) : weighted([...G.known], need); return G.caps && !G.endless && Math.random() < .5 && /\p{L}/u.test(c) ? capital(c) : c; };
  if (G.trial) { G.chapter = G.wave - 1; G.caps = G.finale = G.wave === lastWave(); }
  const more = clamp(650 / msNow(), 1, 2.4) * S.diff.density, x = k => Math.max(2, Math.round(k * more)), word = m => add('word', dress(G, genWord(G, m, used))); // quick typists get longer waves
  if (G.rise) {
    const { q: k } = G.rise, some = (n, f) => { for (let i = 0; i < n; i++) f(i); }, ls = letters(G.known);
    if (G.wave === 1) some(5 + 2 * k, i => add('dot', G.focus[i] || weighted(ls, need)));
    if (G.wave === 2) some(6 + k, i => i % 3 === 2 ? add('dot', weighted(ls, need)) : add('pair', genPair(G)));
    if (G.wave === 3) some(5 + 2 * k, i => i % 3 === 2 ? add('pair', genPair(G)) : word([4, 6, 8][k]));
    if (G.wave === 4) { some(2 + k, () => word([4, 6, 8][k])); add('boss', genPhrase(G)); }
  } else if (G.trial) {
    const [dots, pairs, words, len] = TRIAL.acts[G.wave - 1], n = k => Math.max(2, Math.round(k * S.diff.density * clamp(330 / msNow(), .7, 2)));
    for (let i = 0; i < n(dots); i++) add('dot', weighted(letters(G.known), need));
    for (let i = 0; i < n(pairs); i++) add('pair', genPair(G));
    for (let i = 0; i < n(words); i++) word(len);
    add('boss', genPhrase(G));
  } else if (G.endless) {
    for (let i = 0; i < Math.round((7 + G.wave) * S.diff.density); i++) { const r = Math.random(); r < .2 ? add('dot', single()) : r < .45 ? add('pair', genPair(G)) : word(9); }
    if (G.wave % 3 === 0) add('boss', genPhrase(G));
  } else if (G.wave === 1) for (let i = 0; i < x(14); i++) add('dot', single());
  else if (G.wave === 2) for (let i = 0; i < x(12); i++) add('pair', genPair(G));
  else if (G.wave === 3) for (let i = 0; i < x(9); i++) i % 4 === 3 ? add('pair', genPair(G)) : word(6);
  else { for (let i = 0; i < x(4); i++) word(7); add('boss', genPhrase(G)); }
  G.again.forEach((x, n) => { x.at = 2 + n * 2; });
  Object.assign(G, { queue: q, total: q.length, done: 0, spawnT: .5, lock: null, lastKey: now, owed: 0, group: G.endless || G.trial || G.wave > 1 ? 3 : 2 });
  G.load = (G.trial ? [0, .74, .86, 1][G.wave] : G.endless ? .7 + G.wave * .1 : [0, .62, .7, .78, .84][G.wave]) * Math.sqrt(S.diff.density);
  say(G.trial ? t().chapters[G.chapter][0] : `${t().wave} ${G.wave}${G.endless ? '' : ': ' + t().waves[G.wave - 1]}`, 1900);
  if (G.rise?.fresh.length && G.rise.fresh.length < 5) say(`${t().drill}: ${G.rise.fresh.map(up).join('  ')}`, 3200);
  if (G.trial && G.wave === 1) later(1900, () => say(t().trialGo, 4200)); snd('go'); hud();
}
function spriteFor(it) {
  if (it.type === 'boss') return 'boss' + G.chapter;
  if (it.type === 'dot') return Math.random() < .7 ? 'slime' : 'imp';
  if (it.type === 'pair') return Math.random() < .6 ? 'goblin' : 'imp';
  if (!it.cap && (G.i >= 7 || G.endless || G.trial) && Math.random() < .16) return 'ghost';
  return it.txt.length > 5 ? 'golem' : 'skeleton';
}
function comeBack(it, first) { // a mistake returns a few monsters later: the same letters in another word
  if (it.type === 'boss') { // a boss without a second life brings the mistakes at once
    const echo = G.finale ? null : genEcho(G); if (!echo) return;
    it.txt = echo.txt; it.marks = echo.marks; it.parts = echo.parts; later(2700, () => { if (G.foes.some(f => f.marks === it.marks)) say(`${t().echo}: ${echo.parts.map(up).join('  ')}`, 3200); }); return;
  }
  for (const x of G.again.filter(x => G.done >= x.at)) {
    const { part } = x, txt = it.type === 'word' ? genWith(G, part, 8) : (it.type === 'pair') === part.length > 1 ? part : null;
    if (!txt || first.has(txt[0])) continue;
    const at = txt.indexOf(part); it.txt = cased(G, txt); it.marks = new Set([...part].map((_, k) => at + k)); it.part = part; G.again.splice(G.again.indexOf(x), 1); return;
  }
}
/* the dragon's memory: every mistake of the run waits here for the boss, a clean repeat wipes it out */
const memory = () => Object.entries(G.miss).sort((a, b) => b[1] - a[1]).map(x => x[0]);
function remember(part) {
  const fresh = !G.miss[part]; G.miss[part] = (G.miss[part] || 0) + 1; G.fixed.delete(part); G.memAt = part;
  if (/^[\p{L}']+$/u.test(part) && G.again.length < 4 && !G.again.some(x => x.part === part)) G.again.push({ part, at: G.done + 3 });
  if (fresh && !G.memTold) { G.memTold = 1; say(`${t().mem}: ${up(part)}`, 2600); }
}
function forget(parts) { parts.forEach(p => { if (G.miss[p]) { delete G.miss[p]; G.fixed.add(p); } G.again = G.again.filter(x => x.part !== p); }); }
function spawn(extra) {
  // prefer an item whose first letter is not on the field yet, so the target is never ambiguous
  const first = new Set(G.foes.map(f => low(f.txt[f.i]))), at = G.queue.findIndex(q => (q.type !== 'boss' || G.queue.length === 1) && !first.has(low(q.txt[0])));
  const it = extra || G.queue.splice(Math.max(0, at), 1)[0]; if (!extra) comeBack(it, first);
  const ms = msNow(), q = fast(), work = clamp(ms * 1.6, 180, 500) + it.txt.length * ms, wide = labelBox(it)[0] / 2 + 12;
  it.cap = it.type === 'word' && isCap(it.txt[0]);
  let x = keyMid(codeOf[low(it.txt[0])])[0]; const near = G.foes.filter(f => f.p < .3);
  if (it.type !== 'dot' && near.length) x = [...HOME.map(c => keyMid(c)[0]), x].map(v => [v, Math.min(...near.map(f => Math.abs(f.x - v)))]).sort((a, b) => b[1] - a[1])[0][0];
  // the arena is wider than the keyboard: spread the monsters over it
  x = W / 2 + (x - W / 2) * clamp((W * .86) / (u * 13), 1, 1.7); if (it.type === 'boss') x = W / 2;
  else if (Math.abs(x - W / 2) < W * .11) x = W / 2 + (x < W / 2 || (x === W / 2 && Math.random() < .5) ? -1 : 1) * W * .11; // nobody hides behind the mage
  x = clamp(x, Math.min(wide, W / 2), Math.max(W - wide, W / 2));
  const k = G.endless ? 3.7 / (1 + G.wave * .12) : [0, 3.4, 3.1, 2.8, 2.6][G.wave] + (G.i < 3 && !G.trial ? .8 : 0);
  const time = (it.type === 'boss' ? clamp(work * k * .85, G.endless ? 5000 : 9000, 90000) : clamp(work * k, (G.endless ? Math.max(1500, 5200 - G.wave * 300) : 5500) * (1 - .5 * q), 28000)) / S.diff.speed / (1 + (G.heat - 1) * .25) / (G.endless ? 1 + Math.max(0, G.wave - 8) * .05 : 1), sprite = spriteFor(it);
  G.foes.push({ ...it, i: 0, x, p: 0, v: 1000 / time, seed: rnd(9), hit: -9e9, slow: 0, frozen: 0, born: now, sprite, fade: sprite === 'ghost', clean: true, phases: it.type === 'boss' && G.finale ? 1 : 0, callT: 6 });
  if (sprite === 'ghost' && !S.did.ghost) { S.did.ghost = 1; say(t().ghost, 4200); }
  if (it.type === 'boss') { say(t().bosses[G.chapter], 2600); snd('hurt'); quake(.4); }
  if (extra) return;
  // monsters come in groups: members follow closely, then a rest long enough to clear them
  G.owed += work / G.load / G.heat / 1000;
  if (--G.group > 0) G.spawnT = clamp(work / 2600, .6 - .35 * q, 1.6); else { G.spawnT = G.owed; G.owed = 0; G.group = G.i === 0 && G.wave === 1 ? 1 : G.wave < 3 && !G.endless && !G.trial ? 2 : 3 + (G.endless ? Math.floor(G.wave / 5) : 0); }
}
const nearest = () => G.foes.reduce((a, f) => !a || f.p > a.p ? f : a, null);
const bookLeft = () => G.book.items.filter(x => x.ok && x.txt.startsWith(G.book.sel));
function wanted() { // the character the player should type now
  if (!G) return '';
  if (G.mode === 'drill') return G.seq[G.si] || '';
  if (G.mode === 'hall') return G.lines[G.li]?.[G.ci] || '';
  if (G.mode !== 'wave') return '';
  if (G.book) return G.book.sel ? bookLeft()[0].txt[G.book.sel.length] : '';
  if (G.tutor && ['book', 'cast'].includes(lessonNow())) return lessonNow() === 'book' ? ' ' : '';
  const f = G.lock || nearest(); return f ? f.txt[f.i] : '';
}

/* ---------- typing ---------- */
function press(e) {
  let code = normCode(e.code); G.press[code] = now;
  if (G.mode === 'wave' && G.book) return pressBook(e, code);
  if (lessonNow() === 'book') { if (code === 'Space') { openBook(); G.tutor.n++; drawCoach(); } return; }
  if (lessonNow() === 'cast') return;
  const want = wanted();
  if (G.mode === 'wave' && code === 'Space' && want !== ' ') { if (!noBook() && now - G.lastKill > (G.tip ? 250 : 600)) openBook(); return; } // a habitual space right after a word is harmless
  if (!want) return;
  if (G.mode !== 'wave') {
    if (!matches(want, e)) return bad(want, code);
    good(want, null, keyRect[code] ? code : codeOf[low(want)]);
    if (G.mode === 'drill') { if (++G.si >= G.seq.length) { gather(); if (G.tutor) nextStep(); else nextWave(); } else drawDrill(); } else hallNext();
    return;
  }
  if (!keyRect[code]) code = codeOf[low(want)]; // some input methods send no key position
  const f = G.lock = G.lock || (G.foes.filter(x => matches(x.txt[x.i], e)).sort((a, b) => b.p - a.p)[0] || null);
  if (!f || !matches(f.txt[f.i], e)) return bad(want, code);
  good(f.txt[f.i], f, code);
}
function good(ch, f, code) {
  const gap = now - G.lastHit, inHall = G.mode === 'hall', inWord = !G.cut && (f ? f.i > 0 : inHall && G.ci > 0), prev = f ? f.txt[f.i - 1] : inHall ? G.lines[G.li][G.ci - 1] : '';
  // time to the first letter includes finding the target, so it counts with a discount
  const ms = inWord ? gap : Math.max(120, now - Math.max(G.lastKey, f ? f.born + 900 : 0) - 250);
  // waiting for the next monster is not typing; the first letter costs no less than the usual one, or the shown speed would flatter
  const spent = Math.min(inWord ? gap : Math.min(gap, Math.max(ms, G.typeMs / Math.max(1, G.ok))), 2000); G.cut = false;
  learn(ch, true, ms); note(ch, ms); if (inWord) learnPair(low(prev + ch), gap); logDay(spent, true);
  G.lastKey = G.lastHit = now; G.ok++; G.typeMs += spent; G.combo++; G.best = Math.max(G.best, G.combo); G.errAt = -9e9; snd('key');
  if (isCap(ch) && G.shiftSide && G.shiftSide !== shiftFor(ch)) say(t().shift, 1600);
  if (FLOW.includes(G.combo) && G.mode === 'wave') { say(t().flow[FLOW.indexOf(G.combo)], 1100); ring(...staffTip(), 150, ELEMENT.spark); }
  if (!f) { if (ch !== ' ') runeUp(ch, code, G.runeN = (G.runeN ?? -1) + 1, 8); if (ch === ' ' || G.runeN >= 7) { gather(); G.runeN = -1; } return hud(); }
  addMana(1 + flowTier() * .25);
  const from = f.type === 'boss' ? f.txt.lastIndexOf(' ', f.i - 1) + 1 : 0, len = f.type === 'boss' ? (f.txt.indexOf(' ', f.i) + 1 || f.txt.length + 1) - 1 - from : f.txt.length;
  G.kind = f.type === 'boss' ? bossKind(f) : kindOf(f); if (ch !== ' ') runeUp(ch, code, f.i - from, len);
  f.i++; f.hit = now; if (G.perks.blot) f.slow = now + 1200;
  if (ch === ' ') { // every word of a phrase is a spell of its own
    const kind = G.kind, d = castShot(kind, f); later(d, () => { impact(kind, f); snd(kind); f.hit = now; }); f.p = Math.max(0, f.p - .05); if (G.foes.length > 1) G.lock = null;
  }
  if (f.i >= f.txt.length) finishWord(f, gap);
  if (G.perks.wave && G.combo % 15 === 0) { pushAll(.22); gust = now + 700; }
  hud();
}
function finishWord(f, gap) {
  if (f.phases > 0) { // the lord of a chapter gets up once more and throws the mistakes of this run back
    f.phases--; const echo = genEcho(G); const d = castShot('meteor', f); later(d, () => { impact('meteor', f); snd('meteor'); }); f.txt = echo?.txt || cased(G, genWord(G, 7, new Set(), 4)); f.marks = echo?.marks; f.parts = echo?.parts; f.clean = true; later(d, () => say(echo ? `${t().echo}: ${echo.parts.map(up).join('  ')}` : t().noEcho, 3200)); f.i = 0; f.p = Math.max(0, f.p - .45); G.lock = null; return;
  }
  const kind = kindOf(f); slay(f, kind);
  if (f.marks && f.clean) {
    forget(f.parts || [f.part]);
    if (f.type !== 'boss') { addMana(6); say(`${t().forgot}: ${up(f.part)}`, 1700); ring(fxp(f), fy(f) - foeH(f) * .5, 130, '#ffd76a'); }
    else if (!G.endless) { G.hp = Math.min(LIFE(), G.hp + 1); snd('heal'); say(t().echoClean, 2200); }
  } else if (f.type === 'boss' && f.parts && !G.finale) f.parts.forEach(p => { if (G.miss[p]) G.left = [...(G.left || []), p]; delete G.miss[p]; }); // it has been thrown, the next boss brings something else
  if (kind === 'bolt' && gap < 260) { // a quick pair makes the bolt jump on
    const n = G.perks.roll ? 3 : 1, to = others(f).slice(0, n); if (to.length) floatText(t().chain, fxp(f), fy(f) - foeH(f), ELEMENT.bolt);
    to.forEach(o => { later(90, () => lightning(fxp(f), fy(f) - foeH(f) * .4, fxp(o), fy(o) - foeH(o) * .4)); erase(o, 1); });
  }
  if (kind === 'fire') G.foes.forEach(o => { if (Math.abs(fxp(o) - fxp(f)) < 190 && Math.abs(o.p - f.p) < .3) { o.p = Math.max(0, o.p - .07); o.hit = now; } });
  if (kind === 'ice') G.foes.forEach(o => { if (Math.abs(fxp(o) - fxp(f)) < W * .22) o.frozen = Math.max(o.frozen, now + 1200); });
  if (G.perks.rico) { const o = others(f)[0]; if (o) erase(o, 1); }
}
const others = f => G.foes.filter(o => o !== f && o !== G.lock).sort((a, b) => b.p - a.p);
const later = (ms, f) => G.events.push({ at: now + ms, f });
const pushAll = v => G.foes.forEach(f => { f.p = Math.max(0, f.p - v); });
const addMana = v => { const was = G.mana, min = Math.min(...myBook().map(id => SPELLS[id].cost)); G.mana = Math.min(100, G.mana + v * (G.perks.spring ? 1.5 : 1)); if (!G.told && !S.tips && was < min && G.mana >= min && G.mode === 'wave') { G.told = 1; say(t().openBook, 3200); } };
function slay(f, kind) {
  G.foes = G.foes.filter(x => x !== f); if (G.lock === f) G.lock = null; G.done++; G.kills++; G.lastKill = now; heatUp(f.p);
  const d = castShot(kind, f); f.deadAt = now + d; f.by = kind; ghosts.push(f); manaOrbs(f, d); later(d, () => { impact(kind, f); snd(kind); });
}
function erase(f, n, deadly) { // spells rub letters out; only strong ones may finish a monster
  if (!G.foes.includes(f)) return; const left = f.txt.length - f.i;
  if (deadly && left <= n && f.type !== 'boss') return slay(f, deadly);
  f.i += Math.min(n, left - 1); if (f.txt[f.i] === ' ') f.i++; f.hit = now; if (G.lock === f) G.cut = true;
}
function bad(want, code) {
  const aim = G.mode === 'wave' && !G.book ? G.lock || (G.foes.length === 1 && !G.tutor ? G.foes[0] : null) : null, sure = G.mode !== 'wave' || G.book || aim || G.foes.length < 2; // with several monsters and no target nobody knows which key was meant
  G.err++; G.flash[code] = now; G.errAt = now; if (want && sure) { learn(want, false); note(want, 0); } if (G.rise) G.rise.err++; logDay(0, false);
  if (aim && want && want !== ' ') {
    const part = low(aim.i && aim.txt[aim.i - 1] !== ' ' ? aim.txt[aim.i - 1] + want : want); aim.clean = false; if (!G.tutor) remember(part);
  } runeCrumble(code); snd('bad');
  if (G.guard) G.guard = 0;
  else if (S.diff.miss) {
    G.combo = 0; const f = G.lock;
    if (S.diff.miss === 2 && f && !G.book) { f.i = f.type === 'boss' ? f.txt.lastIndexOf(' ', f.i - 1) + 1 : 0; gather(); }
  }
  hud();
}

/* ---------- spell book ---------- */
const trueName = id => { const w = SPELL_WORDS[S.lang][id], known = allSpells() || G ? G.known : learned().known; return [...w].every(c => known.has(c)) ? w : null; };
function spellWord(id) { // the true name, or one plain word for the whole run while its letters are not taught yet; no word hides another
  if (G.words[id]) return G.words[id];
  const taken = myBook().filter(x => x !== id).map(x => G.words[x] || trueName(x)).filter(Boolean), g = { ...G, focus: weakest(G.known, 4), caps: false }, [a, b] = SPELLS[id].len; let w = trueName(id);
  for (let i = 0; !w || (i < 300 && taken.some(x => x.startsWith(w) || w.startsWith(x) || (i < 40 && x[0] === w[0]))); i++) { w = genWord(g, b, null, a); if (w.length < a) w = genFake(g, a); }
  return G.words[id] = w;
}
function openBook() {
  const ids = myBook(); if (!ids.length) return;
  if (G.mana < Math.min(...ids.map(id => SPELLS[id].cost))) return say(t().noMana, 1100);
  const best = G.tutor ? null : advice();
  G.book = { at: now, best, sel: '', items: ids.map(id => ({ id, txt: spellWord(id), ok: G.mana >= SPELLS[id].cost })) };
  gather(); snd('book'); $('#note').hidden = $('#tip').hidden = true; G.tip = null; drawBook();
}
function closeBook() { G.book = null; $('#book').hidden = true; gather(); G.lastKey = now; G.cut = true; if (lessonNow() === 'cast') { G.tutor.n--; drawCoach(); } }
function drawBook() {
  const b = $('#book'), k = G.book; b.hidden = false;
  b.innerHTML = `<div class="pages">${k.items.map(x => { const on = x.ok && x.txt.startsWith(k.sel); return `<div class="sp ${on ? '' : 'off'} ${x.id === k.best?.id ? 'best' : ''}" style="--c:${SPELLS[x.id].col}">${x.id === k.best?.id ? `<u>${t().why[k.best.why]}</u>` : ''}<img src="${pictureUrl('icon' + SPELLS[x.id].icon)}" alt=""><b>${t().spells[x.id][0]}</b><small>${t().spells[x.id][1]}</small>
    <span class="inc">${[...x.txt].map((c, i) => `<i class="${on && i < k.sel.length ? 'ok' : on && i === k.sel.length ? 'cur' : ''}">${esc(c)}</i>`).join('')}</span><em>${t().mana} ${SPELLS[x.id].cost}</em></div>`; }).join('')}</div><p>${G.tutor ? t().steps.cast[1] : t().bookHint}</p>`;
}
function pressBook(e, code) {
  if (code === 'Space') return closeBook();
  const n = G.book.sel.length, hit = bookLeft().filter(x => matches(x.txt[n], e));
  if (!hit.length) return bad(n ? wanted() : '', code);
  const ch = hit[0].txt[n], gap = now - G.lastHit; learn(ch, true, n ? gap : 0); if (n) learnPair(G.book.sel.at(-1) + ch, gap); const spent = Math.min(2000, n ? gap : Math.max(120, now - G.book.at - 250)); logDay(spent, true);
  G.lastKey = G.lastHit = now; G.ok++; G.typeMs += spent; G.combo++; G.best = Math.max(G.best, G.combo); G.errAt = -9e9; snd('key');
  G.book.sel += ch; runeUp(ch, code, n, hit[0].txt.length);
  const done = hit.find(x => x.txt === G.book.sel); if (done) { if (G.tutor) { const k = G.tutor; k.n = k.steps.length; later(1800, () => { if (G.tutor === k) { G.foes = []; endSteps(); } }); } closeBook(); cast(done.id); } else drawBook(); hud();
}
function cast(id) {
  const tough = G.endless ? 1 / (1 + G.wave * .07) : 1; // the longer the siege, the less cold and wind stop the monsters
  const L = spellLv(id), sp = SPELLS[id], [x, y] = staffTip(); G.mana -= sp.cost; S.casts++; G.castAt = now; ring(x, y, 240, sp.col, 1.6); burst(x, y, sp.col, 40, 320, 60, 5); flash = { col: sp.col, l: .3 }; say(t().spells[id][0], 1200);
  if (id === 'frost') { snd('ice'); snow = now + 2200; [...G.foes].sort((a, b) => b.p - a.p).forEach((f, i) => { f.frozen = now + (2500 + 1000 * L) * tough; f.look = { turn: i }; later(i * 70, () => impact('ice', f)); }); }
  if (id === 'wind') { snd('wind'); gust = now + 700; G.foes.forEach(f => picFx('fx_vortex', 0, 0, foeH(f) * .75, 1.1, { f, spin: 9 })); pushAll((.22 + .08 * L) * tough); }
  if (id === 'storm') { snd('bolt'); dark = now + 900 + 130 * L; [...G.foes].sort((a, b) => b.p - a.p).slice(0, 2 + L).forEach((f, i) => later(i * 130, () => { lightning(fxp(f), -20, fxp(f), fy(f) - foeH(f) * .4, ELEMENT.bolt, 320); impact('bolt', f); quake(.15); erase(f, 2, 'bolt'); hud(); })); }
  if (id === 'ward') { snd('ward'); G.ward += L; G.wardAt = now; }
  if (id === 'heal') { snd('heal'); picFx('fx_bloom', W / 2, wallY - mageH() * .42, mageH() * .85, .9, { a: 0, spin: 1.2 }); burst(W / 2, wallY - mageH() * .3, '#7be08f', 26, 190, -160, 5); G.hp = Math.min(LIFE(), G.hp + 1 + L); }
  if (id === 'meteor') { const f = nearest(); if (f) { G.castAt = now; const d = castShot('meteor', f); others(f).slice(0, 4).forEach((o, i) => later(castShot('meteor', o, { size: .5, wait: 60 + i * 80 }), () => impact('meteor', o, .4))); later(d, () => { impact('meteor', f); snd('meteor'); [...G.foes].forEach(o => erase(o, 2 + L, 'spark')); hud(); }); } }
}

/* ---------- losses, gifts, results ---------- */
function breach(f) {
  const back = f.type === 'boss' ? .35 : endlessLife() || G.rise ? .12 : 0; // an overlord never slips past, and without hearts to lose everybody has to be beaten
  if (back) {
    const x = fxp(f); f.p = back; f.hit = now; G.combo = 0; G.heat = Math.max(.8, G.heat * .75); quake(.45); snd('hurt'); burst(x, wallY - 10, '#ff7466', 24, 240);
    if (G.ward > 0) { G.ward--; G.wardAt = now; snd('ward'); ring(x, wallY, 170, '#ffd98a'); } else if (!endlessLife()) { G.hp = G.rise ? Math.max(1, G.hp - 1) : G.hp - 2; flash = { col: '#c02a30', l: .4 }; }
    hud(); if (G.hp <= 0) finish(false); return;
  }
  G.foes = G.foes.filter(x => x !== f); if (G.lock === f) { G.lock = null; gather(); } G.done++; const x = fxp(f);
  if (G.ward > 0) { G.ward--; G.wardAt = now; snd('ward'); ring(x, wallY, 170, '#ffd98a'); burst(x, wallY - 20, '#ffd98a', 26); return hud(); }
  G.hp--; G.heat = Math.max(.8, G.heat * .7); G.spawnT = Math.max(G.spawnT, 1.4); G.rest = now + 1400; G.combo = 0; /* a moment to breathe after a loss */ quake(.45); flash = { col: '#c02a30', l: .4 }; burst(x, wallY - 10, '#ff7466', 24, 240); snd('hurt'); hud(); if (G.hp <= 0) finish(false);
}
function perkCard() {
  G.mode = 'perk'; const free = PERKS.filter(k => !(k === 'guard' && !S.diff.miss) && !(k === 'roll' && !G.endless && !G.trial && G.wave > 2)).filter(k => k === 'heal' ? G.hp < LIFE() : !G.perks[k] || (k === 'fuse' && G.perks.fuse < 3)).filter(k => k !== 'spring' || myBook().length).sort(() => rnd() - .5).slice(0, 3);
  if (!free.length) return nextWave();
  G.offer = free; drawPerks();
}
function drawPerks() {
  const free = G.offer, c = $('#card'), kb = [up(charAt.KeyF), t().space, up(charAt.KeyJ)];
  c.className = 'perk'; c.hidden = false; G.cardAt = now;
  c.innerHTML = `<h2>${t().perk}</h2><p class="hint">${t().perkSub}</p><div class="pk">${free.map((k, i) => `<button data-p="${i}"><kbd>${kb[i]}</kbd><img src="${pictureUrl('perk' + PERKS.indexOf(k))}" alt=""><b>${t().perks[k][0]}</b>${t().perks[k][1]}</button>`).join('')}</div>`;
}
function takePerk(i) {
  const k = G?.mode === 'perk' && G.offer[i]; if (!k) return;
  if (k === 'heal') G.hp = Math.min(LIFE(), G.hp + 2); else G.perks[k] = (G.perks[k] || 0) + 1;
  nextWave();
}
const acc = () => G.ok + G.err ? G.ok / (G.ok + G.err) : 1;
const inWords = () => ['en', 'fr', 'es', 'it'].includes(S.ui), speed = v => Math.round(inWords() ? v / 5 : v); // some countries count words per minute, others characters
const cpm = () => G.typeMs > 1500 ? Math.round(G.ok / (G.typeMs / 60000)) : 0;
const figs = a => a.map(([v, s]) => `<div><b>${v}</b><span>${s}</span></div>`).join('');
function finish(win) {
  const had = Object.keys(SPELLS).filter(hasSpell); if (G.book) closeBook();
  $('#tip').hidden = true; G.mode = 'end'; G.foes = []; G.queue = []; G.win = win; snd(win ? 'win' : 'hurt'); G.cardAt = now;
  const a = Math.floor(acc() * 100), p = P(); let stars = 0;
  const best = p.best; if (G.endless && !endlessLife()) p.best = Math.max(p.best, G.wave);
  else if (G.rise) { for (let i = provenTo(); i--;) p.stars[i] = Math.max(p.stars[i] || 0, 1); sel = null; }
  else if (G.trial) { if (win) p.trial = Math.max(p.trial, cpm()); }
  else if (win && !G.hall) { stars = a >= 98 ? 3 : a >= 95 ? 2 : a >= 90 ? 1 : 0; p.stars[G.i] = Math.max(p.stars[G.i] || 0, stars); }
  if (G.i >= 0 || G.rise) p.owe = [...new Set([...memory(), ...(G.left || []), ...p.owe])].filter(x => !G.fixed.has(x) && /^[\p{L}']{1,3}$/u.test(x)).slice(0, 3);
  const day = ((G.daily && win) || (!!G.rise && !S.day.n)) && markDay(), week = day && S.day.n % 7 === 0 ? S.day.n / 7 : 0, prize = PRIZES[week - 1];
  if (G.i >= 0 || G.trial) p.ease = win ? Math.max(1, p.ease - .1) : Math.min(1.8, p.ease + .15);
  const gems = Math.round(G.hall ? (a >= 90 ? 12 : 5) : G.kills * .4 + stars * 8 + (G.trial && win ? 20 : 0) + (G.endless ? G.wave * 3 : 0)) + (week && !prize ? WEEK_GEMS : 0); S.gems += gems;
  const got = Object.keys(SPELLS).filter(id => hasSpell(id) && !had.includes(id)); got.forEach(id => { if (S.book.length < 3 && !S.book.includes(id)) S.book.push(id); });
  save(); STAT.end(G, win ? 'win' : 'lose', { stars, stars_n: stars, skill: G.rise?.q });
  if (day) STAT.send('day_done', { lit: S.day.n, first: !!G.rise, stars }); if (prize) STAT.send('prize', { item: prize.id });
  const course = win && stars && G.i === lastStage() && !G.all; const rank = !G.rise ? 0 : G.rise.L === riseTop() && G.rise.fast > 1 && a >= 85 ? 2 : won() > 1 ? 1 : 0; G.next = G.rise ? (rank > 1 ? -3 : nextUp()) : G.trial ? (win ? -1 : -3) : G.all ? (win ? -1 : G.i) : course ? -3 : win && stars ? G.i + 1 : G.i;
  G.res = { win, stars, gems, got, a, course, best, rank, day, prize, first: day && !!G.rise }; drawEnd();
}
function drawEnd() {
  if (G.res.day) return drawDay();
  const { win, stars, gems, got, a, course, best, rank } = G.res, weak = slowest([...G.known], 3).map(up), c = $('#card'); c.className = 'end'; c.hidden = false;
  const mins = Math.floor(LANGS.reduce((s, l) => s + (S[l].days[dayKey()]?.ms || 0), 0) / 60000);
  c.innerHTML = `<h2>${G.rise ? t().risen : G.hall ? t().hallDone : G.endless ? t().over : win ? t().win : t().lose}</h2>${win && !G.hall && !G.trial && !G.rise ? `<div class="st">${starHtml(stars)}</div>` : ''}
    <div class="fig">${figs([...(G.endless ? [[G.wave, t().reached]] : G.trial ? inWords() ? [] : [[Math.round(cpm() / 5), t().wpm]] : []), [a + '%', t().acc], [speed(cpm()), t().cpm], [G.best, t().combo], ['+' + gems, many(gems, t().gems)]])}</div>
    ${gotHtml(got)}
    <p>${G.rise ? t().risenV[rank] : course ? t().courseDone : G.endless ? (G.wave > best && !endlessLife() ? `<b class="rec">${t().newBest}</b>` : best ? `${t().best2} ${best}` : '') : G.trial && win ? t().trialWon : G.hall ? '' : !win ? t().loseTip : !stars ? t().low : stars > 1 ? t().great : t().good}</p>${G.fixed.size && !G.hall ? `<p class="mended">${t().mended}: <b>${esc([...G.fixed].slice(0, 6).map(up).join('  '))}</b></p>` : ''}<p class="hint">${weak.length ? `${t().weak}: <b>${esc(weak.join('  '))}</b> &nbsp; ` : ''}${t().today}: <b>${mins} / 10 ${t().min}</b></p>
    <div class="go"><button class="main" id="cGo">${G.trial && win ? t().siege : course || G.next === -3 && G.rise ? t().trial : G.rise ? `${t().level} ${G.next + 1}: ${keyHtml(G.next)}` : G.next !== G.i ? t().next : t().again}</button>${G.hall || G.rise || (G.trial && !win) ? '' : `<button class="alt" id="cWeak">${t().trainWeak}</button>`}<button class="alt" id="cMenu">${t().menu}</button></div>`;
}
const gotHtml = got => got.map(id => `<div class="got"><img src="${pictureUrl('icon' + SPELLS[id].icon)}" alt=""><span><small>${t().learned}</small><b>${t().spells[id][0]}</b>${S.book.includes(id) ? t().spells[id][1] : `${t().swapFor} <span class="sw">${S.book.map(o => `<button data-swap="${o}" data-in="${id}" title="${t().spells[o][0]}" aria-label="${t().spells[o][0]}"><img src="${pictureUrl('icon' + SPELLS[o].icon)}" alt=""></button>`).join('')}</span>`}</span></div>`).join('');
/* the end of the task of the day */
function week() { // seven keys of this week: those that shine, the one of today, the gift
  const n = lit(), done = dayDone(), from = Math.floor((done ? n - 1 : n) / 7) * 7, p = PRIZES[from / 7], gift = !p ? 'gem' : p.part === 'staff' ? 'set_staff' : p.id;
  return `<span class="week">${[1, 2, 3, 4, 5, 6, 7].map(i => `<i class="${from + i <= n ? 'on' : ''} ${from + i === n + !done ? 'now' : ''}">${i === 7 ? `<img src="${pictureUrl(gift)}" alt="">` : from + i}</i>`).join('')}</span>`;
}
const prizeLine = () => { const [name, left] = nextPrize(); return fill(t().prizeIn, name, `${left} ${many(left, t().days)}`); };
function drawDay() {
  const { stars, gems, got, a, course, prize, first } = G.res, c = $('#card'), n = S.day.n, owe = P().owe, mended = [...G.fixed].slice(0, 3), next = nextUp();
  const box = (img, small, mid, text) => `<div class="got"><img src="${pictureUrl(img)}" alt=""><span><small>${small}</small>${mid}${text}</span></div>`;
  const keys = l => `<b class="mk lit">${l.map(x => `<i>${esc(x)}</i>`).join('')}</b>`, marks = l => `<b class="mk">${l.map(x => `<u>${esc(up(x))}</u>`).join('')}</b>`, runes = i => STAGES[S.lang][i] === '^' ? ['Shift'] : [...up(STAGES[S.lang][i])];
  const left = got.length ? gotHtml(got) : first ? (won() ? box('set_progress', t().know, keys(P().stars.flatMap((s, i) => s ? runes(i) : []).slice(0, 8)), `${t().counted}: ${won()}`) : '') : G.all || course ? '' : box('set_staff', stars ? t().dayNext : t().dayRetry, keys(runes(next)), stars ? '' : t().dayNeed);
  const right = owe.length ? box('boss2', t().mem, marks(owe), t().dayBack) : mended.length ? box('boss2', t().mended, marks(mended), '') : '';
  const more = G.next === -3 ? t().trial : G.next === -1 ? t().siege : first ? `${t().level} ${G.next + 1}: ${keyHtml(G.next)}` : stars ? t().dayMore : t().again;
  c.className = 'end day'; c.hidden = false;
  c.innerHTML = `<h2>${first ? t().dayOne : n % 7 ? t().dayOver : t().weekDone}</h2>${stars ? `<div class="st">${starHtml(stars)}</div>` : ''}${week()}<p class="big">${course ? t().courseDone : `${t().day} ${n}${prize ? '' : `. ${prizeLine()}`}`}</p>
    <div class="fig">${figs([[a + '%', t().acc], [speed(cpm()), t().cpm], ['+' + gems, many(gems, t().gems)]])}</div><div class="pair">${left}${right}</div>
    <div class="go"><button class="main" id="cGo">${prize ? t().prizeOpen : first ? more : t().tillTomorrow}</button>${prize ? '' : `<button class="alt" id="${first ? 'cMenu' : 'cMore'}">${first ? t().tillTomorrow : more}</button>`}</div>`;
}
function drawPrize() {
  const { prize } = G.res, c = $('#card'); want(prize.id); c.className = 'end day prize'; G.cardAt = now; G.gift = true; snd('win');
  c.innerHTML = `<h2>${t().prizeGot}</h2><div class="pbox ${prize.part}" style="--g:${prize.glow || '#ffd672'}"><img class="ray" src="${pictureUrl('fx_circle')}" alt=""><img class="it" src="${pictureUrl(prize.id)}" alt=""></div><b class="pname">${t().prizes[PRIZES.indexOf(prize)]}</b><p class="big">${prizeLine()}</p>
    <div class="go"><button class="main" id="cGo">${t().wearIt}</button><button class="alt" id="cMenu">${t().notNow}</button></div>`;
}
// in full screen the browser keeps Esc for itself (inside a frame it cannot be taken over), so another key is shown there
function pause(on) {
  if (!G || G.mode === 'end') return;
  $('#book').hidden = on || !G.book;
  G.paused = on; focusHint(); const c = $('#card'); $('#tip').hidden = true; G.tip = null;
  if (G.tutor) drawCoach();
  if (!on) { document.activeElement?.blur?.(); G.lastKey = G.lastHit = now; G.cut = true; focusHint(); if (G.mode === 'perk') drawPerks(); else if (G.tutor) c.hidden = true; else if (G.mode === 'drill') drawDrill(); else if (G.mode === 'hall') drawHall(); else c.hidden = true; return; }
  c.className = ''; c.hidden = false;
  c.className = 'pause'; c.innerHTML = `<h2>${t().pause}</h2>${soundBox()}${G.rise ? langs() : ''}
    <div class="box keys">${[`<kbd>${t().space}</kbd>`, '<kbd>Tab</kbd>'].map((k, i) => `<div>${k}<span>${t().keysV[i]}</span></div>`).join('')}</div>
    <div class="go"><button class="main" id="cGo">${t().resume}</button><button class="alt" id="cMenu"><img src="${pictureUrl('set_map')}" alt="">${t().quit}</button></div>`;
}
function toMenu() {
  STAT.quit(G);
  if (G?.endless && G.mode !== 'end' && !endlessLife()) P().best = Math.max(P().best, G.wave - 1);
  tab = G?.i >= 0 && !G.res?.day ? 0 : -1; if (G?.i >= 0) sel = G.mode === 'end' ? G.next : G.i;
  if (G?.rise) sel = null; G = null; clearFx(); save(); $('#hud').hidden = $('#card').hidden = $('#note').hidden = $('#book').hidden = $('#tip').hidden = $('#coach').hidden = $('#mem').hidden = true; document.body.classList.remove('run'); menu();
}
function cardGo() { if (G.paused) pause(false); else if (G.mode !== 'end') return;
  else if (G.gift) { const { part, id } = G.res.prize; S.wear[part] = id; STAT.send('wear', { item: id, from: 'gift' }); toMenu(); } else if (G.res.prize) drawPrize(); else if (G.res.day && !G.res.first) toMenu();
  else G.hall ? hall(G.hallKind) : start(G.endless ? -1 : G.next, G.daily && !G.win); }

/* ---------- quiet hall ---------- */
function hall(kind) {
  STAT.quit(G); base(-2, 'hall'); STAT.start(G); Object.assign(G, learned()); G.hallKind = kind; G.chapter = 0; G.focus = weakest(G.known, 3); G.lines = genLines(G, kind); G.li = G.ci = 0; G.lastHit = now; drawHall(); hud();
}
function drawHall() {
  const c = $('#card'), s = G.lines[G.li]; c.className = 'hall'; c.hidden = false;
  c.innerHTML = `<p class="hint">${G.warm ? t().warm : t().hallKinds[G.hallKind][0]}, ${t().line} ${G.li + 1} / ${G.lines.length}</p><div class="ln">${s.split(' ').map((w, n, a) => { const o = a.slice(0, n).join(' ').length + (n ? 1 : 0); return `<span>${[...(n < a.length - 1 ? w + ' ' : w)].map((ch, k) => { const i = o + k; return `<i class="${i < G.ci ? 'ok' : i === G.ci ? 'cur' : ''}">${ch === ' ' ? '&nbsp;' : esc(ch)}</i>`; }).join('')}</span>`; }).join('')}</div><p class="nx">${esc(G.lines[G.li + 1] || '')}</p>`;
}
function hallNext() { if (++G.ci >= G.lines[G.li].length) { G.ci = 0; G.li++; gather(); snd('spark'); ring(...staffTip(), 130, ELEMENT.ice); if (G.li >= G.lines.length) return G.warm ? warmed() : finish(true); } drawHall(); hud(); }

/* ---------- hud ---------- */
let noteT = 0;
function say(s, ms) { if (!G || G.mode !== 'wave') return; const n = $('#note'); n.textContent = s; n.hidden = false; noteT = now + ms; }
function hud() {
  $('#hearts').innerHTML = G.hall ? '' : endlessLife() ? '<i></i><i class="inf"></i>' : Array.from({ length: LIFE() }, (_, i) => `<i class="${i < G.hp ? '' : 'off'}"></i>`).join('');
  $('#wv b').innerHTML = G.tutor ? t().howto : G.warm ? t().warm : G.hall ? t().hall : G.mode === 'drill' ? `${t().level} ${G.i + 1}` : `${t().wave} ${G.wave}${G.endless ? (P().best ? ` <small>${t().best2} ${P().best}</small>` : '') : ' / ' + lastWave()}`;
  $('#wv s').style.width = (G.rise && G.tutor ? (G.rise.at - 1) / 7 * 100 : G.tutor ? Math.max(0, G.tutor.n) / G.tutor.steps.length * 100 : G.hall || G.warm ? (G.li / G.lines.length) * 100 : G.mode === 'drill' ? 0 : G.done / G.total * 100) + '%';
  const book = !G.hall && myBook().length > 0, m = $('#mana'); m.hidden = !book || noBook(); if (book) { $('#mana s').style.width = G.mana + '%'; const can = G.mana >= Math.min(...myBook().map(id => SPELLS[id].cost)); $('#mana b').innerHTML = `${t().mana} ${Math.floor(G.mana)}${can ? ` <kbd>${t().space}</kbd>` : ''}`; m.className = can ? 'full' : ''; }
  $('#hCombo').textContent = G.combo; $('#hAcc').textContent = Math.floor(acc() * 100) + '%'; $('#hCpm').textContent = speed(cpm());
  const mem = G.hall || G.warm || G.tutor || G.mode === 'drill' ? [] : memory(), key = mem.slice(0, 4).join() + mem.length + G.memAt, box = $('#mem'); box.hidden = !mem.length;
  if (key !== G.memKey) { G.memKey = key; box.innerHTML = `<i></i><span>${t().mem}</span>${mem.slice(0, 4).map(p => `<b class="${p === G.memAt ? 'new' : ''}">${esc(up(p))}</b>`).join('')}${mem.length > 4 ? `<em>+${mem.length - 4}</em>` : ''}`; G.memAt = ''; }
  const l = document.querySelectorAll('.num span'); [t().combo, t().acc, t().cpm].forEach((s, i) => { l[i].textContent = s; });
}

/* ---------- menu ---------- */
let sel = null, tab = -1; // -1 is the home screen, then the map, the grimoire, the quiet hall, the settings, the progress and the wardrobe
const starHtml = n => [1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('');
const seg = (id, opts, cur, cls = '') => `<div class="seg ${cls}">${opts.map((o, i) => `<button data-s="${id}" data-v="${i}" aria-pressed="${i === cur}">${o}</button>`).join('')}</div>`;
const row = (icon, label, ctl, cls = '') => `<div class="row ${cls}"><img src="${pictureUrl(icon)}" alt=""><span>${label}</span>${ctl}</div>`;
const toggle = (id, on) => `<button class="tgl" role="switch" aria-checked="${!!on}" data-s="${id}" data-v="${on ? 0 : 1}"><i></i></button>`;
const slider = (id, v, min, max, label) => `<div class="sl"><input type="range" data-r="${id}" aria-label="${label}" min="${min}" max="${max}" step="5" value="${v}" style="--p:${(v - min) / (max - min) * 100}%"><output>${v}%</output></div>`;
const volume = (id, icon, label) => row(icon, label, `<button class="mute" data-mute="${id}" aria-pressed="${!S[id]}" aria-label="${label}"><i></i></button>${slider(id, S[id], 0, 100, label)}`, 'wide');
const soundBox = () => `<div class="box">${volume('vol', 'set_music', t().music)}${volume('sfx', 'set_sound', t().sound)}</div>`;
const choice = (k, list, label) => `<label><span>${label}</span><select data-c="${k}">${list.map(([v, x]) => `<option value="${v}"${S[k] === v ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`;
const keyHtml = i => { const k = STAGES[S.lang][i]; return k === '^' ? 'Shift' : esc(up([...k].join(' '))); };
const sure = i => { const k = stageKeys(i).filter(c => c !== '^'); return k.length ? k.reduce((s, c) => s + conf(c), 0) / k.length : 0; }; // how well the keys of a lesson are known by now
function journey() { // three lands, a winding path of lessons in each, its overlord at the end
  const lim = openTo(), n = lastStage() + 1;
  return CHAPTERS.map((from, c) => {
    const to = Math.min(CHAPTERS[c + 1] ?? n, n), k = to - from, at = i => [(i + .5) / k * 100, 50 + (i % 2 ? 1 : -1) * 13], line = Array.from({ length: k }, (_, i) => at(i)), end = [100, 50];
    const road = [...line, end].reduce((d, [x, y], i, a) => i ? `${d} C${(a[i - 1][0] + x) / 2} ${a[i - 1][1]} ${(a[i - 1][0] + x) / 2} ${y} ${x} ${y}` : `M0 50 L${x} ${y}`, '');
    return `<section class="land ${from > lim ? 'shut' : ''}" style="--bg:url(${pictureUrl('field' + c)})"><div class="ln0"><h2>${t().chapters[c][0]}</h2><p>${t().chapters[c][1]}</p></div>
    <div class="road"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${road}"/></svg>${line.map(([x, y], q) => { const i = from + q, st = P().stars[i] || 0; return `<button data-i="${i}" class="${st ? 'done' : i === nextUp() ? 'here' : ''}" style="left:${x}%;top:${y}%" ${i > lim ? 'disabled' : ''} aria-pressed="${i === sel}" aria-label="${t().level} ${i + 1}"><b>${keyHtml(i)}</b><span class="st">${starHtml(st)}</span><em title="${t().sure}"><s style="width:${Math.round(sure(i) * 100)}%"></s></em></button>`; }).join('')}</div>
    <img class="lord" src="${pictureUrl('boss' + c)}" alt="${t().bosses[c]}"></section>`; }).join('');
}
/* the home screen */
const siegeOpen = () => S.open || won() >= 4 || P().trial;
function home() {
  const v = t().tileV, wpm = P().trial ? `${Math.round(P().trial / 5)} ${t().wpm}` : v[0], note = siegeOpen() ? (P().best ? `${t().best}: ${P().best}` : v[1]) : t().siegeLock;
  const b = (attr, icon, name, text, off) => `<button class="tile" ${attr} ${off ? 'disabled' : ''}><img src="${pictureUrl(icon)}" alt=""><b>${name}</b><span>${text}</span></button>`;
  const big = (icon, name, text, steps = []) => `<button class="main play ${steps.length ? 'task' : ''}" id="bPlay"><img src="${pictureUrl(icon)}" alt=""><b>${name}</b><span>${text}</span>${steps.length ? `<em>${steps.map(x => `<img src="${pictureUrl(x)}" alt="">`).join('')}</em>` : ''}</button>`, fight = `${t().level} ${sel + 1}: ${keyHtml(sel)}`;
  return `<main class="home">${green() ? big('set_steps', t().howto, v[3]) : dayDone() ? big('set_staff', t().play, fight) : big('set_pace', t().dayTask, ...task())}${strip()}
  <div class="tiles">${b('data-t="0"', 'set_map', t().tabs[0], `${won()} / ${lastStage() + 1}`)}${b('id="bTrial"', 'set_trial', t().trial, wpm)}${b('data-t="1"', 'set_tips', t().tabs[1], `${S.gems} ${many(S.gems, t().gems)}`)}${b('id="bSiege"', 'set_siege', t().siege, note, !siegeOpen())}${b('data-t="2"', 'set_hall', t().tabs[2], v[2])}${green() ? b('id="bFight"', 'set_staff', t().play, fight) : b('id="bHow"', 'set_steps', t().howto, v[3])}</div>
  <div class="tiles small">${b('data-t="3"', 'set_gear', t().tabs[3], '')}${b('data-t="4"', 'set_progress', t().tabs[4], '')}</div></main>`;
}
const green = () => !S.day.n && LANGS.every(l => !S[l].stars.length && !S[l].trial); // the first run is still ahead
function task() { // the words and the pictures of the big button: what the task of the day is made of
  const i = nextUp(), { known } = learned(), all = won() > lastStage(), warm = warmNeeded(known), rep = warm ? `, ${t().dayRep} ${esc(repeats(known).map(up).join(', '))}` : '';
  return [(all ? t().dayAll : `${t().level} ${i + 1}: ${keyHtml(i)}`) + rep, [...(warm ? ['set_hall'] : []), all ? 'set_siege' : 'set_staff', 'boss' + Math.max(0, chapterOf(i))]];
}
function strip() {
  const n = lit(), out = S.day.n - n;
  return `<button class="strip" data-t="5" aria-label="${t().tabs[5]}">${week()}<span><b>${n ? `${n} ${many(n, t().days)}` : t().firstDay}</b><small>${dayDone() ? t().seeYou : out ? `${t().dimmed}: ${out}` : prizeLine()}</small></span><img src="${pictureUrl('set_arrow')}" alt=""></button>`;
}
/* the wardrobe: gifts for the weeks, they stay for ever and only change the look */
function wardrobe() {
  const own = prizesWon(), left = nextPrize()[1]; PRIZES.slice(0, own).forEach(p => want(p.id));
  return `<canvas id="dress"></canvas><div class="wgrid">${PRIZES.map((p, i) => { const on = worn(p.part) === p; return `<button data-wear="${i}" ${i < own ? '' : 'disabled'} aria-pressed="${on}"><em><img src="${pictureUrl(p.id)}" alt=""></em><b>${t().prizes[i]}</b><span>${on ? t().worn : i < own ? t().wearIt : i === own ? fill(t().still, `${left} ${many(left, t().days)}`) : `${t().weekNo} ${i + 1}`}</span>${i < own ? '' : `<img class="lk" src="${pictureUrl('set_lock')}" alt="">`}</button>`; }).join('')}</div>`;
}
function dressUp() { // the mage in the wardrobe breathes and tries everything on at once
  const el = $('#dress'), w = el?.clientWidth, h = el?.clientHeight; if (!w || !ready(IMG.rig_mage)) return;
  const k = devicePixelRatio * Z, c = el.getContext('2d'); if (el.width !== Math.round(w * k)) { el.width = Math.round(w * k); el.height = Math.round(h * k); }
  c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); const x = w * .31, y = h - 10, H = h * .84;
  c.fillStyle = '#0007'; c.beginPath(); c.ellipse(x, y - 3, H * .24, H * .035, 0, 0, 7); c.fill();
  const pose = POSES.mage({ q: now / 1000 || 0 }), o = solve('mage', pose).staff, s = H / restH('mage'), l = o.jy * o.sy * .93; drawRig('mage', pose, x, y, H, false, c);
  const sx = x + (o.x + Math.sin(o.rot) * l) * s, sy = y + (o.y - Math.cos(o.rot) * l) * s, g = c.createRadialGradient(sx, sy, 0, sx, sy, H * .2), col = worn('staff')?.glow || '#ffd48a';
  g.addColorStop(0, col + '88'); g.addColorStop(1, col + '00'); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
}
const langs = () => `<div class="langs">${choice('lang', LANGS.map(l => [l, COURSES[l]]), t().course)}${choice('ui', Object.entries(UI_NAMES), t().iface)}</div>`;
// what one more level gives
const POWER = { frost: L => 2.5 + L, wind: L => 22 + 8 * L, storm: L => 2 + L, ward: L => L, heal: L => 1 + L, meteor: L => 2 + L }, UNIT = { frost: ' s', wind: '%' };
function grimoire() {
  const last = S.book.filter(hasSpell).at(-1), full = S.book.filter(hasSpell).length > 2;
  return `<div class="ph"><p>${t().bookNote}</p></div><div class="grim">${Object.keys(SPELLS).map(id => {
    const s = SPELLS[id], has = hasSpell(id), L = spellLv(id), on = S.book.includes(id);
    return `<div class="sc ${has ? '' : 'dim'}" style="--c:${s.col}"><img src="${pictureUrl('icon' + s.icon)}" alt=""><div><b>${t().spells[id][0]}</b><p>${t().spells[id][1]}</p><small>${t().mana} ${s.cost}${has ? `, ${t().lvl} ${L}` : ''}, ${t().word}: <b class="tn">${esc(SPELL_WORDS[S.lang][id])}</b></small></div>
      <div class="sb">${has ? `<button data-take="${id}" aria-pressed="${on}">${on ? t().inBook : t().take + (full ? ` ${t().inst} ${t().spells[last][0]}` : '')}</button>${L < 3 ? `<button data-up="${id}" ${S.gems < UPGRADE[L] ? 'disabled' : ''}>${t().up}: ${UPGRADE[L]} <small>${POWER[id](L)}<img class="to" src="${pictureUrl('set_arrow')}" alt="">${POWER[id](L + 1)}${UNIT[id] || ''}</small></button>` : `<small>${t().max}</small>`}` : `<small>${t().after} ${s.after}</small>`}</div></div>`; }).join('')}</div>`;
}
const hallPage = () => `<div class="ph"><p>${t().hallNote}</p></div><div class="cards">${t().hallKinds.map(([a, b], i) => `<button data-hall="${i}"><b>${a}</b>${b}${i === 0 ? `<em>${esc(up(weakest(learned().known, 3).join('  ')))}</em>` : ''}</button>`).join('')}</div>`;
function difficulty() {
  const d = S.diff;
  const parts = [ // one tab each, so that nothing has to be scrolled
    () => `<div class="cards pre">${t().presets.map(([a, b], i) => `<button data-preset="${i}" aria-pressed="${S.preset === i}"><b>${a}</b><span>${b}</span></button>`).join('')}</div>
    <div class="box duo">${row('set_speed', t().dSpeed, slider('d.speed', Math.round(d.speed * 100), 50, 150, t().dSpeed))}${row('set_crowd', t().dDensity, slider('d.density', Math.round(d.density * 100), 60, 140, t().dDensity))}
    ${row('heart', t().dHearts, seg('d.hearts', HEARTS.map(x => x > 20 ? `<img class="inf" src="${pictureUrl('set_inf')}" title="${t().noLose}" alt="${t().noLose}">` : x), HEARTS.indexOf(d.hearts)))}${row('set_pace', t().dAdapt, toggle('d.adapt', d.adapt))}${row('set_miss', t().dMiss, seg('d.miss', t().dMissV, d.miss), 'full')}</div>`,
    () => `<div class="box duo">${row('set_tips', t().tips2, toggle('tips', S.tips))}${row('set_hands', t().hands, toggle('hands', S.hands))}${row('set_map', t().openAll, toggle('open', S.open), 'full')}
    ${row('set_hints', t().hints, seg('hints', t().hintsV, S.hints), 'full')}${row('set_kb', t().kb, seg('kb', t().kbV, S.kb), 'full')}${S.lang === 'uk' ? row('set_letter', t().ap, seg('ap', t().apV, S.ap), 'full') : ''}</div>`,
    () => `<h2>${t().sets[3]}</h2>${soundBox()}<h2>${t().sets[4]}</h2><div class="box">${langs()}</div>`];
  return `<div class="tabs">${['set_trial', 'set_hints', 'set_sound'].map((icon, i) => `<button data-p="${i}" aria-pressed="${i === part}"><img src="${pictureUrl(icon)}" alt=""><span>${t().sets[i]}</span></button>`).join('')}</div>${parts[part]()}`;
}
function progress() {
  const d = P().days, keys = Object.keys(d).sort(), rate = x => x && x.ms > 5000 ? speed(x.ok / (x.ms / 60000)) : 0, both = LANGS.reduce((s, l) => s + (S[l].days[dayKey()]?.ms || 0), 0) / 60000;
  const nowR = rate(d[dayKey()]), firstR = rate(d[keys[0]]), last = keys.slice(-14).filter(k => rate(d[k])), top = Math.max(speed(60), ...last.map(k => rate(d[k])));
  const slow = Object.entries(P().pairs).filter(([p]) => /^[\p{L}']+$/u.test(p)).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return `<div class="fig left">${figs([[`${Math.floor(both)} ${t().min}`, t().today], [lit(), t().streak], [nowR || t().noData, `${t().speedNow}, ${t().cpm}`], [firstR || t().noData, t().speedFirst]])}</div><div class="goal"><s style="width:${clamp(both * 10, 0, 100)}%"></s></div><p class="hint">${t().goal}</p>
  ${last.length > 1 ? `<div class="bars">${last.map(k => `<div><b>${rate(d[k])}</b><i style="height:${Math.round(rate(d[k]) / top * 90)}px"></i><span>${k.slice(8)}.${k.slice(5, 7)}</span></div>`).join('')}</div>` : ''}
  <div class="two"><div><h2>${t().keys}</h2><div class="kb">${ROWS.map(([off, codes]) => [off, !ISO.includes(S.lang) ? codes : codes.includes('Backslash') ? codes.filter(c => c !== 'Backslash') : codes.includes('Quote') ? [...codes, 'Backslash'] : codes]).slice(digitsUsed() ? 0 : 1).map(([off, codes]) => `<div style="padding-left:${off / 15 * 100}%">${codes.map(c => `<span style="--c:${FCOL[FINGER[c]]};--o:${(conf(charAt[c]) * .85).toFixed(2)}"><b>${esc(up(charAt[c]))}</b></span>`).join('')}</div>`).join('')}</div><p class="hint">${t().keysNote}</p></div>
  <div><h2>${t().slowPairs}</h2>${slow.length ? `<div class="prs">${slow.map(([p, ms]) => `<span><b>${esc(p)}</b>${ms} ms</span>`).join('')}</div>` : `<p class="hint">${t().noData}</p>`}</div></div>
  <div class="meth"><h2>${t().how}</h2>${t().method.map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join('')}</div>`;
}
const touch = () => matchMedia('(hover:none) and (pointer:coarse)').matches; // a phone without a keyboard gets the menu with a warning
let part = 0; // the open tab of the settings
let turned = false; // another page starts from its top
const titles = () => { document.documentElement.lang = S.ui; document.title = t().title; };
function menu() {
  if (sel === null || sel < 0 || sel > openTo()) sel = nextUp();
  const m = $('#menu'), top = m.querySelector?.('main')?.scrollTop || 0; m.hidden = false; titles();
  const at = tab; m.className = at < 0 ? 'at-home' : at === 0 ? 'at-map' : 'at-page';
  const warn = touch() ? `<p class="warn">${t().touch}</p>` : '';
  m.innerHTML = at < 0 ? `<header><h1>${t().title}</h1><p class="slogan">${t().slogan}</p></header>${warn}${home()}`
    : `<nav><button class="alt back" data-t="-1" aria-label="${t().back}"><img src="${pictureUrl('set_arrow')}" alt=""></button><h1>${t().tabs[at]}</h1>${at === 1 ? `<b class="gem">${S.gems}</b>` : ''}<button class="main" id="bPlay">${dayDone() || sel !== nextUp() ? t().play : t().dayTask}: ${keyHtml(sel)}</button></nav>${warn}<main class="${at ? 'sheet' : 'map'}${at === 3 ? ' sets' : at === 5 ? ' ward' : ''}">${[journey, grimoire, hallPage, difficulty, progress, wardrobe][at]()}</main>`;
  const page = m.querySelector?.('main'); if (page) page.scrollTop = turned ? 0 : top; turned = false; focusHint();
}
// the next lesson is the task of the day wherever it is started from
const begin = () => tab < 0 && green() ? start(HOWTO) : tab < 0 && !dayDone() ? start(nextUp(), true) : start(sel, sel === nextUp() && !dayDone());
// inside a frame of a site the keyboard is silent until the first click
// whoever clicks the drawn keys and has not touched the real ones is told once that the game wants their own keyboard
let drawn = 0, typed = false, ownAsk = false;
const focusHint = () => { const e = $('#click'), cold = document.hasFocus?.() === false && (!G || G.paused || !!G.rise); e.textContent = cold ? t().clickMe : t().ownKeys; e.hidden = !cold && !(ownAsk && typing()); };
function drawnKey() {
  if (typed || ++drawn !== 3) return; ownAsk = true; focusHint(); STAT.send('own_keys_hint');
  setTimeout(() => { ownAsk = false; focusHint(); }, 8000);
}
$('#menu').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, v = +d.v; let back = null;
  if (b.id === 'bPlay') return begin();
  if (b.id === 'bFight') return start(sel, !dayDone());
  if (b.id === 'bSiege') return start(-1);
  if (b.id === 'bTrial') return start(-3);
  if (b.id === 'bHow') return start(HOWTO);
  if (d.hall) return hall(+d.hall);
  if (d.t) { back = +d.t < 0 ? `[data-t="${tab}"]` : '.back'; tab = +d.t; turned = true; snd('book'); }
  if (d.p) { part = +d.p; turned = true; back = `[data-p="${d.p}"]`; snd('spark'); }
  if (d.i) { if (+d.i === sel && (e.detail === 0 || e.detail > 1)) return begin(); sel = +d.i; back = `[data-i="${sel}"]`; }
  if (d.wear) { const { part: p, id } = PRIZES[d.wear]; S.wear[p] = S.wear[p] === id ? '' : id; if (S.wear[p]) STAT.send('wear', { item: id, from: 'wardrobe' }); back = `[data-wear="${d.wear}"]`; snd('spark'); }
  if (d.preset) { S.preset = +d.preset; if (PRESETS[S.preset]) S.diff = { ...PRESETS[S.preset] }; back = `[data-preset="${d.preset}"]`; }
  if (d.take) { const on = S.book.filter(hasSpell).includes(d.take); S.book = S.book.filter(x => x !== d.take); if (!on) S.book = [d.take, ...S.book.filter(hasSpell)].slice(0, 3); back = `[data-take="${d.take}"]`; }
  if (d.up) { const L = spellLv(d.up); if (S.gems >= UPGRADE[L]) { S.gems -= UPGRADE[L]; S.spells[d.up] = L + 1; snd('heal'); } back = `[data-take="${d.up}"]`; }
  if (d.s) {
    back = `[data-s="${d.s}"][data-v="${v}"]`;
    if (d.s.startsWith('d.')) { S.diff[d.s.slice(2)] = d.s === 'd.hearts' ? HEARTS[v] : v; S.preset = 3; }
    else { S[d.s] = v; if (d.s === 'open') sel = null; }
  }
  if (d.mute) { mute(d.mute); back = `[data-mute="${d.mute}"]`; }
  setLayout(); save(); menu(); if (back && (e.detail === 0 || tabbed)) ($(back) || $(`[data-s="${d.s}"]`))?.focus({ preventScroll: true });
});
/* sliders: the menu and the pause share them */
const loud = { vol: 55, sfx: 80 }; // where the mute button returns to
const mute = k => { if (S[k]) { loud[k] = S[k]; S[k] = 0; } else S[k] = loud[k]; volAt = performance.now(); wakeSound(); if (k === 'sfx') snd('spark'); };
function slide(e) {
  const r = e.target, k = r.dataset?.r; if (!k) return; const v = +r.value;
  r.style.setProperty('--p', `${(v - r.min) / (r.max - r.min) * 100}%`); r.nextElementSibling.textContent = `${v}%`;
  if (k.startsWith('d.')) { S.diff[k.slice(2)] = v / 100; S.preset = 3; if (e.type === 'change') { save(); menu(); if (tabbed) $(`[data-r="${k}"]`).focus({ preventScroll: true }); } return; }
  S[k] = v; if (v) loud[k] = v; volAt = performance.now(); r.closest('.row').querySelector('.mute').setAttribute('aria-pressed', !v);
  if (e.type === 'change') { save(); if (k === 'sfx') snd('fire'); }
}
for (const id of ['#menu', '#card']) for (const ev of ['input', 'change']) $(id).addEventListener(ev, slide);
$('#menu').addEventListener('change', e => { // the course and the language of the interface
  const k = e.target.dataset.c; if (!k) return; S[k] = e.target.value; STAT.send(k === 'lang' ? 'course_pick' : 'ui_pick', { from: 'menu' }); if (k === 'lang') sel = null;
  setLayout(); save(); menu(); if (tabbed) $(`[data-c="${k}"]`)?.focus({ preventScroll: true });
});
$('#coach').addEventListener('click', e => { if (e.target.closest('#bLang')) pause(true); else if (e.target.closest('#bSkip')) { if (G.book) closeBook(); endSteps(); } });
$('#card').addEventListener('change', e => { // the first run may turn out to be in a wrong course
  const k = e.target.dataset?.c; if (!k) return; S[k] = e.target.value; STAT.send(k === 'lang' ? 'course_pick' : 'ui_pick', { from: 'first_run' }); setLayout(); save(); titles(); if (k === 'lang') start(HOWTO); pause(true); if (tabbed) $(`#card [data-c="${k}"]`)?.focus({ preventScroll: true });
});
$('#card').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.mute) { mute(b.dataset.mute); save(); pause(true); } else if (b.dataset.swap) { S.book[S.book.indexOf(b.dataset.swap)] = b.dataset.in; save(); drawEnd(); } else if (b.dataset.p) takePerk(+b.dataset.p); else if (b.id === 'cGo') cardGo(); else if (b.id === 'cMore') start(G.next); else if (b.id === 'cMenu') toMenu(); else if (b.id === 'cWeak') hall(0); });
$('#bPause').addEventListener('click', e => { e.currentTarget.blur(); pause(!G.paused); });

/* ---------- input ---------- */
const typing = () => G && !G.paused && ['wave', 'drill', 'hall'].includes(G.mode);
cv.addEventListener('pointerdown', e => { // tapping a drawn key works too
  if (!typing()) return;
  for (const c in keyRect) { const [x, y, w, h] = keyRect[c]; if (e.clientX >= x && e.clientX < x + w && e.clientY >= y && e.clientY < y + h) { if (!c.startsWith('Shift')) { drawnKey(); G.shiftSide = ''; press({ code: c, key: '', shiftKey: isCap(wanted()) }); } return; } }
});
// Enter is the main button of the screen even when a mouse click has left the focus elsewhere; it presses the focused button only for those who walk with Tab
// arrows walk over the buttons of a screen, like in any game
function moveFocus(way) {
  const all = [...(G ? $('#card') : $('#menu')).querySelectorAll('button:not(:disabled),input,select')].map(el => { const b = el.getBoundingClientRect(); return { el, x: b.x + b.width / 2, y: b.y + b.height / 2 }; }), from = all.find(o => o.el === document.activeElement);
  if (!from) { tabbed = true; return ($('#menu [aria-pressed=true][data-i]') && !G ? $('#menu [aria-pressed=true][data-i]') : all.find(o => o.el.classList.contains('main'))?.el || all[0]?.el)?.focus(); }
  const [dx, dy] = { Left: [-1, 0], Right: [1, 0], Up: [0, -1], Down: [0, 1] }[way]; let best = null, min = 1e9;
  for (const o of all) { const a = (o.x - from.x) * dx + (o.y - from.y) * dy, b = Math.abs((o.x - from.x) * dy) + Math.abs((o.y - from.y) * dx), cost = a + b * 2.2; if (o !== from && a > 6 && cost < min) { min = cost; best = o; } }
  tabbed = true; best?.el.focus();
}
let tabbed = false; const onButton = e => tabbed && e.target.closest?.('button');
addEventListener('pointerdown', () => { tabbed = false; }, true);
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; if (busy) return e.preventDefault();
  if (e.key === 'Tab') tabbed = !typing();
  const twice = e.key === 'Enter' && e.timeStamp - enterAt < 700; if (e.key === 'Enter') enterAt = e.timeStamp;
  if (e.target.closest?.('input,select') && e.key !== 'Escape' && (e.key.startsWith('Arrow') || (tabbed && !(e.key === 'Enter' && e.target.type === 'range')))) return; // a slider or a list takes its own keys
  if ((!G || G.paused || G.mode === 'end') && e.key.startsWith('Arrow')) { e.preventDefault(); return moveFocus(e.key.slice(5)); }
  if (!G) {
    if ((e.key === 'Escape' || e.key === 'Backspace') && tab >= 0) { e.preventDefault(); tab = -1; turned = true; return menu(); }
    if (e.key === 'Enter' && !onButton(e)) { e.preventDefault(); if (!e.repeat) begin(); } return;
  }
  if (e.key === 'Backspace' && G.mode === 'end' && !G.paused) { e.preventDefault(); if (!e.repeat && now - G.cardAt > 700) toMenu(); return; }
  if (e.key === 'Escape') { e.preventDefault(); if (e.repeat || (G.paused && Date.now() - shrunkAt < 500)) return; // this very Esc has just closed the full screen
    return G.mode === 'end' ? toMenu() : G.book && !G.paused ? closeBook() : pause(!G.paused); }
  if (G.paused || G.mode === 'end') { if (e.key === 'Enter' && !onButton(e)) { e.preventDefault(); if (!e.repeat && (G.paused || now - G.cardAt > 400)) cardGo(); } return; }
  if (G.tutor && e.key === 'Enter') { e.preventDefault(); if (!e.repeat) { if (G.book) closeBook(); endSteps(); } return; }
  if (G.mode === 'perk') { const i = { KeyF: 0, Space: 1, KeyJ: 2 }[e.code]; if (i !== undefined) { e.preventDefault(); if (!e.repeat && now - G.cardAt > 700) takePerk(i); } return; }
  if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat && !twice && !G.book) pause(true); return; }
  if (e.key === 'Tab' || e.key === 'Backspace') { e.preventDefault(); if (G.book) closeBook(); else if (G.lock) { G.lock = null; gather(); } return; }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { G.shiftSide = e.code; G.press[e.code] = now; return; }
  if (e.key.length !== 1 && e.key !== 'Dead' && !charAt[e.code]) return;
  e.preventDefault(); if (!typed) { typed = true; ownAsk = false; focusHint(); } if (!e.repeat) press(e);
});
addEventListener('blur', () => { if (G && !G.paused) pause(true); focusHint(); });
addEventListener('focus', focusHint);
addEventListener('pointerdown', () => setTimeout(focusHint, 60));
addEventListener('pagehide', save); // a closed tab keeps what has been typed
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G && !G.paused) pause(true); save(); } else if (!G) menu(); }); // the page may have been left open till the next day
// a game page inside a site: the wheel, the arrows and Space must not scroll the site, the right button must not open a menu
addEventListener('wheel', e => { const box = e.target.closest?.('main,#card'); if (!box || box.scrollHeight <= box.clientHeight + 1) e.preventDefault(); }, { passive: false });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if ([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key) && !e.target.closest?.('button,input,select')) e.preventDefault(); });
// leaving the full screen (Esc there never reaches the game) makes the window smaller: the battle must not run on
let area = innerWidth * innerHeight, shrunkAt = 0, enterAt = -9e9;
addEventListener('resize', () => {
  const a = innerWidth * innerHeight, less = a < area * .95; area = a; resize(); if (G?.tutor) drawCoach();
  if (less) { shrunkAt = Date.now(); if (G && !G.paused) pause(true); }
});

/* ---------- simulation ---------- */
function step(dt) {
  now += dt * 1000;
  if (!G) return;
  if (noteT && now > noteT) { $('#note').hidden = true; noteT = 0; }
  const run = G; for (const e of run.events.filter(e => now >= e.at)) { run.events.splice(run.events.indexOf(e), 1); e.f(); if (G !== run) return; }
  if (G.mode !== 'wave') return;
  if (now > (G.tipT || 0)) { G.tipT = now + 250; drawTip(); }
  const slow = G.book ? .12 : 1, d = dt * slow; // time almost stands still while the book is open
  G.spawnT -= d;
  const calm = G.wave === 1 && !G.kills; // the fight begins with the first kill: until then monsters come closer and wait, so there is time to read
  const q = fast(), keep = 1 + Math.round(q * 1.4 + (G.heat - 1) * .7); // quick typists always have somebody to choose from
  if (G.queue.length && G.foes.length < (calm ? 3 : 6 + Math.round(q * 2))) { if (G.foes.length < keep && (!(now < G.rest) || !G.foes.length)) G.spawnT = Math.min(G.spawnT, .35); if (G.spawnT <= 0) spawn(); }
  const k = Math.pow(.88, G.perks.fuse || 0);
  for (const f of [...G.foes]) {
    if (G.book && f.frozen > now) f.frozen += dt * 1000 * (1 - slow);
    if (now < f.frozen) continue;
    f.p += f.v * d * k * (now < f.slow ? .6 : 1);
    if (f.type === 'boss' && G.finale && (f.callT -= d) <= 0 && G.foes.length < 3) { f.callT = clamp(msNow() * 14 / 1000, 5, 16); const c = letters(G.known).filter(c => !G.foes.some(o => low(o.txt[o.i]) === c)); if (c.length) { spawn({ type: 'dot', txt: weighted(c, need) }); G.total++; } }
    if (G.tutor) f.p = Math.min(f.p, .84); else if (calm) f.p = Math.min(f.p, .36);
    if (f.p >= 1) breach(f);
    if (G.mode !== 'wave') return;
  }
  if (G.tutor) { if (['spark', 'word'].includes(lessonNow()) && !G.foes.length && !G.events.length) nextStep(); return; }
  if (!G.queue.length && !G.foes.length && !G.events.length) { if (G.book) closeBook(); if (G.rise) onward(); else if (!G.endless && G.wave >= lastWave()) finish(true); else if (!G.endless && G.i === 0) nextWave(); else perkCard(); }
}
let last = 0;
// #load is on the page from its first moment (index.html). It goes when the pictures of the first screen are here, and comes back if a battle is started before its own pictures came
let busy = false, booted = false, waitFrom = null;
function waiting(ts) {
  if (G ? G.shown : booted) return false;
  const box = $('#load'), need = G ? ['field' + G.chapter, ...FIRST, ...['staff', 'cape'].map(p => worn(p)?.id).filter(Boolean)].map(k => { want(k); return IMG[k]; }) : [IMG.title, ...$('#menu').querySelectorAll('img')], n = need.filter(ready).length;
  waitFrom = waitFrom ?? ts; const done = n === need.length || ts - waitFrom > (G ? 15000 : 8000);
  if (done) { STAT.opened(); booted = true; waitFrom = null; if (G) G.shown = true; if (!box.hidden) { box.classList.add('off'); setTimeout(() => { if (box.classList.contains('off')) box.hidden = true; }, 380); } return false; }
  box.hidden = false; box.classList.remove('off'); box.querySelector('b').textContent = document.title; box.querySelector('small').textContent = t().load; box.querySelector('s').style.width = 6 + n / need.length * 94 + '%'; return true;
}
// On a slow device the picture gets less sharp: first one pixel per point, then three quarters. If that does not help, it goes back
const SLOW = 38, SAMPLE = 120; // ms per frame (a browser that saves power holds 33 and is left alone); frames in one measurement
let pace = [], paceSkip = 60, paceWas = null, paceDone = false;
function watchPace(ms) {
  if (paceDone || !G || G.paused || busy || ms > 250) return; if (paceSkip > 0) { paceSkip--; return; }
  if (pace.push(ms) < SAMPLE) return; const all = pace.sort((a, b) => a - b), mid = all[SAMPLE / 2], slow = all.filter(x => x > 50).length / SAMPLE * 100; pace = []; paceSkip = 20;
  const settle = how => { paceDone = true; STAT.send('perf', { fps: 1000 / mid, slow, how, gl: glInfo().gl }); };
  if (paceWas && mid > paceWas.mid * .85) { sharp = paceWas.sharp; resize(); return settle('no_help'); }
  if (mid < SLOW || DPR <= .75) return settle(paceWas ? 'helped' : 'as_is');
  paceWas = { mid, sharp }; sharp = DPR > 1 ? 1 : .75; resize();
}
let broken = 0;
function mend(e) { // one bad frame must not stop the game: tell about it, clean the canvas and go on
  if (broken++ < 3) console.error(e); STAT.fail(e); cv.width = cv.width; layer.width = layer.width; cx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
function frame(ts) {
  requestAnimationFrame(frame); // first of all: an error below must not break the chain
  const ms = ts - last, dt = Math.min(.05, ms / 1000 || 0); last = ts;
  try { busy = waiting(ts); if (!busy && (!G || !G.paused)) step(dt); } catch (e) { mend(e); }
  try { draw(G?.paused ? 0 : dt); if (!G && tab === 5) dressUp(); } catch (e) { mend(e); }
  try { music(); } catch (e) { mend(e); }
  watchPace(ms);
}
resize(); if (newcomer() && !touch()) { titles(); start(HOWTO); } else menu(); requestAnimationFrame(frame); // a new player lands in the fight, not in a menu
window.klyaksopad = { get G() { return G; }, get S() { return S; }, step, draw, wanted, advice, start, hall, cast, finish, page: i => { tab = i; menu(); }, codeOf: () => codeOf }; // for checks from the console and tests
