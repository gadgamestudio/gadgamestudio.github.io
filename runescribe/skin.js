'use strict';
// Monsters drawn whole (skins.js, made by tools/art/skin.py) and bent by bones: every knot of the grid follows several bones at once, so shoulders and elbows have no seams.
// The grid is drawn with WebGL into a small canvas and copied to the field. Without WebGL the figure is one stiff picture that leans and squashes.
// Angles: a in the picture plane (0 hangs down, + turns to the right of the picture), b towards the viewer: such a limb gets shorter, bigger and lower.
// leg: how long the legs are against the picture (we look from above); back, front: pieces of the old sheets (capes, wings, weapons) in pixels of the figure
const BODY = {
  goblin: { leg: .78, back: [['cape', 'neck', 0, 26, 250, .5, .06, P => P.cape]] },
  skeleton: { leg: .8, back: [['cape', 'neck', 0, 30, 285, .5, .06, P => P.cape]], front: [['shield', 'handR', 2, -10, 150, .5, .5, P => P.shield]] },
  golem: { leg: .95 },
  imp: { leg: .82, fly: 60, back: [['wing', 'spine', 14, 10, 275, .05, .56, P => P.wing, 1], ['wing', 'spine', -14, 10, 275, .05, .56, P => P.wing, -1], ['tail', 'seat', 6, -10, 92, .2, .05, P => P.tail]] },
  boss0: { leg: .92, back: [['cape', 'neck', 0, 34, 425, .5, .05, P => P.cape]], held: [['club', 'handL', 0, 0, 172, .5, .86, P => P.club]] },
  boss1: { leg: .94, back: [['cloud0', 'waist', -120, -10, 330, .5, .5, P => 0], ['cloud1', 'waist', 120, 40, 380, .5, .5, P => 0]] },
};
const BONE = ['hips', 'torso', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const dirOf = (p, q) => Math.atan2(q[0] - p[0], q[1] - p[1]), apart = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
function bone(p, q, from, to, sx, sy) { // the picture around p goes to q, the direction from becomes the direction to; sy stretches along the bone, sx across it
  const c0 = Math.cos(from), s0 = Math.sin(from), c1 = Math.cos(to), s1 = Math.sin(to), a = c1 * sx * c0 + s1 * sy * s0, c = -c1 * sx * s0 + s1 * sy * c0, b = -s1 * sx * c0 + c1 * sy * s0, d = s1 * sx * s0 + c1 * sy * c0;
  return [a, b, c, d, q[0] - a * p[0] - c * p[1], q[1] - b * p[0] - d * p[1]];
}
const place = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
function bend(name, P) { // pose -> a matrix for every bone and the points where things are held; x = 0 is the middle, feet stand on y = 0
  const S = SKINS[name], B = BODY[name], H = S.h, near = z => clamp(1 + z / H * .42, .82, 1.3), M = {}, at = {}, mid = [(S.legL[0][0] + S.legR[0][0]) / 2, S.legL[0][1]], lean = P.lean ?? 0, puff = P.puff ?? 1;
  M.hips = bone(mid, [(P.dx ?? 0) * H, 0], 0, -(P.hips ?? 0), 1, 1);
  M.torso = bone(S.waist, place(M.hips, S.waist), 0, -(P.torso ?? 0), puff * (1 + Math.sin(lean) * .08), Math.cos(lean) * (1 + (puff - 1) * .5));
  const neck = place(M.torso, S.neck); M.head = bone(S.neck, neck, 0, -(P.head ?? 0), 1 + Math.sin(lean) * .1, (1 + Math.sin(lean) * .1) * (P.nod ?? 1));
  const limb = (n, j, p, z, [a, b], k = 1) => { // one bone of a limb; returns where it ends
    const L = apart(j[0], j[1]) * k, x = Math.sin(a) * Math.cos(b) * L, y = Math.cos(a) * Math.cos(b) * L + Math.sin(b) * L * TILT, z1 = z + Math.sin(b) * L, w = near((z + z1) / 2), to = Math.hypot(x, y) < L * .12 ? a : Math.atan2(x, y);
    M[n] = bone(j[0], p, dirOf(j[0], j[1]), to, w, Math.max(w * .5 * k, Math.hypot(x, y) / apart(j[0], j[1]))); return [[p[0] + x, p[1] + y], z1, to];
  };
  for (const s of ['L', 'R']) {
    const J = S['arm' + s], m = s === 'L' ? -1 : 1, tw = (P.twist ?? 0) * m * apart(J[0], S.neck), p0 = place(M.torso, J[0]), sh = [p0[0] - Math.abs(tw) * .12 * m, p0[1] + tw * TILT * .6];
    const [e, z1] = limb('arm' + s, J, sh, tw, P['arm' + s]), [w, z2, dir] = limb('fore' + s, J.slice(1), e, z1, P['fore' + s]), k = near(z2), rest = dirOf(J[1], J[2]), own = dirOf(J[2], J[3]), to = dir + (own - rest) * .5 + (P['hand' + s] ?? 0);
    M['hand' + s] = bone(J[2], w, own, to, k, k); const grip = Math.min(apart(J[2], J[3]), H * .075) * k; at['hand' + s] = [w[0] + Math.sin(to) * grip, w[1] + Math.cos(to) * grip, k];
    const G = S['leg' + s], hp = place(M.hips, G[0]), [kn, y1] = limb('thigh' + s, G, hp, 0, P['thigh' + s], B.leg), [an, y2] = limb('shin' + s, G.slice(1), kn, y1, P['shin' + s], B.leg), fk = near(y2); M['foot' + s] = bone(G[2], an, 0, -(P['foot' + s] ?? 0), fk, fk); at['sole' + s] = an[1] + (H - G[2][1]) * fk;
  }
  at.neck = [...neck, 1]; at.spine = [...place(M.torso, [S.waist[0], mix(S.neck[1], S.waist[1], .3)]), 1]; at.waist = [...place(M.torso, S.waist), 1]; at.seat = [...place(M.hips, [mid[0], mid[1]]), 1];
  const low = B.fly ? (H - mid[1]) * B.leg + B.fly : Math.max(at.soleL, at.soleR); for (const n in M) M[n][5] -= low; for (const n in at) if (at[n].length) at[n][1] -= low;
  return { M, at };
}
const bodyH = name => { const S = SKINS[name]; return S.h - (S.h - S.legL[0][1]) * (1 - BODY[name].leg); }; // height of the standing figure

/* ---------- WebGL ---------- */
let GX, lost = 0; // undefined: not tried yet, null: there is none
function startGL() { try { return openGL(); } catch (e) { STAT.fail(e); return null; } } // old drivers throw where they should return nothing
const glInfo = () => { if (GX === undefined) GX = startGL(); return { gl: !GX ? 'none' : GX.two ? 'webgl2' : 'webgl1', gpu: GX ? GX.gpu : 'none' }; };
function gpuOf(gl) { // only the family of the video card; "soft": there is none, the processor draws
  const x = gl.getExtension('WEBGL_debug_renderer_info'), s = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  const m = /swiftshader|llvmpipe|software|basic render|(intel|nvidia|geforce|amd|radeon|apple|mali|adreno|powervr)/i.exec(s); return !m ? 'other' : !m[1] ? 'soft' : { geforce: 'nvidia', radeon: 'amd' }[m[1].toLowerCase()] || m[1].toLowerCase();
}
function openGL() {
  const c = document.createElement('canvas'), o = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }; let two = true, gl = c.getContext('webgl2', o); if (!gl) { two = false; gl = c.getContext('webgl', o); } if (!gl || !gl.createShader) return null;
  const sh = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); return q; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec4 n;attribute vec4 w;uniform vec3 m[30];uniform vec4 box;uniform vec2 size;varying vec2 t;void main(){vec3 q=vec3(p,1.);vec2 r=vec2(0.);for(int i=0;i<4;i++){int k=int(n[i]+.5);r+=w[i]*vec2(dot(m[k*2],q),dot(m[k*2+1],q));}t=p/size;gl_Position=vec4((r.x-box.x)/box.z*2.-1.,1.-(r.y-box.y)/box.w*2.,0.,1.);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 t;uniform sampler2D s;void main(){gl_FragColor=t.x<0.||t.y<0.||t.x>1.||t.y>1.?vec4(0.):texture2D(s,t);}'));
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('shader: ' + (gl.getProgramInfoLog(pr) || '').slice(0, 70)); gl.useProgram(pr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0);
  c.addEventListener('webglcontextlost', () => { GX = null; STAT.fail(new Error('webgl context lost')); if (++lost < 3) setTimeout(() => { GX = undefined; }, 1500); }); // stiff figures for a moment, then a new context c.width = c.height = 512;
  const u = n => gl.getUniformLocation(pr, n), a = n => gl.getAttribLocation(pr, n); return { gl, c, two, gpu: gpuOf(gl), u: { m: u('m'), box: u('box'), size: u('size') }, a: { p: a('p'), n: a('n'), w: a('w') }, sets: {} };
}
function upload(name) { // the picture and the grid of one figure
  const { gl, two, sets } = GX, S = SKINS[name], v = new Float32Array(S.v.length * 10); S.v.forEach((k, i) => { v[i * 10] = k[0] * S.step; v[i * 10 + 1] = k[1] * S.step; for (let j = 0; j * 2 + 2 < k.length; j++) { v[i * 10 + 2 + j] = k[j * 2 + 2]; v[i * 10 + 6 + j] = k[j * 2 + 3] / 60; } });
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(S.q.flatMap(([a, b, c, d]) => [a, b, c, b, d, c])), gl.STATIC_DRAW);
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); let im = IMG['body_' + name];
  if (!two) { const b = document.createElement('canvas'); b.width = b.height = 512; b.getContext('2d').drawImage(im, 0, 0, 512, 512); im = b; } // WebGL 1 makes smaller copies only of pictures with such sides, without them a small monster flickers
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
  return sets[name] = { vb, ib, tx, n: S.q.length * 6 };
}
function paintSkin(name, M, box, px, from = 0) { // draws the figure (its cells from the number from on) into the small canvas
  const { gl, c, u, a, sets } = GX, S = SKINS[name], t = sets[name] || upload(name), w = Math.max(1, Math.ceil(box[2] * px)), h = Math.max(1, Math.ceil(box[3] * px)); if (c.width < w + 2 || c.height < h + 2) { c.width = Math.max(c.width, w + 2); c.height = Math.max(c.height, h + 2); }
  gl.viewport(0, c.height - h, w, h); gl.scissor(0, c.height - h - 2, w + 2, h + 2); /* wider: leftovers of a bigger monster would shine through at the edge */ gl.clear(gl.COLOR_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, t.tx); gl.bindBuffer(gl.ARRAY_BUFFER, t.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, t.ib);
  for (const [k, n, o] of [['p', 2, 0], ['n', 4, 8], ['w', 4, 24]]) { gl.enableVertexAttribArray(a[k]); gl.vertexAttribPointer(a[k], n, gl.FLOAT, false, 40, o); }
  const m = new Float32Array(90); BONE.forEach((n, i) => { const q = M[n]; m.set([q[0], q[2], q[4], q[1], q[3], q[5]], i * 6); }); gl.uniform3fv(u.m, m); gl.uniform4f(u.box, ...box); gl.uniform2f(u.size, S.w, S.h); gl.drawElements(gl.TRIANGLES, t.n - from * 6, gl.UNSIGNED_SHORT, from * 12);
  if (!t.seen) { const d = new Uint8Array(w * h * 4); gl.readPixels(0, c.height - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); if (!d.some(v => v)) throw new Error('webgl draws nothing: ' + gl.getError()); t.seen = true; } // an old driver may fail silently: the first picture of every figure is checked
  return [c, w, h];
}
function drawSkin(name, P, x, y, h, flip, c = cx) { // false while the picture is not loaded
  const im = IMG['body_' + name]; if (!ready(im)) return false; const S = SKINS[name], B = BODY[name], s = h / bodyH(name), { M, at } = bend(name, P), old = IMG['rig_' + name], R = RIGS[name];
  if (GX === undefined) GX = startGL();
  const thing = ([n, where, dx, dy, w, u, v, turn, side = 1]) => { // a cape, a wing, a weapon
    if (!ready(old)) return; const r = R[n], p = at[where], a = turn(P), t = Array.isArray(a) ? a : [a, 1], k = w / r[2] * (p[2] ?? 1); c.save(); c.translate(p[0] + dx, p[1] + dy); c.rotate((t[0] ?? 0) * side); c.scale(k * side * t[1], k); c.drawImage(old, r[0], r[1], r[2], r[3], -r[2] * u, -r[3] * v, r[2], r[3]); c.restore();
  };
  c.save(); c.translate(x, y); c.scale(flip ? -s : s, s); if (P.fall) c.rotate(P.fall); B.back?.forEach(thing);
  let done = false;
  if (GX) try {
    const box = [-S.h, -S.h * 1.32, S.h * 2, S.h * 1.44], put = from => { const [g, w, q] = paintSkin(name, M, box, s * DPR, from); c.drawImage(g, 0, 0, w, q, box[0], box[1], w / (s * DPR), q / (s * DPR)); };
    put(0); if (B.held) { B.held.forEach(thing); put(S.fists); } done = true;
  } catch (e) { GX = null; STAT.fail(e); }
  if (!done) { c.save(); c.rotate(P.torso ?? 0); c.drawImage(im, -S.w / 2, -bodyH(name), S.w, bodyH(name)); c.restore(); }
  B.front?.forEach(thing); c.restore(); return true;
}

/* ---------- poses ---------- */
function stride(ph, o) { // a walk seen from the front: the weight goes over the standing leg, the other one lifts its knee; hips and shoulders turn against each other
  const s = Math.sin(ph), c = Math.cos(ph), P = {};
  for (const [n, sw, up, m] of [['L', s, Math.max(0, c), -1], ['R', -s, Math.max(0, -c), 1]]) {
    P['thigh' + n] = [m * o.wide, sw * o.leg + up * o.step * .7]; P['shin' + n] = [m * o.wide * .4, sw * o.leg * .6 - up * o.step]; P['foot' + n] = -m * up * .06;
    P['arm' + n] = [m * (o.out + .05 * c * m), -sw * o.arm]; P['fore' + n] = [m * o.fore, -sw * o.arm + o.elbow]; P['hand' + n] = 0;
  }
  P.dx = c * o.sway * .3; P.hips = -c * o.sway * .5; P.torso = c * o.sway * .8; P.head = -c * o.sway * .5 + (o.nod ?? 0) * s; P.twist = -s * o.twist; P.lean = o.lean; P.nod = 1 + Math.cos(ph * 2) * .012; P.cape = Math.sin(ph - .7) * .06; return P;
}
const flinch = (P, k) => { if (!k) return P; const w = Math.sin(k * Math.PI); P.lean = P.lean - w * .3; P.head += w * .16; P.torso -= w * .08; P.nod = 1 - w * .06; for (const [s, m] of [['L', -1], ['R', 1]]) { P['arm' + s] = mixA(P['arm' + s], [m * 1.15, .2], w * .6); P['fore' + s] = mixA(P['fore' + s], [m * 1.5, .4], w * .5); } return P; };
const topple = (P, k, side) => { // the knees give way, then the whole figure falls over
  if (!k) return P; const w = ease(k); P.fall = w * w * 1.35 * side; P.lean = mix(P.lean, .3, w); P.head += w * .35 * side; for (const [s, m] of [['L', -1], ['R', 1]]) { P['arm' + s] = mixA(P['arm' + s], [m * 1.5, .1], w); P['fore' + s] = mixA(P['fore' + s], [m * 1.9, .1], w); P['thigh' + s] = mixA(P['thigh' + s], [m * .3, .5], w); P['shin' + s] = mixA(P['shin' + s], [m * .1, -.6], w); } return P;
};
const outcome = (P, t) => topple(flinch(P, t.hurt), t.die, t.seed % 2 < 1 ? 1 : -1);
const swing = (P, t, s, up, down) => { // winds up over the shoulder and comes down at the viewer, the body goes with the blow. up, down: [arm, forearm, turn of the hand]
  if (!t.att) return; const m = s === 'L' ? 1 : -1, key = (now, a, b) => frames(t.att, [[0, now], [.38, a], [.54, b], [.74, b], [1, now]]);
  P['arm' + s] = key(P['arm' + s], up[0], down[0]); P['fore' + s] = key(P['fore' + s], up[1], down[1]); P['hand' + s] = key(P['hand' + s], up[2] ?? 0, down[2] ?? 0);
  P.lean = key(P.lean, P.lean - .2, P.lean + .3); P.twist = key(P.twist, .5 * m, -.6 * m); P.torso = key(P.torso, .1 * m, -.12 * m); P.head = key(P.head, -.06 * m, .05 * m);
};
const LIVE = {
  goblin(t) {
    const P = stride(t.ph, { leg: .42, step: .95, arm: .4, out: .5, fore: .42, elbow: .55, wide: .08, sway: .1, twist: .5, lean: .16 }), s = Math.sin(t.ph); P.armL = [-.6, .1 + s * .25]; P.foreL = [-.95 + s * .1, .5]; P.handL = -.35; // the knife is held ready
    swing(P, t, 'L', [[-1.75, 0], [-2.75, 0], -.2], [[-.45, .75], [.05, .8], .2]); return outcome(P, t);
  },
  skeleton(t) {
    const P = stride(t.ph, { leg: .4, step: .9, arm: .35, out: .5, fore: .5, elbow: .4, wide: .06, sway: .08, twist: .4, lean: .08, nod: .04 }), s = Math.sin(t.ph); P.armL = [-.66, s * .2]; P.foreL = [-.95 + s * .1, .3]; P.armR = [.5, .2]; P.foreR = [.1, .75]; P.shield = s * .1;
    swing(P, t, 'L', [[-1.7, 0], [-2.7, 0], -.1], [[-.45, .7], [.05, .75], .2]); return outcome(P, t);
  },
  golem(t) {
    const P = stride(t.ph, { leg: .3, step: .6, arm: .35, out: .48, fore: .26, elbow: .3, wide: .08, sway: .11, twist: .5, lean: .1 }); swing(P, t, 'R', [[1.65, 0], [2.6, .1]], [[.5, .7], [.1, .75]]); return outcome(P, t);
  },
  imp(t) {
    const f = Math.sin(t.q * 13), s = Math.sin(t.q * 3), P = { dx: s * .02, hips: s * .05, torso: -s * .07, lean: .08, head: s * .05, twist: s * .3, nod: 1, armL: [-.62, .1 - s * .15], foreL: [-1.3 + s * .15, .45], handL: -.2, armR: [.6, s * .2], foreR: [.8 + s * .2, .5], handR: 0, thighL: [-.22, .4 + s * .2], shinL: [-.02, -.55 + s * .2], footL: .1, thighR: [.22, .4 - s * .2], shinR: [.02, -.55 - s * .2], footR: -.1, wing: [-.55 + f * .45, 1 - Math.abs(f) * .12], tail: Math.sin(t.q * 4) * .25 };
    swing(P, t, 'L', [[-1.7, 0], [-2.7, 0]], [[-.5, .75], [.1, .8]]); if (t.die) P.wing = [mix(P.wing[0], .9, t.die), mix(P.wing[1], .5, t.die)]; return outcome(P, t);
  },
  boss0(t) {
    const P = stride(t.ph, { leg: .24, step: .5, arm: .2, out: .62, fore: .8, elbow: .35, wide: .1, sway: .08, twist: .3, lean: .04 }), s = Math.sin(t.ph); P.puff = 1 + Math.sin(t.q * 2) * .012; P.armL = [-.95, .1]; P.foreL = [-1.9 + s * .05, .2]; P.club = -.42 + s * .06; P.armR = [.75, .1]; P.foreR = [1.05 + s * .15, .3]; P.nod = 1 + Math.sin(t.q * 9) * .012; // he laughs
    swing(P, t, 'L', [[-1.6, 0], [-2.6, 0]], [[-.6, .6], [-.1, .7]]); P.club = frames(t.att, [[0, P.club], [.38, .35], [.54, -2.2], [.74, -2.2], [1, P.club]]); return outcome(P, t);
  },
  boss1(t) {
    const P = stride(t.ph, { leg: .24, step: .5, arm: .3, out: .52, fore: .5, elbow: .4, wide: .08, sway: .07, twist: .35, lean: .05 }); P.puff = 1 + Math.sin(t.q * 1.8) * .012;
    if (t.att) { const key = (a, b) => frames(t.att, [[0, a], [.35, b], [.75, b], [1, a]]); for (const [s, m] of [['L', -1], ['R', 1]]) { P['arm' + s] = key(P['arm' + s], [m * 1.5, .1]); P['fore' + s] = key(P['fore' + s], [m * 2.65, .1]); } P.lean = key(P.lean, -.12); P.nod = key(P.nod, 1.05); } return outcome(P, t); // calls the thunder with both fists
  },
};
