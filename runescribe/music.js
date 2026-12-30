// Music: which track plays now, smooth changes between tracks, a muffled sound while the time stands still.
// The files are made by tools/music/compose.py: [a bit of the end][the loop][a bit of the start], so the loop has no seam.
const SONGS = { menu: 96 * 60 / 104, field0: 144 * 60 / 160, field1: 96 * 60 / 132, field2: 96 * 60 / 108, boss: 96 * 60 / 150 }; // length of the loop, s
let volAt = -9e9; // when the slider was last moved: the real volume is heard then, even on pause
let bus = null, songNow = '';
const songs = {}; // name: { buf, src, gain, off }
function songFor() {
  if (!G || G.hall || G.mode === 'end') return 'menu';
  return G.foes.some(f => f.type === 'boss') ? 'boss' : 'field' + G.chapter;
}
function loadSong(name) {
  const s = songs[name] = songs[name] || {}; if (s.buf || s.wait) return s;
  s.wait = true;
  fetch(`music/${name}.mp3`).then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then(b => { s.buf = b; }).catch(() => setTimeout(() => { s.wait = false; }, 15000)); // no music is not a reason to stop the game
  return s;
}
function playSong(name) { // true when it is really playing
  const s = loadSong(name), n = ac.currentTime; if (!s.buf) return false;
  if (!s.src) {
    s.gain = ac.createGain(); s.gain.gain.value = 0; s.gain.connect(bus.filter);
    s.src = ac.createBufferSource(); Object.assign(s.src, { buffer: s.buf, loop: true, loopStart: .15, loopEnd: .15 + SONGS[name] }); s.src.connect(s.gain); s.src.start(0, .25);
  }
  s.off = 0; s.gain.gain.cancelScheduledValues(n); s.gain.gain.setTargetAtTime(1, n, name === 'boss' ? .12 : .5); return true;
}
function music() { // called every frame
  if (!ac || ac.state !== 'running') return;
  const n = ac.currentTime, vol = S.vol / 125, hear = performance.now() - volAt < 2500;
  if (!bus) { if (!vol) return; bus = { gain: ac.createGain(), filter: ac.createBiquadFilter() }; bus.filter.type = 'lowpass'; bus.filter.frequency.value = 18000; bus.gain.gain.value = 0; bus.filter.connect(bus.gain).connect(ac.destination); }
  const quiet = !hear && G && (G.paused || G.book || G.mode === 'perk' || G.mode === 'drill'), level = vol * (G?.paused && !hear ? .5 : G?.hall ? .6 : 1), tone = quiet ? 650 : 18000;
  if (bus.level !== level) { bus.level = level; bus.gain.gain.setTargetAtTime(level, n, .2); }
  if (bus.tone !== tone) { bus.tone = tone; bus.filter.frequency.setTargetAtTime(tone, n, .12); }
  if (vol) { const want = songFor(); if ((want !== songNow || songs[want]?.off) && playSong(want)) songNow = want; if (G && !G.hall) loadSong('boss'); }
  for (const k in songs) { // the others fade out and stop
    const s = songs[k]; if (!s.src || (k === songNow && vol)) continue;
    if (!s.off) { s.off = n + 2.5; s.gain.gain.cancelScheduledValues(n); s.gain.gain.setTargetAtTime(0, n, .45); } else if (n > s.off) { s.src.stop(); s.src = null; if (k === songNow) songNow = ''; }
  }
}
// browsers allow sound only after a click or a key
const wakeSound = () => { if (!S.sfx && !S.vol) return; try { ac = ac || (new (window.AudioContext || window.webkitAudioContext)()); if (ac.state === 'suspended' && !document.hidden) ac.resume(); } catch (e) { /* no audio available */ } };
for (const k of ['pointerdown', 'keydown']) addEventListener(k, wakeSound, true);
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
