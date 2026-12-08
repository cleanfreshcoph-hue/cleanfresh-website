/* Christmas music: starts on the visitor's first tap or click (browsers block sound before that),
   loops quietly, and a small round button pauses or plays it. Remembers pause and position between pages.
   Runs only in the Christmas season (late October to Dec 25, Manila time). */
(function () {
  var m = new Date(Date.now() + 8 * 3600 * 1000);
  var y = m.getUTCFullYear(), today = Date.UTC(y, m.getUTCMonth(), m.getUTCDate());
  var days = Math.round((Date.UTC(y, 11, 25) - today) / 86400000);
  if (days < 0 || days > 60) return;

  var store = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
                set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  var VOL = 0.25; /* soft background level, same on every device */
  var audio = new Audio('assets/audio/christmas.mp3');
  audio.loop = true; audio.preload = 'none'; audio.volume = 0;

  var css = document.createElement('style');
  css.textContent =
    '.cfc-music{position:fixed;left:max(16px,env(safe-area-inset-left,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:70;' +
    'width:52px;height:52px;border-radius:50%;border:2px solid #FFD639;background:#0A1236;color:#FFD639;display:flex;align-items:center;justify-content:center;' +
    'cursor:pointer;box-shadow:0 6px 18px rgba(10,18,54,0.35);transition:bottom .25s ease,transform .15s ease;padding:0;}' +
    '.cfc-music:hover{transform:scale(1.06);}' +
    '.cfc-music:focus-visible{outline:3px solid #FFD639;outline-offset:3px;}' +
    '.cfc-music svg{width:22px;height:22px;fill:currentColor;}' +
    '.cfc-music .bars{display:flex;align-items:flex-end;gap:3px;height:18px;}' +
    '.cfc-music .bars i{display:block;width:4px;background:#FFD639;border-radius:2px;animation:cfc-eq 0.9s ease-in-out infinite alternate;}' +
    '.cfc-music .bars i:nth-child(2){animation-delay:-0.3s;} .cfc-music .bars i:nth-child(3){animation-delay:-0.6s;}' +
    '@keyframes cfc-eq{from{height:5px;}to{height:18px;}}' +
    '.cfc-music.playing{animation:cfc-ring 2.4s ease-out infinite;}' +
    '@keyframes cfc-ring{0%{box-shadow:0 0 0 0 rgba(255,214,57,0.45),0 6px 18px rgba(10,18,54,0.35);}100%{box-shadow:0 0 0 14px rgba(255,214,57,0),0 6px 18px rgba(10,18,54,0.35);}}' +
    '.cfc-music.lifted{bottom:calc(84px + env(safe-area-inset-bottom,0px));}' +
    '@media (prefers-reduced-motion:reduce){.cfc-music,.cfc-music .bars i{animation:none!important;transition:none;}}';
  document.head.appendChild(css);

  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'cfc-music';
  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v10.6A4 4 0 1 0 11 17V8h6V3H9z"/></svg>';
  var ICON_PLAYING = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>';
  function render(on) {
    btn.innerHTML = on ? ICON_PLAYING : ICON_PLAY;
    btn.classList.toggle('playing', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? 'Pause Christmas music' : 'Play Christmas music');
    btn.title = on ? 'Pause music' : 'Play music';
  }

  /* Volume: iPhone Safari ignores audio.volume, so route the sound through a Web Audio gain node,
     which every current browser (iPhone included) respects. Falls back to audio.volume if that fails. */
  var actx = null, gain = null;
  function setupGain() {
    if (actx || gain === false) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { gain = false; return; }
    try {
      actx = new AC();
      var src = actx.createMediaElementSource(audio);
      gain = actx.createGain(); gain.gain.value = 0;
      src.connect(gain); gain.connect(actx.destination);
      audio.volume = 1;
    } catch (e) { actx = null; gain = false; }
  }
  var fadeT = null;
  function fadeIn() {
    clearInterval(fadeT);
    if (gain) {
      if (actx.state === 'suspended' && actx.resume) actx.resume();
      try { gain.gain.cancelScheduledValues(actx.currentTime); gain.gain.setValueAtTime(gain.gain.value, actx.currentTime); gain.gain.linearRampToValueAtTime(VOL, actx.currentTime + 1.2); }
      catch (e) { gain.gain.value = VOL; }
      return;
    }
    var ticks = 0;
    fadeT = setInterval(function () {
      ticks++;
      var next = Math.min(VOL, audio.volume + 0.03);
      try { audio.volume = next; } catch (e) {}
      if (audio.volume >= VOL - 0.001 || ticks > 40) clearInterval(fadeT);
    }, 50);
  }
  var resumed = false;
  function play() {
    if (!resumed) { resumed = true; var t = parseFloat(store.get('cfcMusicT')); if (t > 0) { try { audio.currentTime = t; } catch (e) {} } }
    setupGain();
    if (actx && actx.state === 'suspended' && actx.resume) actx.resume();
    var p = audio.play();
    render(true); store.set('cfcMusic', 'on'); fadeIn();
    if (p && p.catch) p.catch(function () { render(false); });
  }
  /* Pause straight away: never wait on a volume fade, which iPhones skip */
  function pause() { clearInterval(fadeT); audio.pause(); render(false); store.set('cfcMusic', 'paused'); }

  btn.addEventListener('click', function (e) { e.stopPropagation(); off(); if (audio.paused) play(); else pause(); });
  audio.addEventListener('pause', function () { render(false); });
  audio.addEventListener('play', function () { render(true); });
  /* iPhones suspend web audio when the screen locks or the app switches: wake it when the visitor comes back */
  document.addEventListener('visibilitychange', function () { if (!document.hidden && actx && actx.state !== 'running' && !audio.paused && actx.resume) actx.resume(); });

  /* First tap or click anywhere starts the music, unless the visitor paused it earlier */
  function firstTouch(e) {
    if (e.target && e.target.closest && e.target.closest('.cfc-music')) return;
    off();
    if (store.get('cfcMusic') !== 'paused') play();
  }
  function off() { ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.removeEventListener(ev, firstTouch, true); }); }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, firstTouch, true); });

  /* Keep the place in the song when moving to another page */
  window.addEventListener('pagehide', function () { if (!audio.paused) store.set('cfcMusicT', String(audio.currentTime)); });

  /* Stay above the phone booking bar when it slides up */
  var bar = document.getElementById('mbar');
  function lift() { btn.classList.toggle('lifted', !!bar && bar.classList.contains('show') && getComputedStyle(bar).display !== 'none'); }
  if (bar && 'MutationObserver' in window) new MutationObserver(lift).observe(bar, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', lift);

  render(false);
  document.body.appendChild(btn);
  lift();
})();
