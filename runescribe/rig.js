'use strict';
// Skeletal animation. A character is a set of painted parts (rigs.js) hung on bones; a pose is a set of angles.
// Bones live in a shallow 3D space: every limb has an angle a in the picture plane (0 hangs down, + turns to the right) and b towards the viewer.
// A limb that swings at the viewer gets shorter, bigger and lower on the screen, so a walk seen from the front looks right.
const TILT = .32;
const mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), mixA = (p, q, k) => p.map((v, i) => mix(v, q[i], k));
const frames = (t, list) => { // [[time, value or array], ...] with soft stops
  let i = 0; while (i < list.length - 2 && t > list[i + 1][0]) i++; const [t0, a] = list[i], [t1, b] = list[i + 1], k = ease(clamp((t - t0) / (t1 - t0), 0, 1));
  return Array.isArray(a) ? mixA(a, b, k) : mix(a, b, k);
};
// where things are attached, as shares of the torso picture; k = scale of parts against the torso
const SKEL = {
  goblin: { k: { head: 1.45, arm: .82, fore: 1.02, thigh: .6, shin: .8, cape: 1.2 }, neck: [.5, .12], sh: [.13, .22], hip: [.33, .8], cape: [.5, .1] },
  skeleton: { k: { head: 1.22, arm: .8, fore: 1.12, thigh: .6, shin: .78, cape: 1.35, shield: .86 }, neck: [.5, .08], sh: [.12, .16], hip: [.36, .78], cape: [.5, .06],
    order: ['cape', 'legs', 'torso', 'armL', 'armR', 'head', 'foreL', 'foreR', 'shield'], extra(P, o, r) { const e = o.foreR.end, s = r.R.shield; r.put('shield', [e[0] + 4, e[1] - 8 - e[2] * TILT, e[2] + 20], P.shield ?? 0, r.k('shield') * r.near(e[2]), r.k('shield') * r.near(e[2]), [s[2] / 2, s[3] / 2]); } },
  golem: { k: { torso: 1.2, head: .9, arm: .84, fore: 1.02, thigh: .6, shin: .72 }, neck: [.5, .3], sh: [.1, .2], hip: [.3, .86], base: .9 },
  imp: { k: { torso: .62, head: 1.05, arm: .56, fore: .56, thigh: .5, shin: .5, wing: 1.25, tail: .8 }, neck: [.5, .14], sh: [.12, .2], hip: [.32, .86], fly: 74, order: ['wingL', 'wingR', 'tail', 'legs', 'torso', 'armL', 'armR', 'head', 'foreL', 'foreR'],
    extra(P, o, r) { wings(P, o, r, [.36, .2], [.05, .56]); const t = r.R.tail; r.put('tail', r.on(.5, .9), P.tail, r.k('tail'), r.k('tail'), [t[2] * .2, t[3] * .05]); } },
  boss0: { k: { torso: 1.3, head: .86, arm: .86, fore: .84, thigh: .6, shin: .68, cape: 1.5, club: 1.35 }, neck: [.5, .2], sh: [.12, .2], hip: [.3, .8], cape: [.5, .06], order: ['cape', 'legs', 'torso', 'armL', 'armR', 'head', 'club', 'foreL', 'foreR'],
    extra(P, o, r) { const e = o.foreL.end, c = r.R.club; r.put('club', [e[0], e[1] - e[2] * TILT, e[2]], P.club, r.k('club') * r.near(e[2]), r.k('club') * r.near(e[2]) * (P.clubH ?? 1), [c[2] / 2, c[3] * .87]); } },
  boss1: { k: { torso: 1.15, head: .92, arm: .86, fore: .86, thigh: .74, shin: .78, cloud0: 1.25, cloud1: 1.35 }, neck: [.5, .2], sh: [.12, .18], hip: [.32, .76], order: ['cloud0', 'cloud1', 'legs', 'torso', 'armL', 'armR', 'head', 'foreL', 'foreR'],
    extra(P, o, r) { for (const [n, u, v, x] of [['cloud0', .2, .35, P.cloud], ['cloud1', .85, .75, -P.cloud]]) { const c = r.R[n], k = r.k(n) * (1 + .06 * P.cloud); r.put(n, [(u - .5) * 260 + x * 26, (v - .9) * 330, 0], 0, k, k, [c[2] / 2, c[3] / 2]); } } },
  boss2: { k: { torso: 1.35, head: 1.02, neck: .9, arm: .74, wing: 1.75, tail: 1.3, jaw: .95 }, neck: [.5, .2], sh: [.3, .45], hip: [0, 0], base: .97, floor: () => 0, order: ['wingL', 'wingR', 'tail', 'torso', 'neck', 'armL', 'armR', 'jaw', 'head'],
    extra(P, o, r) {
      const n = r.R.neck, k = r.k('neck'), p = r.on(.5, .3), up = n[3] * .8 * k * (P.reach ?? 1); r.put('neck', p, P.neck, k, k * (P.reach ?? 1), [n[2] / 2, n[3] * .94]);
      const h = r.R.head, hk = r.k('head') * (P.big ?? 1), a = P.neck + P.head, hx = p[0] + Math.sin(P.neck) * up, hy = p[1] - Math.cos(P.neck) * up; r.put('head', [hx, hy, 0], a, hk, hk, [h[2] / 2, h[3] * .74]);
      const j = r.R.jaw, d = h[3] * hk * (.05 + .13 * P.jaw); r.put('jaw', [hx - Math.sin(a) * d, hy + Math.cos(a) * d, 0], a, r.k('jaw') * hk * .95, r.k('jaw') * hk * (.7 + .3 * P.jaw), [j[2] / 2, j[3] * .4]);
      wings(P, o, r, [.32, .4], [.05, .82]); const t = r.R.tail; r.put('tail', r.on(.72, .9), P.tail, r.k('tail'), r.k('tail'), [t[2] * .06, t[3] * .62]);
    } },
  mage: { k: { torso: .8, head: 1, arm: .5, fore: .62, skirt: .95, boot: .5, cape: .82, staff: 1.8 }, neck: [.5, .1], sh: [.14, .16], hip: [0, 0], cape: [.5, .02], order: ['bootL', 'bootR', 'staff', 'foreL', 'foreR', 'armL', 'armR', 'torso', 'skirt', 'bag', 'cape', 'head'],
    extra(P, o, r) {
      const k = r.k('skirt'), s = r.R.skirt, w = r.on(.5, .62); r.put('skirt', w, P.skirt, k * .92 * (P.skirtW ?? 1), k * .92, [s[2] / 2, s[3] * .03]);
      for (const [n, x] of [['bootL', -30], ['bootR', 30]]) { const b = r.R[n]; r.put(n, [x, w[1] + s[3] * k * .8, 0], 0, r.k('boot'), r.k('boot'), [b[2] / 2, 6]); }
      const e = o.foreR.end, t = r.R.staff; r.put('staff', [e[0], e[1] - e[2] * TILT, e[2]], P.staff, r.k('staff'), r.k('staff') * 1.3, [t[2] / 2, t[3] * .61]);
    } },
};
function wings(P, o, r, at, j) { // one painted wing, the other one is its mirror; flap: 1 up, -1 down
  const w = r.R.wing, k = r.k('wing');
  for (const m of [1, -1]) { const n = m > 0 ? 'wingR' : 'wingL'; r.put(n, r.on(.5 + m * (.5 - at[0]), at[1]), m * P.wing[0], k * P.wing[1], k, [w[2] * j[0], w[3] * j[1]]); o[n].src = 'wing'; o[n].flip = m < 0; }
}
const partK = (S, n) => S.k[n] ?? S.k[n.replace(/[LR]$/, '')] ?? 1;
function solve(name, P) { // pose -> list of parts with their place on the screen, feet on y = 0
  const R = RIGS[name], S = SKEL[name], T = R.torso, tk = partK(S, 'torso') * (P.puff ?? 1), out = {}, base = S.base ?? .86;
  const ta = P.torso ?? 0, lean = P.lean ?? 0, cs = Math.cos(ta), sn = Math.sin(ta), cl = Math.cos(lean), sl = Math.sin(lean);
  const near = z => clamp(1 + z / (T[3] * tk) * .24, .78, 1.45), on = (u, v) => { const x = (u - .5) * T[2] * tk, y = (v - base) * T[3] * tk * cl; return [x * cs - y * sn + (P.dx ?? 0), x * sn + y * cs, (P.twist ?? 0) * x * 2 + (base - v) * T[3] * tk * sl]; };
  const put = (n, p, rot, sx, sy, j) => { out[n] = { n, x: p[0], y: p[1] + p[2] * TILT, z: p[2], rot, sx, sy, jx: j[0], jy: j[1] }; };
  const limb = (n, p, ab) => {
    const r = R[n]; if (!r) return p; const k = partK(S, n), ex = r[6] - r[4], ey = r[7] - r[5], L = Math.hypot(ex, ey) * k, own = Math.atan2(-ex, ey), [a, b] = ab;
    const q = [p[0] + Math.sin(a) * Math.cos(b) * L, p[1] + Math.cos(a) * Math.cos(b) * L, p[2] + Math.sin(b) * L], dx = q[0] - p[0], dy = q[1] - p[1] + (q[2] - p[2]) * TILT, len = Math.hypot(dx, dy);
    const w = k * near((p[2] + q[2]) / 2); put(n, p, Math.atan2(-dx, dy), w, Math.max(w * .42, k * len / L), [r[4], r[5]]); out[n].own = own; out[n].end = [q[0], q[1] + q[2] * TILT, q[2]]; return q;
  };
  put('torso', on(.5, base), ta, tk * (1 + sl * .06), tk * cl, [T[2] / 2, T[3] * base]);
  for (const s of ['L', 'R']) {
    const m = s === 'L' ? 0 : 1, sh = on(...(m ? [1 - S.sh[0], S.sh[1]] : S.sh)), hx = ((m ? 1 - S.hip[0] : S.hip[0]) - .5) * T[2] * tk;
    if (R['arm' + s]) limb('fore' + s, limb('arm' + s, sh, P['arm' + s]), P['fore' + s] ?? [0, 0]);
    if (R['thigh' + s]) limb('shin' + s, limb('thigh' + s, [hx + (P.dx ?? 0) * .8, (S.hip[1] - base) * T[3] * tk, (P.twist ?? 0) * -hx], P['thigh' + s]), P['shin' + s]);
  }
  if (R.head) { const h = R.head, k = partK(S, 'head'), n = on(...S.neck); put('head', n, ta * .5 + (P.head ?? 0), k * (1 + sl * .1), k * (P.nod ?? 1), [h[2] / 2, h[3] * (S.chin ?? .93)]); }
  if (R.cape && S.cape) { const c = R.cape, k = partK(S, 'cape'); put('cape', on(...S.cape), ta * .6 + (P.cape ?? 0), k * (P.capeW ?? 1), k * (P.capeH ?? 1), [c[2] / 2, c[3] * .08]); }
  S.extra?.(P, out, { R, near, on, put, k: n => partK(S, n) });
  let low = -1e9; for (const s of ['shinL', 'shinR', 'bootL', 'bootR']) if (out[s]) low = Math.max(low, out[s].y + (R[s][3] - out[s].jy) * out[s].sy * Math.cos(out[s].rot));
  if (S.fly) low = S.fly; else if (S.floor) low = S.floor(out, R);
  for (const n in out) { out[n].y -= low; if (out[n].end) out[n].end[1] -= low; }
  return out;
}
const ORDER = ['cape', 'legs', 'torso', 'armL', 'armR', 'head', 'foreL', 'foreR'], rests = {};
const restH = name => rests[name] ??= (o => -(o.head.y - o.head.jy * o.head.sy))(solve(name, POSES[name]({ ph: 0, q: 0, seed: 0, att: 0, hurt: 0, die: 0 })));
function drawRig(name, P, x, y, h, flip, c = cx) { // false while the picture is not loaded
  const im = IMG['rig_' + name]; if (!ready(im)) return false;
  const o = solve(name, P), s = h / restH(name), R = RIGS[name], legs = [['thighL', 'shinL'], ['thighR', 'shinR']].sort((a, b) => (o[a[1]]?.z ?? 0) - (o[b[1]]?.z ?? 0)).flat();
  c.save(); c.translate(x, y); c.scale(flip ? -s : s, s); if (P.fall) c.rotate(P.fall);
  for (const n of (SKEL[name].order ?? ORDER).flatMap(n => n === 'legs' ? legs : n)) {
    const q = o[n]; if (!q) continue; const r = R[q.src ?? n];
    c.save(); c.translate(q.x, q.y); c.rotate(q.rot); c.scale(q.sx * (q.flip ? -1 : 1), q.sy); if (q.own) c.rotate(-q.own); c.drawImage(im, r[0], r[1], r[2], r[3], -q.jx, -q.jy, r[2], r[3]); c.restore();
  }
  c.restore(); return o;
}

/* ---------- poses ---------- */
function walk(ph, o) { // o: swing of legs, height of the step, swing of arms, how far arms are held from the body
  const P = {}, s1 = Math.sin(ph), c1 = Math.cos(ph);
  for (const [s, sw, up, m] of [['L', s1, Math.max(0, c1), -1], ['R', -s1, Math.max(0, -c1), 1]]) {
    const b = sw * o.leg + up * o.step * .55; P['thigh' + s] = [m * o.wide, b]; P['shin' + s] = [m * o.wide * .3, b - up * o.step - .1];
    P['arm' + s] = [m * o.out, -sw * o.arm]; P['fore' + s] = [m * o.out * .4, -sw * o.arm + o.elbow];
  }
  P.torso = -c1 * o.sway; P.dx = c1 * o.sway * 70; P.twist = s1 * o.twist; P.head = c1 * o.sway * .9; P.lean = o.lean; P.cape = Math.sin(ph - .7) * .07; P.capeH = 1 + Math.sin(ph * 2) * .04; return P;
}
const recoil = (P, k) => { if (!k) return P; const w = Math.sin(k * Math.PI); P.lean = (P.lean ?? 0) - w * .35; P.head = (P.head ?? 0) + w * .22; P.armL = mixA(P.armL, [-1.5, .3], w * .6); P.armR = mixA(P.armR, [1.5, .3], w * .6); P.nod = 1 - w * .08; return P; };
const collapse = (P, k, side = 1) => { if (!k) return P; const w = ease(k); P.fall = w * w * 1.35 * side; P.armL = mixA(P.armL, [-2.3, .2], w); P.armR = mixA(P.armR, [2.3, .2], w); P.thighL = mixA(P.thighL, [-.5, .5], w); P.thighR = mixA(P.thighR, [.5, .2], w); P.shinL = mixA(P.shinL, [-.1, -.8], w); P.shinR = mixA(P.shinR, [.2, -.9], w); P.head = (P.head ?? 0) - w * .5 * side; return P; };
const ending = (P, t) => collapse(recoil(P, t.hurt), t.die, t.seed % 2 < 1 ? 1 : -1);
const strike = (P, t, s, up, down) => { // the hand s swings up behind the head and comes down at the viewer
  if (!t.att) return; const A = 'arm' + s, F = 'fore' + s;
  P[A] = frames(t.att, [[0, P[A]], [.4, up[0]], [.56, down[0]], [.74, down[0]], [1, P[A]]]); P[F] = frames(t.att, [[0, P[F]], [.4, up[1]], [.56, down[1]], [.74, down[1]], [1, P[F]]]);
  const m = s === 'L' ? 1 : -1; P.lean = frames(t.att, [[0, P.lean], [.4, P.lean - .25], [.56, P.lean + .35], [.74, P.lean + .3], [1, P.lean]]); P.twist = frames(t.att, [[0, P.twist], [.4, .7 * m], [.56, -.8 * m], [1, P.twist]]);
};
const POSES = {
  goblin(t) {
    const P = walk(t.ph, { leg: .62, step: 1.25, arm: .5, out: .42, elbow: .7, wide: .1, sway: .09, twist: .5, lean: .18 }), s = Math.sin(t.ph);
    P.armL = [-.75, .2 + s * .25]; P.foreL = [-2.35 + s * .18, .35]; // the knife is held up
    strike(P, t, 'L', [[-2.3, -.3], [-2.9, -.4]], [[-.35, 1.1], [.15, .9]]); return ending(P, t);
  },
  skeleton(t) {
    const P = walk(t.ph, { leg: .6, step: 1.2, arm: .45, out: .4, elbow: .5, wide: .06, sway: .07, twist: .4, lean: .1 }), s = Math.sin(t.ph);
    P.armL = [-.8, s * .3]; P.foreL = [-.55 + s * .12, .3]; P.armR = [.75, .2]; P.foreR = [-.35, .75]; P.shield = s * .12; P.head += Math.sin(t.ph * 2) * .05; P.capeW = 1 + Math.sin(t.q * 5) * .05;
    strike(P, t, 'L', [[-2.2, -.2], [-3, -.3]], [[-.3, 1], [.2, .8]]); return ending(P, t);
  },
  golem(t) {
    const P = walk(t.ph, { leg: .42, step: .8, arm: .5, out: .38, elbow: .45, wide: .08, sway: .1, twist: .55, lean: .12 }); P.nod = 1 + Math.abs(Math.cos(t.ph)) * .03;
    strike(P, t, 'R', [[2.5, 0], [2.9, .2]], [[.25, 1.15], [0, 1]]); return ending(P, t);
  },
  imp(t) {
    const f = Math.sin(t.q * 13), s = Math.sin(t.q * 3), P = { torso: s * .08, lean: .1, head: -s * .06, twist: s * .3, armL: [-1.1, .2], foreL: [-2.2 + s * .2, .5], armR: [.9, s * .3], foreR: [.35 + s * .3, .6], thighL: [-.35, .5 + s * .25], shinL: [-.1, -.6 + s * .3], thighR: [.35, .5 - s * .25], shinR: [.1, -.6 - s * .3], wing: [-.62 + f * .5, .9 - f * .14], tail: Math.sin(t.q * 4) * .28 };
    strike(P, t, 'L', [[-2.4, -.3], [-3, -.2]], [[-.3, 1.1], [.2, 1]]); if (t.die) P.wing = [mix(P.wing[0], .9, t.die), mix(P.wing[1], .5, t.die)]; return ending(P, t);
  },
  boss0(t) {
    const P = walk(t.ph, { leg: .34, step: .7, arm: .3, out: .5, elbow: .5, wide: .12, sway: .08, twist: .3, lean: .05 }), s = Math.sin(t.ph); P.puff = 1 + Math.sin(t.q * 2) * .012;
    P.armL = [-.85, .1]; P.foreL = [-2.5 + s * .06, .2]; P.armR = [.75, .1]; P.foreR = [1.5 + s * .2, .35]; P.club = -.25 + s * .07; P.nod = 1 + Math.sin(t.q * 9) * .012;
    strike(P, t, 'L', [[-2.5, -.2], [-3, -.2]], [[-.4, 1.1], [.1, .9]]); P.club = frames(t.att, [[0, P.club], [.4, .5], [.56, -2.1], [.74, -2.1], [1, P.club]]); return ending(P, t);
  },
  boss1(t) {
    const P = walk(t.ph, { leg: .34, step: .7, arm: .4, out: .55, elbow: .6, wide: .1, sway: .07, twist: .35, lean: .06 }); P.cloud = Math.sin(t.q * .9); P.puff = 1 + Math.sin(t.q * 1.8) * .012;
    if (t.att) for (const [s, m] of [['L', -1], ['R', 1]]) { P['arm' + s] = frames(t.att, [[0, P['arm' + s]], [.35, [m * 1.75, .1]], [.75, [m * 1.8, .1]], [1, P['arm' + s]]]); P['fore' + s] = frames(t.att, [[0, P['fore' + s]], [.35, [m * 2.9, .1]], [.75, [m * 3.05, .1]], [1, P['fore' + s]]]); }
    P.nod = 1 + frames(t.att, [[0, 0], [.35, .06], [.75, .06], [1, 0]]); return ending(P, t);
  },
  boss2(t) {
    const s = Math.sin(t.q * 1.5), u = Math.max(0, Math.sin(t.ph)), v = Math.max(0, -Math.sin(t.ph)), P = { torso: Math.sin(t.ph) * .02, puff: 1 + s * .012, neck: Math.sin(t.q * 1.1) * .1, head: -Math.sin(t.q * 1.1 + .5) * .12, jaw: .15 + .1 * s, armL: [-.12, u * .7], armR: [.12, v * .7], wing: [-.1 + s * .1, 1 + s * .03], tail: Math.sin(t.q * 1.3) * .12, reach: 1, big: 1 };
    if (t.att) { const a = frames(t.att, [[0, 0], [.3, -.6], [.5, 1], [.8, 1], [1, 0]]); P.reach = 1 - .16 * a; P.big = 1 + .16 * a; P.jaw = mix(P.jaw, 1, Math.max(0, a)); P.wing = [P.wing[0] - .35 * Math.abs(a), 1.1]; }
    if (t.hurt) { const w = Math.sin(t.hurt * Math.PI); P.neck += w * .2; P.head += w * .2; P.jaw = Math.max(P.jaw, w * .7); }
    if (t.die) { const w = ease(t.die); P.neck = mix(P.neck, 1.2, w); P.reach = 1 - w * .2; P.wing = [mix(P.wing[0], 1.1, w), 1 - w * .3]; P.puff = 1 - w * .12; } return P;
  },
  mage(t) { // seen from behind: b < 0 is away from us, towards the monsters. cast 0..1, type 0..1
    const s = Math.sin(t.q * 1.5), c = t.cast ?? 0, y = t.type ?? 0;
    return { torso: s * .012 - c * .05, puff: 1 + s * .008, head: -s * .015 + c * .1, twist: 0, lean: 0, armL: mixA([-.4, -.1], [-1.15, -.5], Math.max(c, y * .55)), foreL: mixA([-.12 + s * .04, -.1], [-1.75, -.4], Math.max(c, y * .6)), armR: mixA([.62, 0], [1.9, -.2], c), foreR: mixA([.75 + s * .02, 0], [2.5, -.2], c), staff: .02 + s * .01 + c * .3 + y * .03, skirt: s * .012 + c * .05, skirtW: 1 + s * .012 + c * .06, capeH: 1 + s * .015 + y * .03, capeW: 1 + c * .06, cape: 0 };
  },
};

// the living state of a monster: its own clock stops in ice and slows down in cold and while the book is open
const DIE = 620;
function animate(f) {
  const dt = clamp(now - (f.seen ?? now), 0, 60) / 1000; f.seen = now; f.ph ??= f.seed * 1.7 % TAU; f.q ??= f.seed * 2.3 % 9; const big = f.type === 'boss';
  if (now >= f.frozen && !calmMotion) { const k = (now < f.slow ? .5 : 1) * (G.book ? .15 : 1); f.ph += dt * k * (big ? 2.6 : 5.6); f.q += dt * k; }
  const cyc = big ? (f.q + 1) % 4.4 / 1.25 : f.p > .74 ? f.q % 1.5 / 1.05 : f.q % 6.5 / 1.1; // bosses roar and swing from time to time, the others mostly at the wall
  return { ph: f.ph, q: f.q, seed: f.seed, att: cyc < 1 ? cyc : 0, hurt: now - f.hit < 300 && now >= f.hit ? (now - f.hit) / 300 : 0, die: f.deadAt && now > f.deadAt ? clamp((now - f.deadAt) / DIE, 0, 1) : 0 };
}
const drawBody = (f, t, x, y, h) => POSES[f.sprite] ? drawRig(f.sprite, POSES[f.sprite](t), x, y, h, f.x > W / 2 && !f.type.startsWith('boss')) : drawSoft(f.sprite, x, y, h, f.x > W / 2, t);

/* ---------- soft bodies: one picture that bends ---------- */
let soft = null;
function drawSoft(name, x, y, h, flip, t) {
  const im = IMG[name]; if (!ready(im)) return false; const w = h * im.width / im.height, hurt = Math.sin(t.hurt * Math.PI), die = ease(t.die); cx.save(); cx.translate(x, y); if (flip) cx.scale(-1, 1);
  if (name === 'slime') { // crouch, leap, stretch in the air, splash on landing
    const k = (t.ph / Math.PI % 1 + 1) % 1, up = k < .3 || k > .85 ? 0 : Math.sin((k - .3) / .55 * Math.PI), sq = k < .3 ? -Math.sin(k / .3 * Math.PI) * .22 : k > .85 ? -Math.sin((k - .85) / .15 * Math.PI) * .3 : Math.cos((k - .3) / .55 * Math.PI) ** 2 * .16;
    const v = (1 + sq + Math.sin(t.q * 17) * .015 - hurt * .28) * (1 - die * .85); cx.translate(0, -up * h * .3); cx.transform(1, 0, Math.sin(t.q * 5) * .06 + hurt * .15, 1, 0, 0); cx.scale(1 / Math.sqrt(v) * (1 + die * .3), v); cx.drawImage(im, -w / 2, -h, w, h);
  } else { // a ghost: the lower, the more it waves
    soft ??= document.createElement('canvas'); const m = 40, c = soft.getContext('2d'); if (soft.width !== im.width + m * 2 || soft.height !== im.height) { soft.width = im.width + m * 2; soft.height = im.height; } c.clearRect(0, 0, soft.width, soft.height);
    for (let r = 0; r < im.height; r += 4) { const v = r / im.height; c.drawImage(im, 0, r, im.width, 4, m + Math.sin(t.q * 4 - v * 7) * (3 + 26 * v * v) + Math.sin(t.hurt * 25) * hurt * 10 * (1 - v), r, im.width, 4); }
    const k = h / im.height; cx.rotate(Math.sin(t.q * 1.6) * .06); cx.scale(1 - die * .5, 1 + die * .5 + Math.sin(t.q * 2.3) * .03); cx.drawImage(soft, -soft.width * k / 2, -h, soft.width * k, h);
  }
  cx.restore(); return true;
}
