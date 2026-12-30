'use strict';
// Everything that is drawn on the canvas: scene, monsters, spells, keyboard, hands. Reads the run state G from game.js.
const cv = $('#cv'), cx = cv.getContext('2d');
const calmMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
const FCOL = ['#ff7466', '#52adff', '#55d48f', '#c892ff', '#c892ff', '#55d48f', '#52adff', '#ff7466', '#ffb454'];
const ELEMENT = { spark: '#ffd27a', bolt: '#fff08a', fire: '#ff7a3c', ice: '#8fe6ff', meteor: '#ff7a3c', arcane: '#e9c8ff' };
const TAU = Math.PI * 2;
let G = null, now = 0;

/* ---------- geometry ---------- */
let W, H, DPR, u, kx, ky, wallY, horY, slim = false, laid = ''; // slim = a small keyboard without hands: the field is taller
const top0 = () => digitsUsed() ? 0 : 1; // the row of digits is shown only where letters live in it: ґ, ё, ß, é
const wantSlim = () => !!G && !G.tutor && !G.hall && G.mode !== 'drill' && (S.kb === 2 || (S.kb === 0 && S.hints !== 1 && (G.trial || (G.endless && msPerChar(G.known) < 420))));
const keyRect = {}, bgCache = []; let desk = null;
const layer = document.createElement('canvas'), hx = layer.getContext('2d'); // hands are painted here first, then laid over at once
let Z = 1, sharp = 2; // sharp: the limit of pixels per point, game.js lowers it on a slow device
function resize() {
  const w = innerWidth, h = innerHeight, tiny = w < 200 || h < 120; if (tiny && W) return; // a frame that is hidden has no size: keep the old one, an empty canvas cannot be drawn
  const was = W; W = tiny ? 800 : w; H = tiny ? 450 : h; DPR = Math.min(sharp, devicePixelRatio || 1);
  if (G && was) G.foes.forEach(f => { f.x *= W / was; f.lx = f.ly = undefined; });
  cv.width = W * DPR; cv.height = H * DPR; cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  Z = clamp(Math.min(W / 1440, H / 860), 1, 2.4); // on a big screen everything over the field grows with it
  slim = wantSlim(); laid = S.lang + slim; u = Math.min((W - 20) / 15, H * .076, 60 * Z) * (slim ? .56 : 1);
  kx = (W - u * 15) / 2; ky = H - u * 4.95 - 8; wallY = ky + top0() * u - 16; horY = wallY * (H < 620 ? .4 : .35);
  layer.width = W * DPR; layer.height = (H - ky + u) * DPR;
  for (const k in keyRect) delete keyRect[k];
  ROWS.forEach(([off, codes], r) => r < top0() || codes.forEach((c, i) => { keyRect[c] = [kx + (off + i) * u, ky + r * u, c === 'Backslash' ? u * 1.5 : u, u]; }));
  if (ISO.includes(S.lang)) keyRect.Backslash = [kx + 12.75 * u, ky + 2 * u, u, u];
  keyRect.ShiftLeft = [kx, ky + 3 * u, 2.25 * u, u];
  keyRect.ShiftRight = [kx + 12.25 * u, ky + 3 * u, 2.75 * u, u];
  keyRect.Space = [kx + 4 * u, ky + 4 * u, 6 * u, u * .84];
  bgCache.length = 0; desk = null; for (const o of [caps, plates]) for (const k in o) delete o[k]; tips.length = 0;
  const css = document.documentElement.style; css.setProperty('--field', wallY + 'px'); css.setProperty('--z', Z.toFixed(3)); css.setProperty('--fz', wallY / Z + 'px');
}
const keyMid = c => { const r = keyRect[c]; return [r[0] + r[2] / 2, r[1] + r[3] / 2]; };
const fy = f => horY + 6 + (wallY - horY - 20) * f.p ** 1.25;
const fs = f => .58 + .46 * f.p;
const fxp = f => W / 2 + (f.x - W / 2) * (.5 + .5 * f.p);
const mageH = () => clamp(wallY * .42, 96, 290 * Z);
// the mage: the staff goes up with every spell, the free hand answers every letter
function magePose() {
  const c = G ? (now - (G.castAt ?? -9e9)) / 420 : 9, l = runes.at(-1), k = l ? (now - l.born) / 260 : 9;
  return POSES.mage({ q: calmMotion ? 0 : now / 1000, cast: c < 1 ? frames(c, [[0, 0], [.18, 1], [.6, 1], [1, 0]]) : 0, type: k < 1 ? frames(k, [[0, 0], [.25, 1], [1, 0]]) : 0 });
}
function staffTip() { // the crystal on the staff, where runes gather
  const o = solve('mage', magePose()).staff, k = mageH() * .95 / restH('mage'), l = o.jy * o.sy * .93; return [W / 2 + (o.x + Math.sin(o.rot) * l) * k, wallY + 16 + (o.y - Math.cos(o.rot) * l) * k];
}

/* ---------- glow and particles ---------- */
const glows = {};
function glow(x, y, r, col, a = 1) {
  let s = glows[col];
  if (!s) {
    s = glows[col] = document.createElement('canvas'); s.width = s.height = 64; const c = s.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, col); g.addColorStop(.25, col + 'aa'); g.addColorStop(1, col + '00'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  }
  const o = cx.globalCompositeOperation; cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = clamp(a, 0, 1); cx.drawImage(s, x - r, y - r, r * 2, r * 2); cx.globalAlpha = 1; cx.globalCompositeOperation = o;
}
let decals = [], pops = [], orbs = [], dark = 0, snow = 0, pics = [], bits = [], rings = [], bolts = [], shots = [], runes = [], ghosts = [], flash = null, gust = 0, shake = 0, floats = [];
function clearFx() { decals = []; pops = []; orbs = []; dark = 0; snow = 0; pics = []; floats = []; bits = []; rings = []; bolts = []; shots = []; runes = []; ghosts = []; flash = null; gust = 0; shake = 0; }
function burst(x, y, col, n, v = 180, g = 160, r = 4) {
  if (calmMotion) n = Math.ceil(n / 4);
  for (let i = 0; i < n && bits.length < 420; i++) { const a = rnd(TAU), s = rnd(.2, 1) * v; bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * .25, g, r: rnd(.4, 1) * r, l: 1, d: rnd(1.1, 2.4), col }); }
}
const ring = (x, y, r, col, d = 2.4) => rings.push({ x, y, r0: r * .2, r, l: 1, d, col });
function lightning(x0, y0, x1, y1, col = ELEMENT.bolt, ms = 210) { bolts.push({ x0, y0, x1, y1, col, until: now + ms, ms }); }
const floatText = (txt, x, y, col) => floats.push({ txt, x, y, col, l: 1 });
const picFx = (img, x, y, r, d = 2.6, o) => pics.push({ img, x, y, r, d, l: 1, a: rnd(TAU), ...o }); // a picture that swells and fades. foot: it grows out of the ground, the number is where its ground is; f: it follows a monster; spin: turns it makes
const decal = (img, x, y, r, d, flat) => { if (decals.length < 14) decals.push({ img, x, y, r, d, flat, l: 1 }); }; // a mark on the ground, under the monsters
const quake = v => { if (!calmMotion) shake = Math.max(shake, v); };

/* ---------- typing effects ---------- */
function runeUp(ch, code, slot, len) { // the typed letter leaves its key and joins the circle at the staff
  const [x, y] = keyMid(code); runes.push({ ch: ch === ' ' ? '·' : ch, x, y, slot, len: Math.max(3, len), born: now, col: FCOL[FINGER[code]] });
  burst(x, y - u * .3, FCOL[FINGER[code]], 6, 110, 260, 3);
}
function runeCrumble(code) { // a wrong key: grey dust, nothing flies
  if (!keyRect[code]) return; const [x, y] = keyMid(code); burst(x, y, '#9aa3a0', 12, 90, 500, 3.5);
}
let tick = .016; const glide = k => 1 - Math.exp(-tick * k); // the same motion at any refresh rate
const gather = () => { const n = now; runes.forEach(r => { r.go = r.go ?? Math.max(n, r.born + 170); // even a single letter is seen flying
    }); };
let turn = 0; // spells of one kind take turns with their looks
const bossKind = f => ['fire', 'bolt', 'ice'][(f.txt.slice(0, f.i).trimEnd().split(' ').length - 1) % 3]; // every word of a phrase is another spell
function castShot(kind, foe, { size = 1, wait = 0 } = {}) { // returns how long the spell flies, in ms
  G.castAt = now; const [x, y] = staffTip(), dur = { spark: 150, bolt: 60, fire: 260, ice: 200, meteor: 620 }[kind], last = foe.txt[Math.max(0, foe.i - 1)];
  gather(); glowPulse = 1; turn++; const big = kind === 'fire' && (foe.txt.length > 6 && foe.type !== 'boss' || flowTier() > 1 && turn % 3 === 0);
  foe.look = { big, turn, col: FCOL[fingerOf(last)] || ELEMENT.spark };
  shots.push({ kind, pic: kind === 'spark' ? 'fx_star' : big ? 'fx_phoenix' : 'fx_' + kind, col: kind === 'spark' ? foe.look.col : ELEMENT[kind], size: size * (1 + .08 * flowTier()), x0: x, y0: y, foe, born: now + 70 + wait, dur, side: Math.random() < .5 ? -1 : 1 });
  return dur + 70 + wait;
}
let glowPulse = 0;
function manaOrbs(f, wait) { // what a beaten monster gives flies into the bar of mana
  const bar = $('#mana'), r = !bar.hidden && bar.getBoundingClientRect(); if (!r || !r.width || calmMotion) return;
  for (let i = 0; i < 3; i++) orbs.push({ x: fxp(f), y: fy(f) - foeH(f) * .5, tx: r.left + r.width * clamp(G.mana / 100, .05, 1), ty: r.top + r.height * .75, side: rnd(-90, 90), born: now + wait + i * 70 });
}
function impact(kind, f, k = 1) {
  const x = fxp(f), y = fy(f) - foeH(f) * .45, y0 = fy(f), s = fs(f) * .9 * clamp(Z, 1, 1.6) * k, look = f.look || { turn: 0, col: ELEMENT.spark }, odd = look.turn % 2;
  if (kind === 'spark') { burst(x, y, look.col, 12, 190); picFx('fx_spark', x, y, (66 + 8 * flowTier()) * s, 3); if (odd) ring(x, y, 54 * s, look.col, 3.6); }
  if (kind === 'bolt') {
    burst(x, y, ELEMENT.bolt, 16, 240, 60, 3.5); picFx('fx_shock', x, y, 100 * s, 3.6); ring(x, y0, 74 * s, '#a9c4ff', 3.4);
    for (const q of odd ? [-1, 1] : [-1, .2, 1]) lightning(x, y, x + q * rnd(40, 80) * s, y0 + rnd(-4, 10) * s, '#a9c4ff', 180); if (odd) lightning(x + rnd(-60, 60), -10, x, y, ELEMENT.bolt, 180);
  }
  if (kind === 'fire') {
    burst(x, y, ELEMENT.fire, 26, 260, 120, 6); burst(x, y, '#ffd27a', 12, 150, -60, 4); quake(look.big ? .2 : .12); decal('fx_crack', x, y0, (look.big ? 120 : 84) * s, .9);
    if (look.big || odd) picFx('fx_pillar', x, y0 + 6, (look.big ? 150 : 108) * s, 1.9, { foot: .9 }); if (look.big || !odd) picFx('fx_boom', x, y, (look.big ? 150 : 120) * s);
  }
  if (kind === 'ice') { burst(x, y, ELEMENT.ice, 24, 210, 240, 5); picFx('fx_crystal', x, y0 + 4, 104 * s, 1.5, { foot: .75 }); if (odd) picFx('fx_frost', x, y, 118 * s, 2.2); else picFx('fx_flake', x, y, 104 * s, 1.9, { spin: 1.4 }); decal('fx_frost', x, y0, 104 * s, .8, .34); }
  if (kind === 'meteor') {
    burst(x, y, ELEMENT.fire, 70 * k | 0, 460, 200, 8); burst(x, y, '#ffe9b0', 34 * k | 0, 300, 60, 6); ring(x, y0, 330 * s, '#ffd27a', 1.8); decal('fx_crack', x, y0, 250 * s, .55);
    picFx('fx_boom', x, y, 290 * s, 1.5); picFx('fx_boom', x, y - 40 * s, 180 * s, 2.2); quake(.55 * k); if (k === 1) { picFx('fx_pillar', x, y0 + 8, 210 * s, 1.3, { foot: .9 }); flash = { col: '#ffcf8a', l: .5 }; }
  }
}

/* ---------- monsters ---------- */
const FOE_H = { slime: 108, imp: 132, goblin: 172, skeleton: 184, golem: 190, ghost: 160, boss0: 326, boss1: 306, boss2: 336 };
const foeH = f => FOE_H[f.sprite] * fs(f) * clamp(wallY / 540, .6, 1.25 * Z);
function drawFoe(f) {
  const x = fxp(f), y = fy(f), h = foeH(f), t = animate(f), frozen = now < f.frozen, fly = f.sprite === 'imp' || f.sprite === 'ghost', hop = fly ? Math.sin(f.q * 3.2) * h * .05 + h * .12 : 0, left = 1 - clamp((t.die - .55) / .45, 0, 1);
  cx.fillStyle = '#00000045'; cx.globalAlpha = left; cx.beginPath(); cx.ellipse(x, y, h * .34, h * .08, 0, 0, TAU); cx.fill();
  const hurt = now - f.hit < 110; cx.globalAlpha = left * (f.fade ? .8 : 1); drawBody(f, t, x + (hurt ? rnd(-3, 3) : 0), y - hop * (1 - t.die), h); cx.globalAlpha = 1; if (t.die) { if (f.by) glow(x, y - h * .4, h * (.5 + .3 * t.die), ELEMENT[f.by], .7 * (1 - t.die)); return; }
  if (hurt) glow(x, y - h * .45, h * .55, '#ffffff', .45);
  if (frozen) {
    glow(x, y - h * .4, h * .7, ELEMENT.ice, .55);
    if (ready(IMG.fx_crystal)) { const w = h * .78, a = clamp((f.frozen - now) / 400, 0, 1); cx.globalAlpha = .9 * a; cx.drawImage(IMG.fx_crystal, x - w / 2, y - w * .7, w, w * .95); cx.globalAlpha = 1; }
  } else if (now < f.slow) glow(x, y - 4, h * .4, ELEMENT.ice, .35);
}

/* ---------- labels ---------- */
const font = (px, w = 700) => `${w} ${px}px Rubik, system-ui, sans-serif`;
const PLATE = { word: .4, lit: .5, ice: .62, pair: .42, boss: .66, ghost: .42 }, plates = {}; // how wide the ends of a plate are, as a share of its height
const plateOf = f => f.type === 'boss' ? 'boss' : f.fade ? 'ghost' : f.cap ? 'ice' : f.type === 'dot' ? 'key' : f.type === 'pair' ? 'pair' : 'word';
function plate(kind, w, h, col) { // a painted plate of any width; col = the outline of the current target
  w = Math.ceil(w / 3) * 3; h = Math.round(h); const id = [kind, w, h, col, DPR].join(), m = 14; if (plates[id]) return plates[id];
  const im = IMG[kind === 'key' ? 'keyon' : 'tag_' + kind]; if (!ready(im)) return null;
  if (Object.keys(plates).length > 160) for (const k in plates) delete plates[k];
  const body = document.createElement('canvas'); body.width = (w + m * 2) * DPR; body.height = (h + m * 2) * DPR; const b = body.getContext('2d'); b.scale(DPR, DPR); b.translate(m, m);
  if (kind === 'key') b.drawImage(im, 0, 0, w, h);
  else { const e = im.height * PLATE[kind], k = Math.min(h * PLATE[kind], w * .4, 46); b.drawImage(im, e, 0, im.width - e * 2, im.height, k - .5, 0, w - k * 2 + 1, h); b.drawImage(im, 0, 0, e, im.height, 0, 0, k, h); b.drawImage(im, im.width - e, 0, e, im.height, w - k, 0, k, h); }
  const out = document.createElement('canvas'); out.width = body.width; out.height = body.height; const o = out.getContext('2d');
  if (col) { o.shadowColor = col; o.shadowBlur = 5 * DPR; for (let i = 0; i < 4; i++) o.drawImage(body, 0, 0); o.shadowBlur = 12 * DPR; o.drawImage(body, 0, 0); }
  else { o.shadowColor = '#000000b0'; o.shadowBlur = 5 * DPR; o.shadowOffsetY = 3 * DPR; }
  o.drawImage(body, 0, 0); out.m = m; out.w = w; out.h = h; return plates[id] = out;
}
const labelPx = type => (type === 'dot' ? 30 : type === 'pair' ? 27 : type === 'boss' ? 22 : 25) * clamp(W / 900, .78, 1.08) * Z;
const charW = (c, px) => c === ' ' ? px * .6 : cx.measureText(c).width + px * .07, textW = (s, px) => [...s].reduce((w, c) => w + charW(c, px), 0);
function labelBox(f) { // width and height of the whole plate
  const px = labelPx(f.type), kind = plateOf(f), n = f.type === 'boss' ? lines(f.txt) : null; cx.font = font(px); const tw = n ? Math.max(...n.map(l => textW(l.s, px))) : textW(f.txt, px);
  if (kind === 'key') return [Math.max(tw + px * .9, px * 1.72), px * 1.68];
  const h = n ? px * 1.28 * n.length + px * 2.15 : px * (kind === 'pair' ? 1.8 : 1.95); return [tw + 2 * Math.min(h * PLATE[kind], 46) + (n ? 8 : 2), h];
}
function lines(txt) { // phrases wrap by words; o keeps the offset of each line
  const out = [{ s: '', o: 0 }]; let o = 0;
  for (const w of txt.split(' ')) { let l = out.at(-1); if (l.s && l.s.length + w.length > 17) { out.push({ s: '', o }); l = out.at(-1); } l.s += w + ' '; o += w.length + 1; }
  out.at(-1).s = out.at(-1).s.slice(0, -1); return out;
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
const bodyBox = f => { const h = foeH(f), w = h * (f.sprite === 'imp' ? .9 : .62); return { x: fxp(f), y: fy(f) - h / 2, w, h, f }; };
const shared = (a, b) => Math.max(0, Math.min(a.w, b.w, (a.w + b.w) / 2 - Math.abs(a.x - b.x))) * Math.max(0, Math.min(a.h, b.h, (a.h + b.h) / 2 - Math.abs(a.y - b.y))); // common area of two boxes
function placeLabels(foes) { // the target first, then the closest; the others step aside so that no word is covered
  const tip = G.tutor ? G.coachBox : G.tip && G.tipBox, placed = tip ? [tip] : [], bodies = foes.map(bodyBox), [sx, sy] = staffTip(), rim = 150 * clamp(wallY / 540, .7, 1.2), circle = { x: sx, y: sy, w: rim, h: rim }; // the advice at the top is an obstacle too: no letter hides under it
  for (const f of [...foes].sort((a, b) => (b.type === 'boss') - (a.type === 'boss'))) { // the wide phrase of a boss stands still, the small plates step aside
    const [w, h] = labelBox(f), boss = f.type === 'boss', mid = fxp(f), roof = h / 2 + (H < 620 ? 54 : 60) * Z;
    const above = fy(f) - foeH(f) * (f.sprite === 'imp' || f.sprite === 'ghost' ? 1.14 : 1.03) - h / 2 - 4, under = above < roof - (boss ? 0 : h * .3); // no room above a far monster
    const side = x => clamp(x, w / 2 + 6, W - w / 2 - 6), off = foeH(f) * .4 + w / 2, home = side(mid + (under ? off : 0));
    const y0 = Math.max(roof, under ? fy(f) - foeH(f) * .5 : above), y = Math.max(y0, tip && Math.abs(home - tip.x) < (w + tip.w) / 2 + 6 ? tip.y + (tip.h + h) / 2 + 5 : 0);
    const free = (x, y) => !placed.some(r => Math.abs(r.x - x) < (r.w + w) / 2 + 6 && Math.abs(r.y - y) < (r.h + h) / 2 + 4);
    const aside = y => placed.flatMap(r => [r.x - (r.w + w) / 2 - 7, r.x + (r.w + w) / 2 + 7]).map(x => [side(x), y]);
    let at = [home, y];
    if (boss) at = [at, ...aside(y).sort((a, b) => Math.abs(a[0] - home) - Math.abs(b[0] - home))].find(p => free(...p)) ?? at;
    else if (under || y !== y0 || !free(home, y)) { // the usual place is taken: beside the monster or under its feet, wherever the plate hides the least of the monsters
      const half = Math.max(roof, fy(f) - foeH(f) * .5), feet = fy(f) + h / 2 + 5, spots = [[side(mid + off), half, 'r'], [side(mid - off), half, 'l'], [side(mid), feet, 'f'], [home, y, 'h'], ...aside(feet), ...aside(y), ...aside(half)];
      const cost = ([x, y, id]) => bodies.reduce((n, b) => n + shared({ x, y, w, h }, b) / (b.w * b.h) * (b.f === f ? 1.6 : 1), 0) + shared({ x, y, w, h }, circle) / (w * h) * 1.5 + (Math.abs(x - mid) + Math.abs(y - fy(f) + foeH(f) * .5)) / W * 1.5 - (id && id === f.spot ? .12 : 0) + (y + h / 2 > wallY - 20 ? 1 : 0);
      const best = spots.filter(p => free(p[0], p[1])).map(p => [cost(p), p]).sort((a, b) => a[0] - b[0])[0]; if (best) at = best[1];
    }
    f.spot = at[2]; placed.push({ x: at[0], y: at[1], w, h }); // plates glide to a new place, they do not jump
    f.lx = f.lx === undefined ? at[0] : f.lx + (at[0] - f.lx) * glide(13); f.ly = f.ly === undefined ? at[1] : f.ly + (at[1] - f.ly) * glide(boss ? 7.7 : 16);
  }
}
const INK = { spark: '#ffe08a', bolt: '#fff3a0', fire: '#ffbe6b', ice: '#b4efff', meteor: '#ffbe6b' }; // typed letters burn in the colour of the spell they feed
function drawLabel(f, on, out = 0) { // out: the monster is hit, its plate flares up and is gone (0 to 1)
  const px = labelPx(f.type), ls = f.type === 'boss' ? lines(f.txt) : [{ s: f.txt, o: 0 }], [w, h] = labelBox(f), lh = px * 1.28, done = f.deadAt ? f.txt.length : f.i, el = f.by || (f.type === 'boss' ? 'fire' : kindOf(f));
  const x = f.lx, y = f.ly, next = f.txt[done] ?? '', col = FCOL[fingerOf(next)] || ELEMENT[el], kind = plateOf(f), im = plate(on && kind === 'word' ? 'lit' : kind, w, h, on ? col : '');
  const A = (1 - out) * (f.fade && !f.deadAt ? clamp(.6 + Math.sin(now / 420 + f.seed) * .7, on || f.i ? .5 : .16, 1) : 1); // a ghost flickers, but the word being typed stays readable
  if (!(f.li <= done)) f.li = done; // letters typed since the last frame fly up from the plate
  cx.save(); if (out) { cx.translate(x, y); cx.scale(1 + .3 * out, 1 + .3 * out); cx.translate(-x, -y); }
  if (on) glow(x, y, w * .7, col, .3); if (f.deadAt) glow(x, y, w * .8, ELEMENT[el], .5 * (1 - out)); cx.globalAlpha = 1 - out;
  if (im) cx.drawImage(im, x - im.w / 2 - im.m, y - im.h / 2 - im.m, im.width / DPR, im.height / DPR); else { cx.fillStyle = '#f8edd3'; rr(cx, x - w / 2, y - h / 2, w, h, 9); cx.fill(); }
  const whole = kind === 'key' && on && keyCap(Math.round(w), Math.round(h), col); if (whole) cx.drawImage(whole, x - w / 2, y - h / 2, w, h); // a single letter is a key already: all of it lights up
  cx.font = font(px); cx.textBaseline = 'middle'; cx.textAlign = 'left'; cx.lineCap = 'round';
  const put = (c, tx, ty, cw, dy = 0) => { // a letter, or the mark of a space
    if (c !== ' ') return cx.fillText(c, tx, ty + dy); cx.strokeStyle = cx.fillStyle; cx.lineWidth = px * .09; cx.beginPath(); cx.moveTo(tx + cw * .16, ty + px * .2 + dy); cx.lineTo(tx + cw * .16, ty + px * .34 + dy); cx.lineTo(tx + cw * .84, ty + px * .34 + dy); cx.lineTo(tx + cw * .84, ty + px * .2 + dy); cx.stroke();
  };
  const age = clamp((now - (f.hit > 0 ? f.hit : -9e9)) / 150, 0, 1), jump = 1 + (calmMotion ? 0 : .28 * (1 - age) ** 2);
  const lit = (c, tx, ty, cw) => { // the letter to press stands on a lit key of its finger's colour and jumps when it changes
    const kw = Math.max(cw + px * .12, px * .56), kh = px * 1.34, key = keyCap(Math.round(kw), Math.round(kh), col), at = f => { cx.save(); cx.translate(tx + cw / 2, ty - px * .05); cx.scale(jump, jump); f(); cx.restore(); };
    if (!whole) at(() => { if (key) cx.drawImage(key, -kw / 2, -kh / 2, kw, kh); else { cx.fillStyle = col; rr(cx, -kw / 2, -kh / 2, kw, kh, 6); cx.fill(); } if (f.marks?.has(done)) { cx.strokeStyle = '#e0223a'; cx.lineWidth = 2.5; rr(cx, -kw / 2, -kh / 2, kw, kh, px * .24); cx.stroke(); } });
    return () => at(() => { if (c !== ' ') { cx.lineJoin = 'round'; cx.lineWidth = px * .2; cx.strokeStyle = '#1a0d08'; cx.strokeText(c, px * .035 - cw / 2, -px * .06); } cx.fillStyle = '#fffdf4'; put(c, px * .035 - cw / 2, -px * .06, cw); });
  };
  let top = null;
  ls.forEach((l, n) => {
    let tx = x - textW(l.s, px) / 2; const ty = y + lh * (n - (ls.length - 1) / 2) + 1, typed = clamp(done - l.o, 0, l.s.length);
    if (typed) { // the typed part is burnt into the plate
      const bw = textW(l.s.slice(0, typed), px); cx.globalAlpha = A * .92; cx.fillStyle = '#3a1508'; rr(cx, tx - 5, ty - px * .6, bw + 7, px * 1.18, px * .26); cx.fill(); cx.globalAlpha = A * .5; cx.strokeStyle = ELEMENT[el]; cx.lineWidth = 1.5; cx.stroke();
      if (typed < l.s.length) glow(tx + bw, ty, px * .8, ELEMENT[el], .55 * A);
    }
    if (on && done >= l.o && typed < l.s.length) { const c = l.s[typed]; cx.globalAlpha = A; top = lit(c, tx + textW(l.s.slice(0, typed), px), ty, charW(c, px)); }
    [...l.s].forEach((c, k) => {
      const i = l.o + k, cw = charW(c, px); cx.globalAlpha = A;
      if (i < done) { cx.fillStyle = INK[el]; put(c, tx, ty, cw); if (i >= f.li && c !== ' ' && pops.length < 40) pops.push({ c, x: tx + cw / 2, y: ty, px, col: ELEMENT[el], ink: INK[el], l: 1 }); }
      else if (!on || i !== done) {
        const old = f.marks?.has(i); if (old) { cx.fillStyle = '#d0263a'; cx.globalAlpha = A * .2; rr(cx, tx - 1, ty - px * .56, cw + 2, px * 1.12, 4); cx.fill(); cx.globalAlpha = A; }
        cx.fillStyle = '#fffaf0b0'; put(c, tx, ty, cw, 1.4); cx.fillStyle = old ? '#a3182c' : '#24140a'; put(c, tx, ty, cw); if (old) cx.fillRect(tx + 1, ty + px * .5, cw - 2, 2.5);
      }
      tx += cw;
    });
  });
  cx.globalAlpha = A; top?.();
  cx.restore(); cx.globalAlpha = 1; f.li = done;
}

/* ---------- scene ---------- */
const DUSK = ['#2c5a3a', '#4b4a68', '#17424a'];
function fieldBox(ch) { // the picture is laid so that its horizon meets the horizon of the field; a slight squeeze keeps more of the sky
  const { hor } = FIELD[ch], k = Math.max(W / 1536, horY / (1024 * hor * .8), (wallY - horY + 20) / (1024 * (1 - hor) * .8)), sy = k * .8;
  return { k, sy, x: (W - 1536 * k) / 2, y: horY - 1024 * hor * sy };
}
function background(ch) {
  if (!bgCache[ch]) {
    const b = document.createElement('canvas'), im = IMG['field' + ch], q = fieldBox(ch); b.width = W * DPR; b.height = (wallY + 10) * DPR; const c = b.getContext('2d'); c.scale(DPR, DPR);
    c.fillStyle = DUSK[ch]; c.fillRect(0, 0, W, H); if (!ready(im)) return b;
    c.drawImage(im, q.x, q.y, 1536 * q.k, 1024 * q.sy);
    const g = c.createLinearGradient(0, wallY - 130, 0, wallY); g.addColorStop(0, '#0a102000'); g.addColorStop(1, '#0a102090'); c.fillStyle = g; c.fillRect(0, wallY - 130, W, 140);
    bgCache[ch] = b;
  }
  return bgCache[ch];
}
const WALL_UP = () => clamp(wallY * .13, 34, 78 * Z); // how high the parapet rises over the desk
function table() { // the parapet and the mage's desk with the keyboard, painted in front of the monsters
  if (!desk) {
    const b = document.createElement('canvas'), up = WALL_UP(), top = wallY - up, hh = H - wallY; b.width = W * DPR; b.height = (H - top) * DPR; const c = b.getContext('2d'); c.scale(DPR, DPR); c.translate(0, -top);
    c.fillStyle = '#23130d'; c.fillRect(0, wallY + 6, W, hh); if (!['wall', 'wood', 'propsL', 'propsR'].every(n => ready(IMG[n]))) return b;
    c.drawImage(IMG.wood, 0, wallY, W, hh + 2);
    const pk = Math.max(.42, hh / 520), pw = 270 * pk, room = kx + u * .3; // the things on the desk stand only where there is room beside the keys
    for (const [n, side] of [['propsL', 0], ['propsR', 1]]) {
      const t = document.createElement('canvas'); t.width = 270; t.height = 860; const q = t.getContext('2d'); q.drawImage(IMG[n], 0, 0); q.globalCompositeOperation = 'destination-in';
      const g = q.createLinearGradient(side ? 270 : 0, 0, side ? 0 : 270, 0); g.addColorStop(0, '#000'); g.addColorStop(.66, '#000'); g.addColorStop(1, '#0000'); q.fillStyle = g; q.fillRect(0, 0, 270, 860);
      const z = Math.min(1, room / (pw * .7)); if (z > .45) c.drawImage(t, side ? W - pw * z : 0, wallY + 8, pw * z, 860 * pk * z);
    }
    const g = c.createRadialGradient(W / 2, wallY + hh * .5, hh * .3, W / 2, wallY + hh * .5, W * .62); g.addColorStop(0, '#0a050300'); g.addColorStop(1, '#0a0503a0'); c.fillStyle = g; c.fillRect(0, wallY, W, hh);
    const wh = (up + 16) , ww = 926 * wh / 152, n = Math.ceil(W / ww / 2) + 1; // the wall is repeated from the middle, every second piece mirrored
    c.fillStyle = '#00000070'; c.fillRect(0, wallY + 12, W, 9);
    for (let i = -n; i <= n; i++) { c.save(); c.translate(W / 2 + i * ww, top); if (i % 2) c.scale(-1, 1); c.drawImage(IMG.wall, -ww / 2 - .5, 0, ww + 1, wh); c.restore(); }
    desk = b;
  }
  return desk;
}
const drops = Array.from({ length: 90 }, (_, i) => [(i * 137.5 % 100) / 100, (i * 61.8 % 100) / 100, .5 + (i % 7) / 9]);
function weather(ch) { // lights breathe, rain falls over the pass, a far storm flashes now and then
  if (!ready(IMG['field' + ch])) return;
  const q = calmMotion ? 0 : now / 1000, b = fieldBox(ch);
  FIELD[ch].lights.forEach(([x, y, r, col], i) => { const fl = ch === 2 && col === '#3fe0d0' ? .3 + .14 * Math.sin(q * 1.3 + i) : .34 + .1 * Math.sin(q * 9 + i * 2) + .07 * Math.sin(q * 23 + i * 5); glow(b.x + x * b.k, b.y + y * b.sy, r * b.k * 1.5, col, fl); });
  if (ch === 1 && !calmMotion) {
    cx.strokeStyle = '#cdd8ff'; cx.lineWidth = 1.2; cx.globalAlpha = .26; cx.beginPath();
    for (const [a, o, z] of drops) { const y = ((o + q * 1.5 * z) % 1) * wallY, x = ((a - q * .22 * z) % 1 + 1) % 1 * W, l = 20 * z; cx.moveTo(x, y); cx.lineTo(x - l * .3, y + l); } cx.stroke(); cx.globalAlpha = 1;
    const f = q % 7.3; if (f < .32) { cx.globalAlpha = .22 * Math.abs(Math.sin(f * 26)) * (1 - f / .32); cx.fillStyle = '#d9ccff'; cx.fillRect(0, 0, W, wallY); cx.globalAlpha = 1; glow(b.x + 1030 * b.k, b.y + 190 * b.sy, 260 * b.k, '#c9b0ff', .8 * (1 - f / .32)); }
  }
}
const motes = Array.from({ length: 34 }, (_, i) => ({ x: (i * 137.5 % 100) / 100, y: (i * 61.8 % 100) / 100, s: .4 + (i % 5) / 5, p: i * 1.7 }));
function ambient(ch) {
  const q = calmMotion ? 0 : now / 1000, col = ['#ffd890', '#ffab6b', '#7ff0dc'][ch];
  for (const m of motes) { const x = (m.x + Math.sin(q * .2 * m.s + m.p) * .03 + q * .004 * m.s) % 1 * W, y = (((m.y - q * .012 * m.s) % 1) + 1) % 1 * wallY; glow(x, y, 5 + m.s * 7, col, .18 + .32 * Math.max(0, Math.sin(q * 1.4 + m.p))); }
}
function drawMage() {
  const h = mageH() * .95, power = G ? clamp(G.combo / 40, 0, 1) : .3, y = wallY + 16;
  glow(W / 2, y - h * .45, h * (.6 + power * .4), '#ffb86b', .1 + power * .35);
  cx.fillStyle = '#00000066'; cx.beginPath(); cx.ellipse(W / 2, y - 3, h * .22, h * .035, 0, 0, TAU); cx.fill(); drawRig('mage', magePose(), W / 2, y, h);
  const [sx, sy] = staffTip(); glowPulse *= Math.exp(-tick * 7.7); glow(sx, sy, h * (.17 + power * .14 + glowPulse * .3), worn('staff')?.glow ?? '#ffd48a', .7);
}
function drawCircle() { // the magic circle the runes gather in
  if (!G) return; const [x, y] = staffTip(), n = runes.filter(r => !r.go).length, tgt = n || G.book ? 1 : 0;
  G.circ = (G.circ || 0) + (tgt - (G.circ || 0)) * glide(12); if (G.circ < .03) return;
  const R = (38 + Math.min(n, 9) * 3.4) * clamp(wallY / 540, .7, 1.2) * G.circ, q = now / 900, col = G.book ? '#e9c8ff' : ELEMENT[G.kind] || ELEMENT.spark;
  glow(x, y, R * 2.2, col, .22 * G.circ); if (!ready(IMG.fx_circle)) return;
  const r = R * 1.85, d = cx.createRadialGradient(x, y, 0, x, y, R * 1.4); d.addColorStop(0, '#1a0d2ecc'); d.addColorStop(.8, '#1a0d2e99'); d.addColorStop(1, '#1a0d2e00'); // a dusky disc, so the runes are seen on a bright sky
  cx.save(); cx.globalAlpha = G.circ; cx.fillStyle = d; cx.beginPath(); cx.arc(x, y, R * 1.4, 0, TAU); cx.fill(); cx.translate(x, y); cx.rotate(q); cx.drawImage(IMG.fx_circle, -r, -r, r * 2, r * 2); cx.restore();
}
function drawRunes() {
  const [sx, sy] = staffTip(), R0 = clamp(wallY / 540, .7, 1.2); cx.textAlign = 'center'; cx.textBaseline = 'middle';
  runes = runes.filter(r => !(r.go && now - r.go > 140));
  const n = runes.filter(r => !r.go).length, R = (38 + Math.min(n, 9) * 3.4) * R0;
  for (const r of runes) {
    const k = clamp((now - r.born) / 240, 0, 1), e = 1 - (1 - k) ** 3, a = r.slot / r.len * TAU - Math.PI / 2 + now / 900, g = r.go > 0 && now > r.go ? 1 - (now - r.go) / 140 : 1;
    const tx = sx + Math.cos(a) * R * g, ty = sy + Math.sin(a) * R * g, x = r.x + (tx - r.x) * e + Math.sin(e * Math.PI) * (r.x < W / 2 ? -40 : 40), y = r.y + (ty - r.y) * e, px = (k < 1 ? 34 - 14 * e : 20) * R0;
    glow(x, y, px * 1.3, r.col, .5 * g); if (k < 1) bits.length < 400 && Math.random() < tick * 30 && bits.push({ x, y, vx: rnd(-20, 20), vy: 30, g: 0, r: 2.4, l: .7, d: 2.2, col: r.col });
    cx.globalAlpha = g; cx.font = font(px, 800); cx.lineJoin = 'round'; cx.lineWidth = 5; cx.strokeStyle = '#1a0d2ed0'; cx.strokeText(up(r.ch), x, y); cx.fillStyle = '#fffaf0'; cx.fillText(up(r.ch), x, y); cx.globalAlpha = 1;
  }
}
function drawShots() {
  for (const s of shots) {
    const k = clamp((now - s.born) / s.dur, 0, 1), x1 = fxp(s.foe), y1 = fy(s.foe) - foeH(s.foe) * .45, col = s.col; if (now < s.born) continue;
    if (s.kind === 'bolt') { if (!s.done) { s.done = 1; lightning(s.x0, s.y0, x1, y1); } continue; }
    let x = s.x0 + (x1 - s.x0) * k + Math.sin(k * Math.PI) * 46 * s.side, y = s.y0 + (y1 - s.y0) * k - Math.sin(k * Math.PI) * 30, r = ({ spark: 20, fire: s.pic === 'fx_phoenix' ? 44 : 30, ice: 24 }[s.kind] || 30) * s.size * clamp(Z, 1, 1.6);
    if (s.kind === 'meteor') { x = x1 + (1 - k) * W * .34; y = -80 + (y1 + 80) * k * k; r = 74 * s.size * clamp(Z, 1, 1.6); }
    const im = IMG[s.pic], an = s.px === undefined ? Math.atan2(y1 - s.y0, x1 - s.x0) : Math.atan2(y - s.py, x - s.px); s.px = x; s.py = y;
    glow(x, y, r * 2.2, col, s.kind === 'meteor' ? .2 : .45);
    if (im && ready(im)) { const z = r * (s.kind === 'meteor' ? 4.2 : 3.9 - 1.5 * k); cx.save(); cx.translate(x, y); cx.rotate(an + (s.kind === 'meteor' ? -.25 : 0)); if (s.pic === 'fx_phoenix' && Math.cos(an) < 0) cx.scale(1, -1); cx.drawImage(im, -z * (s.pic === 'fx_star' ? 1.6 : s.pic === 'fx_phoenix' ? 1.7 : 1.5), -z, z * 2, z * 2); cx.restore(); }
    else glow(x, y, r * .8, '#fff6dc', 1);
    const far = s.kind === 'meteor' ? r * 1.6 : 0; // sparks of a meteor start behind the rock
    for (let i = 0; i < (far ? 3 : 2) && bits.length < 400; i++) if (Math.random() < tick * 60) bits.push({ x: x - Math.cos(an) * far + rnd(-r, r) * .4, y: y - Math.sin(an) * far + rnd(-r, r) * .4, vx: rnd(-30, 30), vy: rnd(-50, 10), g: 0, r: far ? 7 : r * .22, l: .8, d: 2.6, col });
  }
  shots = shots.filter(s => now - s.born < s.dur);
  cx.lineJoin = 'round';
  for (const b of bolts) {
    const a = clamp((b.until - now) / b.ms, 0, 1), n = Math.max(5, Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 26 | 0), pts = [[b.x0, b.y0]];
    for (let i = 1; i < n; i++) pts.push([b.x0 + (b.x1 - b.x0) * i / n + rnd(-13, 13), b.y0 + (b.y1 - b.y0) * i / n + rnd(-13, 13)]); pts.push([b.x1, b.y1]);
    for (const [w, c, o] of [[13, b.col, .28], [5.5, b.col, .8], [2.2, '#ffffff', 1]]) { cx.globalAlpha = a * o; cx.strokeStyle = c; cx.lineWidth = w; cx.beginPath(); pts.forEach(p => cx.lineTo(p[0], p[1])); cx.stroke(); }
    if (n > 7) for (const q of [.35, .6, .8]) { const [x, y] = pts[n * q | 0], d = Math.random() < .5 ? -1 : 1; cx.globalAlpha = a * .75; cx.strokeStyle = b.col; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + d * rnd(10, 26), y + rnd(4, 22)); cx.lineTo(x + d * rnd(28, 52), y + rnd(18, 46)); cx.stroke(); } // side branches
    cx.globalAlpha = 1; glow(b.x1, b.y1, 46, b.col, a);
  }
  bolts = bolts.filter(b => now < b.until);
}
function drawGround(dt) { // marks of spells under the monsters, the dark of a storm, falling snow
  if (now < dark) { cx.globalAlpha = .5 * clamp((dark - now) / 400, 0, 1); cx.fillStyle = '#0b1030'; cx.fillRect(0, 0, W, wallY + 14); cx.globalAlpha = 1; }
  for (const p of decals) { p.l -= dt * p.d; const im = IMG[p.img]; if (p.l <= 0 || !ready(im)) continue; const g = 1 - (1 - Math.min(1, (1 - p.l) / .12)) ** 3, r = p.r * g; cx.globalAlpha = Math.min(1, p.l * 1.6); if (p.flat) cx.drawImage(im, p.x - r, p.y - r * p.flat, r * 2, r * 2 * p.flat); else cx.drawImage(im, p.x - r, p.y - r * 1.13, r * 2, r * 2); } cx.globalAlpha = 1; decals = decals.filter(p => p.l > 0);
  if (now < snow && ready(IMG.fx_flake)) { const a = clamp((snow - now) / 500, 0, 1), q = calmMotion ? 0 : now / 1000; cx.globalAlpha = .16 * a; cx.fillStyle = '#9fdcff'; cx.fillRect(0, 0, W, wallY + 14); drops.slice(0, 34).forEach(([x, o, z], i) => { const r = 13 * z * Z, fx = (x * W + Math.sin(q * 1.6 + i) * 26 + W) % W, y = ((o + q * .42 * z) % 1) * (wallY + 30) - 15; cx.save(); cx.globalAlpha = .85 * a; cx.translate(fx, y); cx.rotate(q * z + i); cx.drawImage(IMG.fx_flake, -r, -r, r * 2, r * 2); cx.restore(); }); cx.globalAlpha = 1; }
}
function drawDome() { // the ward over the mage: one shell for every blow it will take; it flares when it takes one
  const im = IMG.fx_dome, hit = clamp(1 - (now - (G.wardAt ?? -9e9)) / 450, 0, 1), n = Math.min(3, G.ward); if (!ready(im) || !(n || hit)) return;
  const k = im.width, shell = (i, a, up = 1) => { const w = Math.min(W * .94, mageH() * 3) * (1 + i * .14) * up, h = mageH() * 1.12 * (1 + i * .1) * up; cx.globalAlpha = clamp(a, 0, 1); cx.drawImage(im, k * .065, k * .265, k * .865, k * .492, W / 2 - w / 2, wallY + 18 - h, w, h); };
  for (let i = 0; i < n; i++) shell(i, .62 - i * .12 + (calmMotion ? 0 : .1 * Math.sin(now / 380 + i * 2)) + hit * .4); if (hit) shell(n, hit, 1.25 - .25 * hit); cx.globalAlpha = 1;
}
function drawFx(dt) {
  for (const p of pics) {
    p.l -= dt * p.d; const im = IMG[p.img]; if (p.l <= 0 || !ready(im)) continue; const e = 1 - p.l, z = p.r * (.45 + .75 * e ** .4); if (p.f) { p.x = fxp(p.f); p.y = fy(p.f) - foeH(p.f) * .45; }
    cx.save(); cx.translate(p.x, p.y); cx.globalAlpha = Math.min(1, p.l * 1.7);
    if (p.foot) { const g = 1 - (1 - Math.min(1, e / .3)) ** 3, w = p.r * (.85 + .15 * g); cx.drawImage(im, -w, -2 * w * p.foot * g, 2 * w, 2 * w * g); } else { cx.rotate(p.a + (calmMotion ? 0 : (p.spin || 0) * e)); cx.drawImage(im, -z, -z, z * 2, z * 2); } cx.restore();
  } pics = pics.filter(p => p.l > 0);
  for (const p of pops) { p.l -= dt * 2.6; if (p.l <= 0) continue; const e = 1 - p.l, q = p.px * (1 + .7 * e); glow(p.x, p.y - 26 * e, q * .9, p.col, .8 * p.l); cx.globalAlpha = p.l; cx.font = font(q, 800); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = p.ink; cx.fillText(p.c, p.x, p.y - 26 * e); cx.globalAlpha = 1; } pops = pops.filter(p => p.l > 0);
  for (const o of orbs) { const k = (now - o.born) / 560; if (k < 0 || k > 1) continue; const e = k * k * (3 - 2 * k), b = Math.sin(k * Math.PI); const ox = o.x + (o.tx - o.x) * e + o.side * b, oy = o.y + (o.ty - o.y) * e; glow(ox, oy, 15, '#6fc4ff', .9); glow(ox, oy, 6, '#ffffff', 1); if (bits.length < 380 && Math.random() < tick * 40) bits.push({ x: ox, y: oy, vx: 0, vy: 10, g: 0, r: 3, l: .7, d: 2.6, col: '#6fc4ff' }); } orbs = orbs.filter(o => now - o.born < 560);
  for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; b.l -= dt * b.d; if (b.l > 0) glow(b.x, b.y, b.r * 2.6, b.col, b.l); } bits = bits.filter(b => b.l > 0);
  for (const r of rings) { r.l -= dt * r.d; if (r.l <= 0) continue; const e = 1 - r.l; cx.globalAlpha = r.l; cx.strokeStyle = r.col; cx.lineWidth = 6 * r.l + 1; cx.beginPath(); cx.ellipse(r.x, r.y, r.r0 + (r.r - r.r0) * e ** .5, (r.r0 + (r.r - r.r0) * e ** .5) * .55, 0, 0, TAU); cx.stroke(); } rings = rings.filter(r => r.l > 0); cx.globalAlpha = 1;
  if (now < gust) { const k = 1 - (gust - now) / 700; cx.strokeStyle = '#e4fff0'; cx.lineCap = 'round'; for (let i = 0; i < 16; i++) { const x = (i + .5) / 16 * W + Math.sin(i * 7) * 30, y = wallY - (wallY - horY) * ((k * 1.5 + i * .13 % .5) % 1.2); cx.globalAlpha = .55 * Math.sin(k * Math.PI); cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x, y + 70); cx.quadraticCurveTo(x + 26, y + 34, x + 4, y); cx.stroke(); } cx.globalAlpha = 1; }
  for (const f of floats) { f.l -= dt * 1.2; if (f.l <= 0) continue; f.y -= dt * 46; cx.globalAlpha = Math.min(1, f.l * 2); cx.font = font(26, 800); cx.textAlign = 'center'; cx.lineWidth = 6; cx.strokeStyle = '#0b1a1e'; cx.lineJoin = 'round'; cx.strokeText(f.txt, f.x, f.y); cx.fillStyle = f.col; cx.fillText(f.txt, f.x, f.y); } floats = floats.filter(f => f.l > 0); cx.globalAlpha = 1;
  if (flash) { flash.l -= dt * 1.8; if (flash.l > 0) { cx.globalAlpha = flash.l; cx.fillStyle = flash.col; cx.fillRect(0, 0, W, wallY); cx.globalAlpha = 1; } else flash = null; }
  shake = Math.max(0, shake - dt);
}

/* ---------- keyboard ---------- */
function hintState() { // which key is asked for and how strongly it is shown
  const want = wanted(), code = want ? codeOf[low(want)] : null, idle = G ? now - Math.max(G.lastKey, G.errAt) : 0, erred = !!G && now - G.errAt < 1600;
  const k = want && P().keys[low(want)], recall = S.hints === 0 && k && k.n > 5 && k.a > .8 && G.mode === 'wave' && !G.tutor && !G.book; // a key already met: first try to remember, the hint comes a moment later
  if (recall && !erred && !isCap(want)) { const since = Math.max(G.lastKey, G.errAt, (G.lock || nearest())?.born + 500 || 0), a = clamp((now - since - clamp(k.ms * 1.5, 650, 1500)) / 250, 0, 1); return { want, code, a, erred, fi: FINGER[code] }; }
  let a = !want ? 0 : S.hints === 1 || G.mode === 'drill' ? 1 : S.hints === 2 ? 0 : Math.max(want === ' ' ? (G.tutor ? 1 : .25) : 1 - conf(want), idle > 2200 ? 1 : 0);
  if (erred && want) a = 1;
  return { want, code, a, erred, fi: code ? FINGER[code] : -1 };
}
const caps = {};
function keyCap(w, h, tint) { // a stone key of any width: the ends keep their shape, the middle is stretched; tint = the lit one in the colour of the finger
  const id = [w | 0, h | 0, tint, DPR].join(), im = IMG[tint ? 'keyon' : 'key']; if (caps[id] || !ready(im)) return caps[id];
  const b = document.createElement('canvas'); b.width = w * DPR; b.height = h * DPR; const c = b.getContext('2d'), e = im.width * .3, k = b.height / im.height * e;
  const stone = () => { c.drawImage(im, 0, 0, e, im.height, 0, 0, k, b.height); c.drawImage(im, e, 0, im.width - e * 2, im.height, k - .5, 0, b.width - k * 2 + 1, b.height); c.drawImage(im, im.width - e, 0, e, im.height, b.width - k, 0, k, b.height); };
  stone(); const shape = document.createElement('canvas'); shape.width = b.width; shape.height = b.height; shape.getContext('2d').drawImage(b, 0, 0);
  if (tint) { c.globalCompositeOperation = 'color'; c.fillStyle = tint; c.fillRect(0, 0, b.width, b.height); } // the stone takes the exact hue of the finger
  c.globalCompositeOperation = 'multiply'; c.fillStyle = tint || '#7f859c'; c.fillRect(0, 0, b.width, b.height); c.globalCompositeOperation = 'destination-in'; c.drawImage(shape, 0, 0);
  return caps[id] = b;
}
function keyboard(h) {
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const g = Math.max(2, u * .05), r = u * .17, soft = G?.book && !G.book.sel ? new Set(G.book.items.filter(x => x.ok).map(x => codeOf[x.txt[0]])) : null;
  const cap = (c, txt) => {
    const [x, y, w, hh] = keyRect[c], age = G ? now - (G.press[c] ?? -9e9) : 9e9, dn = age < 110 ? 3 : 0, bad = G && now - (G.flash[c] ?? -9e9) < 260, col = FCOL[FINGER[c]];
    const inPlay = !G || c === 'Space' || c.startsWith('Shift') || G.known.has(charAt[c]);
    let hot = c === h.code || (h.want && isCap(h.want) && c === shiftFor(h.want)) ? h.a : 0; if (soft?.has(c)) hot = .7;
    const put = (tint, a) => { const im = keyCap(w - g * 2 + 2, hh - g * 2 + 2, tint); if (im && a > 0) { cx.globalAlpha = a; cx.drawImage(im, x + g - 1, y + g - 1 + dn, w - g * 2 + 2, hh - g * 2 + 2); } };
    cx.globalAlpha = .55; cx.fillStyle = '#080403'; rr(cx, x + g, y + g + 4, w - g * 2, hh - g * 2, r); cx.fill();
    put(bad ? '#e2473c' : '', inPlay ? 1 : .5);
    if (inPlay) { cx.fillStyle = col; cx.globalAlpha = .75; cx.fillRect(x + w * .3, y + hh - g - u * .15 + dn, w * .4, 3); }
    if (hot) { put(col, hot); cx.globalAlpha = 1; glow(x + w / 2, y + hh / 2, Math.min(w, u * 2.4) * (.95 + .12 * Math.sin(now / 180)), col, hot * .3); }
    if (age < 260 && !bad) { const k = age / 260; cx.globalAlpha = 1 - k; cx.strokeStyle = col; cx.lineWidth = 3 * (1 - k) + 1; rr(cx, x + g - k * 9, y + g - k * 9, w - g * 2 + k * 18, hh - g * 2 + k * 18, r + k * 6); cx.stroke(); glow(x + w / 2, y + hh / 2, u * .9, col, (1 - k) * .7); }
    if (txt && u * .4 >= 10 && !(slim && txt.length > 1)) {
      const cf = !G || S.hints === 1 || G.mode === 'drill' || txt.length > 1 ? 0 : S.hints === 2 ? 1 : conf(txt), vis = Math.max(inPlay ? 1 - cf : .35, hot, h.erred ? .5 : 0);
      cx.globalAlpha = vis; cx.fillStyle = hot > .45 ? '#10191b' : '#f4ead4'; cx.font = font(txt.length > 1 ? Math.max(11, u * .25) : u * .4); cx.fillText(txt.length > 1 ? txt : up(txt), x + w / 2, y + hh * (txt.length > 1 ? .47 : .37) + dn);
    }
    cx.globalAlpha = 1;
    if (c === 'KeyF' || c === 'KeyJ') { cx.fillStyle = hot > .45 ? '#10191b' : '#f4ead4'; cx.fillRect(x + w / 2 - u * .12, y + hh * .74 + dn, u * .24, 3); }
  };
  ROWS.forEach(([, codes], r) => r < top0() || codes.forEach(c => cap(c, charAt[c]))); cap('ShiftLeft', 'Shift'); cap('ShiftRight', 'Shift'); cap('Space', '');
}

/* ---------- hands ---------- */
const tips = []; // fingertips 0-7, thumbs 8 and 9
const litFingers = {};
function litFinger(i, col) { // the busy finger glows in its colour from the tip down
  const id = i + col; if (litFingers[id]) return litFingers[id];
  const im = IMG['finger' + i], b = document.createElement('canvas'); b.width = im.width; b.height = im.height; const c = b.getContext('2d'); c.drawImage(im, 0, 0);
  for (const [mode, a] of [['color', 'ff'], ['multiply', '88']]) { const g = c.createLinearGradient(0, 0, 0, b.height); g.addColorStop(0, col + a); g.addColorStop(.55, col + a); g.addColorStop(1, col + '00'); c.globalCompositeOperation = mode; c.fillStyle = g; c.fillRect(0, 0, b.width, b.height); }
  c.globalCompositeOperation = 'destination-in'; c.drawImage(im, 0, 0); return litFingers[id] = b;
}
function hands(h, dt) {
  if (!S.hands || !G || slim) { tips.length = 0; return; }
  const rest = c => { const [x, y] = keyMid(c); return [x, y + u * .2]; }, base = f => f < 8 ? rest(HOME[f]) : [W / 2 - u * .5 + (f === 8 ? -u * 1.1 : u * 1.1), ky + 4.5 * u];
  if (!tips.length) for (let f = 0; f < 10; f++) tips.push([...base(f), 0]);
  const goal = [], live = [], hit = [];
  for (let f = 0; f < 10; f++) goal.push(base(f));
  if (h.a > .3 && h.fi >= 0) { const f = h.fi === 8 ? 9 : h.fi; goal[f] = h.fi === 8 ? goal[9] : rest(h.code); live[f] = h.a; if (isCap(h.want)) { const c = shiftFor(h.want), s = c === 'ShiftLeft' ? 0 : 7, m = keyMid(c); goal[s] = [m[0] + (s ? -u * .4 : u * .4), m[1]]; live[s] = h.a; } }
  for (const c in G.press) { const age = now - G.press[c]; if (age < 170 && keyRect[c]) { const f = FINGER[c] === 8 ? 9 : FINGER[c]; if (f !== 9) goal[f] = rest(c); live[f] = 1; hit[f] = Math.sin(age / 170 * Math.PI); } }
  const k = 1 - Math.exp(-dt * 26);
  tips.forEach((p, f) => { p[0] += (goal[f][0] - p[0]) * k; p[1] += (goal[f][1] - p[1]) * k; p[2] += ((live[f] || 0) - p[2]) * k; });
  if (!ready(IMG.palm)) return;
  const c = hx, oy = ky - u, sc = u * .0046, lit = []; c.setTransform(DPR, 0, 0, DPR, 0, -oy * DPR); c.clearRect(0, oy, W, H - oy + 2);
  for (const side of [0, 1]) {
    // the glove follows the busy finger a little; q mirrors the left hand into the right one
    const q = side ? -1 : 1, own = side ? [7, 6, 5, 4, 9] : [0, 1, 2, 3, 8], mid = base(own[2]); let sx = 0, sy = 0;
    for (const f of own) { const b = base(f); sx += (tips[f][0] - b[0]) * .22; sy += (tips[f][1] - b[1]) * .22; }
    const turn = .2 * q, X = mid[0] - q * u * .3 + sx, Y = ky + u * 4.12 + sy, cs = Math.cos(turn), sn = Math.sin(turn);
    const at = (x, y) => { const dx = (x - 459) * sc * q, dy = (y - 540) * sc; return [X + dx * cs - dy * sn, Y + dx * sn + dy * cs]; };
    own.forEach((f, i) => {
      const [jx, jy, px, py] = RIG[i], [ax, ay] = at(jx, jy), [x, y] = tips[f], L = Math.hypot(px - jx, py - jy), im = IMG['finger' + i], down = hit[f] || 0;
      const put = (g, pic) => { g.save(); g.translate(ax, ay); g.rotate(Math.atan2(x - ax, ay - y)); g.scale(q * sc * (i === 4 ? .92 : 1) * (1 - .06 * down), Math.hypot(x - ax, y - ay) / L * (1 - .05 * down)); g.drawImage(pic, -80, -80 - L); g.restore(); };
      if (ready(im)) { put(c, im); if (tips[f][2] > .04) lit.push([put, i, FCOL[f > 7 ? 8 : f], tips[f][2], x, y]); }
    });
    c.save(); c.translate(X, Y); c.rotate(turn); c.scale(q * sc, sc); c.drawImage(IMG.palm, PALM_AT[0] - 459, PALM_AT[1] - 540); c.restore();
  }
  cx.globalAlpha = .62 + .16 * Math.min(1, h.a); cx.drawImage(layer, 0, oy, W, H - ky + u); cx.globalAlpha = 1;
  for (const [put, i, col, a, x, y] of lit) { glow(x, y, u * 1.05, col, a * .55); cx.globalAlpha = a; put(cx, litFinger(i, col)); cx.globalAlpha = 1; glow(x, y, u * .5, col, a * .35); }
  // the key to press stays readable: its letter and a ring are drawn above the hand
  if (h.a > .3 && h.code) {
    const mark = (code, txt, col) => { const [x, y, w, hh] = keyRect[code], g = Math.max(2, u * .05), beat = calmMotion ? 0 : Math.sin(now / 160) * 1.5; cx.globalAlpha = h.a; cx.strokeStyle = '#fffaf0'; cx.lineWidth = 3; rr(cx, x + g - 2 - beat, y + g - 2 - beat, w - g * 2 + 4 + beat * 2, hh - g * 2 + 1 + beat * 2, u * .2); cx.stroke(); if (txt) { cx.fillStyle = col; rr(cx, x + w / 2 - u * .23, y + hh * .36 - u * .24, u * .46, u * .46, u * .13); cx.fill(); cx.fillStyle = '#10191b'; cx.font = font(u * .42, 800); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(up(txt), x + w / 2, y + hh * .37); } cx.globalAlpha = 1; };
    mark(h.code, h.want === ' ' ? '' : low(h.want), FCOL[h.fi]); if (isCap(h.want)) mark(shiftFor(h.want), '', FCOL[0]);
  }
  if (h.a > .5 && G.mode === 'wave' && h.fi >= 0) { cx.font = font(Math.max(13, u * .28), 500); cx.textAlign = 'left'; cx.fillStyle = '#f4ead4'; const s = t().fingers[h.fi]; if (kx + u * 11.6 + cx.measureText(s).width < W - 4) cx.fillText(s, kx + u * 11.6, ky + u * 4.45); }
}

/* ---------- menu picture ---------- */
function drawTitle() {
  const im = IMG.title; cx.fillStyle = '#1b1430'; cx.fillRect(0, 0, W, H); if (!ready(im)) return;
  const k = Math.max(W / 1536, H / 1024), x = W - 1536 * k, y = (H - 1024 * k) * .12, q = calmMotion ? 0 : now / 1000; cx.drawImage(im, x, y, 1536 * k, 1024 * k);
  TITLE.lights.forEach(([a, b, r, col], i) => glow(x + a * k, y + b * k, r * k * 1.4, col, .3 + .08 * Math.sin(q * 7 + i * 2) + .06 * Math.sin(q * 19 + i * 5)));
  for (let i = 0; i < 46; i++) { // sparks run along the stream of runes from the crystal to the left
    const t = ((q * .05 * (1 + i % 3 * .3) + i * .618) % 1), sx = 1010 - 930 * t, sy = 90 + 130 * t * t + Math.sin(t * 9 + i) * (14 + 40 * t); glow(x + sx * k, y + sy * k, (5 + i % 4 * 3) * k, '#ffd27a', Math.sin(t * Math.PI) * (.45 + .4 * Math.sin(q * 5 + i)));
  }
}

/* ---------- frame ---------- */
function draw(dt = .016) {
  tick = dt; if (laid !== S.lang + wantSlim()) resize();
  if (!G) return drawTitle();
  const ch = G.chapter;
  cx.save(); if (shake) cx.translate(rnd(-9, 9) * shake, rnd(-9, 9) * shake);
  cx.drawImage(background(ch), 0, 0, W, wallY + 10); weather(ch); ambient(ch); drawGround(dt); const front = () => { const up = wallY - WALL_UP(); cx.drawImage(table(), 0, up, W, H - up); };
  if (G) {
    const target = G.lock || (G.mode === 'wave' && !G.book && nearest());
    ghosts = ghosts.filter(f => now < f.deadAt + DIE);
    for (const f of [...G.foes, ...ghosts].sort((a, b) => a.p - b.p)) {
      drawFoe(f);
    }
    front(); drawMage(); drawDome(); drawCircle(); drawShots();
    if (G.book) { cx.fillStyle = '#0a1720a0'; cx.fillRect(0, 0, W, wallY + 14); }
    else { const order = [...G.foes].sort((a, b) => (b === target) - (a === target) || b.p - a.p); placeLabels(order); ghosts.forEach(f => { const out = (now - f.deadAt) / 200; if (out < 1 && f.lx !== undefined) drawLabel(f, false, Math.max(0, out)); }); order.reverse().forEach(f => drawLabel(f, f === target)); }
  }
  drawFx(dt); const h = hintState(); keyboard(h); hands(h, dt); drawRunes();
  cx.restore();
}
