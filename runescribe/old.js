// The first script of the page, in the oldest JavaScript on purpose: it must work where the others cannot even be read (they need Chrome 80, Firefox 74, Safari 14).
// It adds what older browsers lack, names the browser for the analytics, and if the game did not start, says so on the page and reports it.
var OLD = (function () {
  'use strict';
  var STAT_KEY = { id: 'G-X70ZQ0D4S7', secret: 'YX8ufs-ZTMy1j7SSXHyUhw' }; // both ship with the page; an empty one switches the analytics off
  var SITES = { crazygames: /(^|\.)crazygames\.(com|[a-z]{2}|com?\.[a-z]{2})$/, itch: /(^|\.)(itch\.zone|itch\.io|hwcdn\.net)$/, github: /^gadgamestudio\.github\.io$/ };
  var SORRY = {
    en: 'The game could not start. Please reload the page or update your browser.', uk: 'Гра не запустилася. Перезавантажте сторінку або оновіть браузер.', ru: 'Игра не запустилась. Перезагрузите страницу или обновите браузер.',
    de: 'Das Spiel konnte nicht starten. Bitte lade die Seite neu oder aktualisiere den Browser.', fr: 'Le jeu n’a pas pu démarrer. Rechargez la page ou mettez à jour le navigateur.',
    es: 'El juego no pudo iniciarse. Recarga la página o actualiza el navegador.', it: 'Il gioco non è partito. Ricarica la pagina o aggiorna il browser.'
  };
  var place = typeof location === 'undefined' ? null : location, host = place && place.hostname || '', site = '', k;
  var check = /^(localhost|127\.0\.0\.1)$/.test(host) && /[?&]stats=check(&|$)/.test(place.search || '');
  for (k in SITES) if (SITES[k].test(host)) site = k;
  if (check) site = 'check'; if (!check && !(STAT_KEY.id && STAT_KEY.secret)) site = '';
  var url = 'https://www.google-analytics.com/' + (check ? 'debug/' : '') + 'mp/collect?measurement_id=' + STAT_KEY.id + '&api_secret=' + (STAT_KEY.secret || 'check');

  /* ---------- what older browsers lack ---------- */
  function at(i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; } // Chrome 92
  [Array, String].forEach(function (c) { if (!c.prototype.at) Object.defineProperty(c.prototype, 'at', { value: at, writable: true, configurable: true }); });
  function roundRect(x, y, w, h, r) { // Chrome 99, Safari 16, Firefox 112; one radius for all corners is all the game needs
    r = Math.max(0, Math.min(+r || 0, w / 2, h / 2)); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
  }
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = roundRect;

  /* ---------- which browser it is: the name, the main version and the system, nothing finer ---------- */
  function browser(ua) {
    var list = [['edge', /Edg(?:e|A|iOS)?\/(\d+)/], ['opera', /OPR\/(\d+)/], ['samsung', /SamsungBrowser\/(\d+)/], ['firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['chrome', /(?:Chrome|CriOS)\/(\d+)/], ['safari', /Version\/(\d+).*Safari/]];
    for (var i = 0; i < list.length; i++) { var m = list[i][1].exec(ua); if (m) return list[i][0] + ' ' + m[1]; } return 'other';
  }
  function os(ua) { return /CrOS/.test(ua) ? 'chromeos' : /Android/.test(ua) ? 'android' : /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : 'other'; }
  var ua = navigator.userAgent || '', me = { site: site, check: check, url: url, browser: browser(ua), os: os(ua), errors: [], browserOf: browser, osOf: os, roundRect: roundRect, SORRY: SORRY };

  /* ---------- rows without gaps (Chrome 80-83, Safari 14.0): style.css gives them margins ---------- */
  if (typeof document !== 'undefined' && document.body && document.body.appendChild) {
    var probe = document.createElement('div'); probe.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
    probe.appendChild(document.createElement('div')); probe.appendChild(document.createElement('div')); document.body.appendChild(probe);
    if (probe.scrollHeight === 0) document.documentElement.className += ' nogap'; document.body.removeChild(probe);
  }

  /* ---------- the game did not start ---------- */
  function file(s) { return String(s || '').split(/[?#]/)[0].split('/').pop(); }
  if (typeof document === 'undefined' || !window.addEventListener) return me;
  function note(v) { try { var was = sessionStorage.getItem('klyaksopad-retry'); if (v) sessionStorage.setItem('klyaksopad-retry', v); else sessionStorage.removeItem('klyaksopad-retry'); return v ? sessionStorage.getItem('klyaksopad-retry') === v : was; } catch (err) { return null; } }
  var again = note(''); if (again) me.errors.push(['not loaded, second try', again]); // the page has reloaded itself: tell the analytics
  window.addEventListener('error', function (e) { // stats.js takes these over as soon as it runs
    var el = e.target, bad = el && el.tagName === 'SCRIPT' ? ['not loaded', file(el.src)] : e.message ? [e.message, file(e.filename) + ':' + e.lineno] : null;
    if (bad && bad[0] === 'not loaded') me.lost = bad[1];
    if (bad) { me.first = me.first || bad; if (me.errors && me.errors.length < 5) me.errors.push(bad); }
  }, true);
  window.addEventListener('load', function () {
    if (window.klyaksopad) return; // game.js sets it in its last line
    if (!again && me.lost && note(me.lost)) { place.reload(); return; } // a script was lost on a bad line: one more try, only one
    var box = document.querySelector('#load'), text = SORRY[String(navigator.language || 'en').slice(0, 2)] || SORRY.en;
    if (box) { box.hidden = false; box.className = ''; box.querySelector('small').textContent = text; box.querySelector('i').style.display = 'none'; }
    if (!site) return; var bad = me.first || ['unknown', ''], now = Math.floor(Date.now() / 1000);
    var body = JSON.stringify({ client_id: Math.floor(Math.random() * 2147483647) + '.' + now, events: [{ name: 'boot_fail', params: { site: site, browser: me.browser, os: me.os, kind: String(bad[0]).slice(0, 100), where: String(bad[1]).slice(0, 100), session_id: String(now), engagement_time_msec: 1 } }] });
    try { if (check) console.log('[stats]', body); var x = new XMLHttpRequest(); x.open('POST', url); x.setRequestHeader('Content-Type', 'text/plain'); x.send(body); } catch (err) { /* offline */ }
  });
  return me;
})();
