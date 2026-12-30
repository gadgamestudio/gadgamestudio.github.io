'use strict';
// Google Analytics (GA4 web stream "Runescribe Web") without its script and without a cookie: small batches of events go to the Measurement Protocol.
// Nobody is recognised between visits: the id is new on every load. The game itself remembers the day of the first visit and tells only "this is day 3 of a player", once a day.
// No typed text is sent. Only the sites below send; on localhost ?stats=check asks Google's validator, which records nothing. Events and reports: docs/analytics.md
const STAT = (() => {
  const { site, check, url } = OLD, on = !!site; // the key and the list of sites are in old.js
  const NUMBERS = new Set(['acc', 'cpm', 'stars_n', 'wave_n', 'mistakes', 'load_sec', 'duration_sec', 'play_sec', 'session_sec', 'value', 'fps', 'slow', 'keys', 'clicks', 'touches']); // everything else goes as text: GA shows a dimension sent as a number as "(not set)"
  const MINUTES = [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120], IDLE = 30000, GAP = 60000, now1 = () => performance.now();
  const sid = String(Math.floor(Date.now() / 1000)), cid = `${Math.floor(Math.random() * 2147483647)}.${sid}`; // both live as long as the page
  let queue = [], timer = 0, engaged = 0, seenAt = 0, opened = false, keyed = false, keyAt = -9e9, playMs = 0, tickAt = 0, minute = 0, leftAt = -9e9, errors = 0, fight = null, before = '', keys = 0, clicks = 0, touches = 0, focus = false;
  const failed = new Set();
  const battle = () => { try { return G; } catch (e) { return null; } }, page = () => { try { return tab; } catch (e) { return -1; } }; // the scripts of the game may not be here yet

  function send(name, params = {}) {
    if (!on) return;
    const p = { site, browser: OLD.browser, os: OLD.os, course: S.lang, ui_lang: S.ui, device: matchMedia('(hover:none) and (pointer:coarse)').matches ? 'touch' : 'desktop', session_id: sid }, n = now1();
    for (const k in params) { const v = params[k]; if (v !== undefined && v !== null) p[k] = NUMBERS.has(k) ? Math.round(v * 10) / 10 : String(typeof v === 'boolean' ? +v : v).slice(0, 100); }
    if (!document.hidden) { engaged += n - seenAt; seenAt = n; }
    p.engagement_time_msec = Math.max(1, Math.min(18e5, Math.round(engaged))); engaged = 0;
    queue.push({ name, params: p }); if (queue.length >= 10) flush(); else timer = timer || setTimeout(flush, 3000);
  }
  function flush(leaving) {
    clearTimeout(timer); timer = 0;
    while (queue.length) {
      const body = JSON.stringify({ client_id: cid, events: queue.splice(0, 25) });
      try {
        if (check) { console.log('[stats]', body); fetch(url, { method: 'POST', body }).then(r => r.text()).then(x => console.log('[stats] answer', x.replace(/\s+/g, ' '))).catch(e => console.log('[stats] failed', e)); }
        else if (!(leaving === true && navigator.sendBeacon?.(url, body))) fetch(url, { method: 'POST', body, keepalive: true, mode: 'no-cors', headers: { 'Content-Type': 'text/plain' } }).catch(() => {}); // text/plain needs no preflight
      } catch (e) { /* offline or blocked: these events are gone */ }
    }
  }
  function visit() { // once a day: which day since the first visit it is, and how long the player was away
    const today = dayKey(); if (S.seen === today) return;
    if (!/^\d{4}-\d\d-\d\d$/.test(S.first)) S.first = LANGS.flatMap(l => Object.keys(S[l].days)).sort()[0] || today;
    send('day_open', { day: Math.max(0, dayNo(today) - dayNo(S.first)), gap: S.seen ? dayNo(today) - dayNo(S.seen) : 0, lit: lit() }); S.seen = today; save();
  }
  function tick() { // minutes of real play: a battle on the screen and a key within the last half a minute
    const n = now1(), g = battle(); if (g && !g.paused && g.mode !== 'end' && !document.hidden && n - keyAt < IDLE) playMs += n - tickAt; tickAt = n;
    while (minute < MINUTES.length && playMs >= MINUTES[minute] * 6e4) { const m = MINUTES[minute++]; send('play_time', { minutes: `m${String(m).padStart(3, '0')}`, value: m }); }
  }
  const state = g => !opened ? 'loading' : !g ? ['home', 'map', 'grimoire', 'hall_menu', 'settings', 'progress', 'wardrobe'][page() + 1] : g.mode === 'end' ? 'result' : g.warm ? 'warm_up' : g.tutor ? 'lesson_' + (g.tutor.steps[g.tutor.n] || 'end') : g.mode;
  function leave() {
    const n = now1(); if (n - leftAt < GAP) return; leftAt = n; tick();
    send('app_leave', { state: state(battle()), paused: !!battle()?.paused, focus: focus ? 'had' : 'never', keys, clicks, touches, ...(fight && { kind: fight.kind, level: fight.level, wave: battle()?.wave }), play_sec: playMs / 1000, session_sec: n / 1000 });
  }
  function fail(kind, where) { const id = kind + where; if (failed.has(id) || errors >= 3) return; failed.add(id); errors++; OLD.first = OLD.first || [kind, where]; send('js_error', { kind, where }); }
  const lineOf = e => { const m = /([\w-]+\.js)(?:\?[^:)\s]*)?:(\d+)/.exec(e?.stack || ''); return m ? m[1] + ':' + m[2] : ''; };
  const bySize = (n, step) => Math.round(n / step) * step;
  function tech() { // once a visit: what the game runs on. Rough on purpose: enough to find a weak kind of device, not enough to know a person
    const { gl, gpu } = glInfo(), n = navigator;
    send('tech', { gl, gpu, hw: `${n.hardwareConcurrency || '?'} cores ${n.deviceMemory || '?'} gb`, window: `${bySize(innerWidth, 100)}x${bySize(innerHeight, 100)}@${bySize(devicePixelRatio || 1, .5)}`, focus: document.hasFocus?.() === false ? 'no' : 'yes' });
  }
  if (on) {
    seenAt = document.hidden ? 0 : now1(); send('load_start'); visit();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { engaged += now1() - seenAt; leave(); flush(true); } else { seenAt = now1(); visit(); } });
    addEventListener('pagehide', () => { leave(); flush(true); });
    for (const e of OLD.errors) fail(...e); OLD.errors = null; focus = document.hasFocus?.() === true;
    addEventListener('focus', () => { focus = true; });
    addEventListener('error', e => fail(e.message || 'error', e.filename ? `${e.filename.split('/').pop()}:${e.lineno}` : ''));
    addEventListener('unhandledrejection', e => fail(String(e.reason?.message ?? e.reason), 'promise'));
    addEventListener('keydown', () => { keys++; focus = true; keyAt = now1(); if (!keyed && battle()) { keyed = true; send('first_key', { state: state(battle()), value: now1() / 1000 }); } }, true);
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.pointerType === 'pen') touches++; else clicks++; focus = true; keyAt = now1(); }, true); // the drawn keyboard can be played with a mouse or a finger
    setInterval(tick, 1000);
  }
  const kindOfRun = g => g.rise ? 'first_run' : g.trial ? 'trial' : g.endless ? 'siege' : g.hall ? 'hall' : g.all ? 'all_letters' : 'lesson';
  const end = (g, result, more) => { if (!fight) return; const f = fight; fight = null; send('battle_end', { kind: f.kind, level: f.level, daily: f.daily, result, wave: g.wave, wave_n: g.wave, acc: acc() * 100, cpm: cpm() || undefined, mistakes: g.err, duration_sec: (now1() - f.at) / 1000, ...more }); };
  return {
    on, send,
    opened() { if (on && !opened) { opened = true; if (fight) fight.at = now1(); send('game_open', { load_sec: now1() / 1000 }); tech(); } }, // the loading screen is gone
    start(g) { // a new battle; the one that was left for it is over
      if (!on) return; const kind = kindOfRun(g), level = g.i >= 0 && !g.all ? g.i + 1 : undefined, id = kind + level;
      fight = { kind, level, daily: !!g.daily, at: now1() }; send('battle_start', { kind, level, daily: fight.daily, again: id === before }); before = id;
    },
    fail: e => { if (on) fail(String(e?.message ?? e), lineOf(e)); }, // an error the game has caught and survived
    end, quit: g => { if (on && g && g.mode !== 'end') end(g, 'quit'); },
  };
})();
