/* audio.js — звуковой движок: два <audio>, 10-полосный эквалайзер (Web Audio), очередь,
   без пауз между треками, плавный переход, ReplayGain, таймер сна, управление с экрана блокировки */
(function () {
  'use strict';
  var App = window.App = window.App || {};
  var Lib = App.lib, Prefs = App.prefs;

  var FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  var LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];

  var PRESETS = {
    'Плоский':     { pre: 0, bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    'Басы':        { pre: 0, bands: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] },
    'Высокие':     { pre: 0, bands: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6] },
    'Вокал':       { pre: 0, bands: [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1] },
    'Рок':         { pre: 0, bands: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5] },
    'Поп':         { pre: 0, bands: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2] },
    'Джаз':        { pre: 0, bands: [3, 2, 1, 2, -2, -2, 0, 1, 2, 3] },
    'Классика':    { pre: 0, bands: [4, 3, 3, 2, -1, -1, 0, 2, 3, 4] },
    'Электроника': { pre: 0, bands: [5, 4, 1, 0, -2, 2, 1, 1, 4, 5] }
  };

  var E = App.engine = {
    FREQS: FREQS, LABELS: LABELS, PRESETS: PRESETS,
    els: [], cur: 0, ctx: null, nodes: null,
    queue: [], orig: [], qi: -1,
    shuffle: false, repeat: 'off',
    playing: false, sleep: null,
    transitioning: false, filters: []
  };

  var handlers = {};
  E.on = function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); };
  function emit(ev, a, b) { (handlers[ev] || []).forEach(function (f) { try { f(a, b); } catch (e) { console.error(e); } }); }

  /* ---------- Элементы ---------- */
  function mkEl(i) {
    var a = document.createElement('audio');
    a.preload = 'auto';
    a.setAttribute('playsinline', '');
    a.setAttribute('webkit-playsinline', '');
    a.dataset.idx = i;
    a._tok = 0; a._id = null; a._url = null;
    document.body.appendChild(a);
    a.addEventListener('timeupdate', function () { if (a === E.els[E.cur]) onTime(); });
    a.addEventListener('ended', function () { if (a === E.els[E.cur]) onEnded(); });
    a.addEventListener('play', function () { if (a === E.els[E.cur]) setPlaying(true); });
    a.addEventListener('pause', function () {
      if (a === E.els[E.cur] && !E.transitioning && !a.ended) setPlaying(false);
    });
    a.addEventListener('loadedmetadata', function () {
      if (a._id && isFinite(a.duration)) Lib.fixDuration(a._id, a.duration);
      if (a === E.els[E.cur]) emit('time');
    });
    a.addEventListener('error', function () {
      if (a === E.els[E.cur] && a._id) emit('error', 'Не удалось воспроизвести файл');
    });
    return a;
  }

  E.init = function () {
    E.els = [mkEl(0), mkEl(1)];
    E.shuffle = !!Prefs.get('shuffle');
    E.repeat = Prefs.get('repeat') || 'off';
    document.addEventListener('visibilitychange', function () { if (!document.hidden) resumeCtx(); });
    window.addEventListener('pagehide', function () { saveState(true); });
    setupMediaSession();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* не поддерживается */ }
  };

  /* ---------- Граф Web Audio ---------- */
  function ensureCtx() {
    if (E.ctx) return E.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    var ctx = new AC({ latencyHint: 'playback' });
    var master = ctx.createGain();
    var pre = ctx.createGain();
    var filters = FREQS.map(function (f, i) {
      var b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : (i === FREQS.length - 1 ? 'highshelf' : 'peaking');
      b.frequency.value = f;
      b.Q.value = 1.41;
      b.gain.value = 0;
      return b;
    });
    var chain = pre;
    filters.forEach(function (b) { chain.connect(b); chain = b; });
    chain.connect(master);
    master.connect(ctx.destination);
    var per = E.els.map(function (el) {
      var src = ctx.createMediaElementSource(el);
      var rg = ctx.createGain();
      var fade = ctx.createGain();
      src.connect(rg); rg.connect(fade); fade.connect(pre);
      return { src: src, rg: rg, fade: fade };
    });
    E.ctx = ctx; E.nodes = { master: master, pre: pre, per: per }; E.filters = filters;
    ctx.onstatechange = function () {
      if (E.playing && ctx.state !== 'running') resumeCtx();
    };
    applyEQ(false);
    E.nodes.per.forEach(function (n, i) { n.fade.gain.value = i === E.cur ? 1 : 0; });
    var t = curTrack();
    if (t) applyRg(E.cur, t);
    return ctx;
  }

  function resumeCtx() {
    if (E.ctx && E.ctx.state !== 'running') { try { return E.ctx.resume(); } catch (e) { /* ждём жеста */ } }
    return Promise.resolve();
  }

  E.applyEQ = applyEQ;
  function applyEQ(smooth) {
    if (!E.nodes) return;
    var eq = Prefs.get('eq'), t = E.ctx.currentTime, k = smooth === false ? 0 : 0.015;
    E.filters.forEach(function (b, i) {
      var g = eq.on ? eq.bands[i] : 0;
      if (k) b.gain.setTargetAtTime(g, t, k); else b.gain.value = g;
    });
    var pg = U.dbToGain(U.eqPreDb(eq));
    if (k) E.nodes.pre.gain.setTargetAtTime(pg, t, k); else E.nodes.pre.gain.value = pg;
  }

  function applyRg(idx, t) {
    if (!E.nodes) return;
    var mode = Prefs.get('rg'), db = null;
    if (mode === 'track') db = t.rgTrack != null ? t.rgTrack : t.rgAlbum;
    else if (mode === 'album') db = t.rgAlbum != null ? t.rgAlbum : t.rgTrack;
    E.nodes.per[idx].rg.gain.value = U.rgRatio(db);
  }
  E.reapplyRg = function () {
    for (var i = 0; i < 2; i++) { var el = E.els[i]; var t = el && el._id ? Lib.tracks.get(el._id) : null; if (t) applyRg(i, t); }
  };

  function setFade(idx, v) { if (E.nodes) { var g = E.nodes.per[idx].fade.gain; g.cancelScheduledValues(0); g.value = v; } }
  function rampFade(idx, to, sec) {
    if (!E.nodes) return;
    var g = E.nodes.per[idx].fade.gain, t = E.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(to, t + Math.max(0.01, sec));
  }

  /* ---------- Загрузка ---------- */
  function curTrack() { var id = E.queue[E.qi]; return id ? Lib.tracks.get(id) : null; }
  E.current = curTrack;
  E.curEl = function () { return E.els[E.cur]; };

  function load(idx, id, startPos) {
    var el = E.els[idx], tok = ++el._tok;
    el._id = id;
    return Lib.getBlob(id).then(function (blob) {
      if (tok !== el._tok) return false;
      if (!blob) { el._id = null; throw new Error('Файл не найден'); }
      var old = el._url;
      var url = URL.createObjectURL(blob);
      el._url = url;
      el.src = url;
      el.load();
      if (old) URL.revokeObjectURL(old);
      var t = Lib.tracks.get(id);
      if (t) applyRg(idx, t);
      if (startPos > 0) el.addEventListener('loadedmetadata', function () { try { el.currentTime = startPos; } catch (e) { /* */ } }, { once: true });
      return true;
    });
  }

  function clearEl(idx) {
    var el = E.els[idx];
    el._tok++; el._id = null;
    try { el.pause(); } catch (e) { /* */ }
    if (el._url) { el.removeAttribute('src'); el.load(); URL.revokeObjectURL(el._url); el._url = null; }
  }

  var ticker = null;
  function setPlaying(v) {
    if (E.playing === v) return;
    E.playing = v;
    if (v && !ticker) ticker = setInterval(tick, 50);
    if (!v && ticker) { clearInterval(ticker); ticker = null; }
    updateSessionState();
    emit('state');
  }

  /* ---------- Управление ---------- */
  E.playList = function (ids, index, opts) {
    ids = ids.filter(function (id) { return Lib.tracks.has(id); });
    if (!ids.length) return Promise.resolve();
    index = U.clamp(index || 0, 0, ids.length - 1);
    var first = ids[index];
    E.orig = ids.slice();
    if (E.shuffle) { E.queue = U.shuffled(ids, first); E.qi = 0; }
    else { E.queue = ids.slice(); E.qi = index; }
    return playIndex(E.qi, opts || {});
  };

  function playIndex(i, opts) {
    opts = opts || {};
    E.transitioning = false;
    E.qi = i;
    var id = E.queue[i];
    clearEl(1 - E.cur);
    ensureCtx();
    setFade(E.cur, 1); setFade(1 - E.cur, 0);
    return load(E.cur, id, opts.pos).then(function (ok) {
      if (!ok) return;
      emit('track');
      updateMediaSession();
      saveState();
      if (opts.autoplay === false) { setPlaying(false); preloadNext(); return; }
      return E.play().then(function () { preloadNext(); });
    }).catch(function (e) {
      emit('error', e && e.message ? e.message : 'Ошибка воспроизведения');
    });
  }

  E.play = function () {
    var el = E.els[E.cur];
    if (!el || !el._id) {
      if (E.queue.length && E.qi >= 0) return playIndex(E.qi, { autoplay: true });
      return Promise.resolve();
    }
    ensureCtx();
    return Promise.resolve(resumeCtx()).then(function () {
      var p = el.play();
      return p && p.catch ? p.catch(function (e) {
        if (e && e.name !== 'AbortError') emit('error', 'Нажмите ▶ ещё раз');
      }) : p;
    });
  };
  E.pause = function () { var el = E.els[E.cur]; if (el) el.pause(); setPlaying(false); saveState(); };
  E.toggle = function () { return E.playing ? (E.pause(), Promise.resolve()) : E.play(); };

  E.seek = function (t) {
    var el = E.els[E.cur];
    if (!el || !isFinite(el.duration)) return;
    el.currentTime = U.clamp(t, 0, el.duration);
    updateSessionPosition(); emit('time');
  };

  function nextIndex(auto) {
    if (!E.queue.length) return -1;
    if (auto && E.repeat === 'one') return E.qi;
    var n = E.qi + 1;
    if (n >= E.queue.length) { if (E.repeat === 'all') n = 0; else return -1; }
    return n;
  }

  E.next = function () {
    var n = E.qi + 1;
    if (n >= E.queue.length) { if (E.repeat === 'all' && E.queue.length) n = 0; else return Promise.resolve(); }
    return playIndex(n, { autoplay: true });
  };
  E.prev = function () {
    var el = E.els[E.cur];
    if (el && el.currentTime > 3) { E.seek(0); return Promise.resolve(); }
    var n = E.qi - 1;
    if (n < 0) { if (E.repeat === 'all' && E.queue.length) n = E.queue.length - 1; else { E.seek(0); return Promise.resolve(); } }
    return playIndex(n, { autoplay: true });
  };
  E.jump = function (i) { if (i >= 0 && i < E.queue.length) return playIndex(i, { autoplay: true }); return Promise.resolve(); };

  /* Плавный/безразрывный переход на следующий трек (подготовленный заранее) */
  function startNext(auto, cf) {
    var n = nextIndex(auto);
    if (n < 0) { if (auto) finishQueue(); return; }
    var o = 1 - E.cur, oel = E.els[o], id = E.queue[n];
    if (oel._id !== id || oel.readyState < 2) { playIndex(n, { autoplay: true }); return; }
    E.transitioning = true;
    var old = E.cur, oldEl = E.els[old];
    var t = Lib.tracks.get(id);
    if (t) applyRg(o, t);
    if (cf > 0.05) { setFade(o, 0); rampFade(o, 1, cf); rampFade(old, 0, cf); }
    else { setFade(o, 1); }
    try { oel.currentTime = 0; } catch (e) { /* */ }
    E.cur = o; E.qi = n;
    var p = oel.play();
    if (p && p.catch) p.catch(function () { E.transitioning = false; playIndex(n, { autoplay: true }); });
    setPlaying(true);
    playedMarked = false;
    emit('track');
    updateMediaSession();
    saveState();
    var wait = Math.max(cf, 0) * 1000 + 80;
    setTimeout(function () {
      try { oldEl.pause(); } catch (e) { /* */ }
      if (E.els[E.cur] !== oldEl) { setFade(old, 0); clearEl(old); }
      E.transitioning = false;
      preloadNext();
    }, wait);
  }

  function finishQueue() {
    var el = E.els[E.cur];
    try { el.pause(); el.currentTime = 0; } catch (e) { /* */ }
    setPlaying(false);
    emit('time');
    saveState();
  }

  function onEnded() {
    if (E.transitioning) return;
    startNext(true, 0);
  }

  function preloadNext() {
    if (E.transitioning) return;
    var n = nextIndex(true);
    if (n < 0) { var oe = E.els[1 - E.cur]; if (oe._id) clearEl(1 - E.cur); return; }
    var id = E.queue[n], o = 1 - E.cur;
    if (E.els[o]._id === id) return;
    load(o, id).catch(function () { /* следующий загрузится при переходе */ });
  }

  var playedMarked = false;
  function onTime() {
    var el = E.els[E.cur], t = curTrack();
    if (t && !playedMarked && el.currentTime > Math.min(20, (el.duration || 40) / 2)) {
      playedMarked = true; Lib.markPlayed(t.id);
    }
    emit('time');
    if (Date.now() - lastSave > 5000) saveState();
    updateSessionPosition();
  }

  var lastTick = 0;
  function tick() {
    var el = E.els[E.cur];
    if (!el || !E.playing || E.transitioning) return;
    var d = el.duration, rem = d - el.currentTime;
    if (!isFinite(d) || d <= 0) return;
    var cf = +Prefs.get('crossfade') || 0;
    var lead = cf > 0 ? cf : (Prefs.get('gapless') ? 0.07 : 0);
    if (lead > 0 && d > lead * 2 + 1 && rem <= lead && rem > 0.01 && nextIndex(true) >= 0) {
      var o = E.els[1 - E.cur];
      if (o._id === E.queue[nextIndex(true)] && o.readyState >= 2) startNext(true, cf);
    }
    sleepTick();
    var now = Date.now();
    if (now - lastTick > 1000) { lastTick = now; if (E.ctx && E.ctx.state !== 'running') resumeCtx(); }
  }

  /* ---------- Очередь ---------- */
  E.addNext = function (ids) {
    ids = ids.filter(function (id) { return Lib.tracks.has(id); });
    if (!ids.length) return;
    if (!E.queue.length) { E.playList(ids, 0, { autoplay: false }); return; }
    Array.prototype.splice.apply(E.queue, [E.qi + 1, 0].concat(ids));
    E.orig = E.orig.concat(ids);
    emit('queue'); preloadNextSoon(); saveState();
  };
  E.addEnd = function (ids) {
    ids = ids.filter(function (id) { return Lib.tracks.has(id); });
    if (!ids.length) return;
    if (!E.queue.length) { E.playList(ids, 0, { autoplay: false }); return; }
    E.queue = E.queue.concat(ids); E.orig = E.orig.concat(ids);
    emit('queue'); preloadNextSoon(); saveState();
  };
  E.removeAt = function (i) {
    if (i === E.qi || i < 0 || i >= E.queue.length) return;
    var id = E.queue[i];
    E.queue.splice(i, 1);
    if (i < E.qi) E.qi--;
    var k = E.orig.indexOf(id); if (k >= 0) E.orig.splice(k, 1);
    emit('queue'); preloadNextSoon(); saveState();
  };
  E.clearAfter = function () {
    E.queue = E.queue.slice(0, E.qi + 1);
    E.orig = E.orig.filter(function (id) { return E.queue.indexOf(id) >= 0; });
    emit('queue'); preloadNextSoon(); saveState();
  };
  function preloadNextSoon() { if (!E.transitioning) { var o = 1 - E.cur; E.els[o]._id = null; preloadNext(); } }

  /* Трек удалён из библиотеки */
  E.purge = function (ids) {
    var set = new Set(ids), curId = E.queue[E.qi], wasCur = set.has(curId), playing = E.playing;
    var before = E.queue.slice(0, E.qi).filter(function (id) { return !set.has(id); }).length;
    E.queue = E.queue.filter(function (id) { return !set.has(id); });
    E.orig = E.orig.filter(function (id) { return !set.has(id); });
    if (wasCur) {
      clearEl(E.cur); clearEl(1 - E.cur);
      if (!E.queue.length) { E.qi = -1; setPlaying(false); emit('track'); emit('queue'); saveState(); return; }
      E.qi = Math.min(before, E.queue.length - 1);
      playIndex(E.qi, { autoplay: playing });
    } else {
      E.qi = before; emit('queue'); preloadNextSoon(); saveState();
    }
  };

  E.setShuffle = function (on) {
    on = !!on;
    if (on === E.shuffle) return;
    E.shuffle = on; Prefs.set('shuffle', on);
    var id = E.queue[E.qi];
    if (on) {
      E.orig = E.queue.slice();
      var rest = U.shuffled(E.queue.filter(function (x, i) { return i !== E.qi; }));
      E.queue = id ? [id].concat(rest) : rest; E.qi = id ? 0 : -1;
    } else {
      var live = new Set(E.queue);
      E.queue = E.orig.filter(function (x) { return live.has(x); });
      E.qi = id ? Math.max(0, E.queue.indexOf(id)) : -1;
    }
    emit('queue'); emit('state'); preloadNextSoon(); saveState();
  };
  E.cycleRepeat = function () {
    E.repeat = E.repeat === 'off' ? 'all' : (E.repeat === 'all' ? 'one' : 'off');
    Prefs.set('repeat', E.repeat);
    emit('state'); preloadNextSoon(); saveState();
  };

  /* ---------- Таймер сна ---------- */
  E.setSleep = function (min) {
    if (!min) { E.sleep = null; resetMaster(); emit('sleep'); return; }
    if (min === 'track') E.sleep = { endOfTrack: true };
    else E.sleep = { until: Date.now() + min * 60000 };
    emit('sleep');
  };
  function resetMaster() { if (E.nodes) { var g = E.nodes.master.gain; g.cancelScheduledValues(0); g.value = 1; } }
  var fading = false;
  function sleepTick() {
    var s = E.sleep; if (!s) return;
    var el = E.els[E.cur];
    if (s.endOfTrack) {
      if (isFinite(el.duration) && el.duration - el.currentTime < 0.3 && !fading) doSleep(true);
      return;
    }
    var left = s.until - Date.now();
    if (left <= 0) { doSleep(false); return; }
    if (left < 8000 && !fading && E.nodes) {
      fading = true;
      var g = E.nodes.master.gain, t = E.ctx.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.0001, t + left / 1000);
    }
  }
  function doSleep(atEnd) {
    E.sleep = null; fading = false;
    E.transitioning = true;                    // не даём перейти на следующий трек
    var el = E.els[E.cur];
    try { el.pause(); } catch (e) { /* */ }
    setTimeout(function () { E.transitioning = false; resetMaster(); }, 400);
    if (atEnd) { try { el.currentTime = 0; } catch (e) { /* */ } if (E.qi + 1 < E.queue.length) { /* на следующий трек */ E.qi = E.qi + 1; playIndex(E.qi, { autoplay: false }); } }
    setPlaying(false);
    emit('sleep'); emit('time'); saveState();
  }
  E.sleepLeft = function () { return E.sleep && E.sleep.until ? Math.max(0, E.sleep.until - Date.now()) : 0; };

  /* ---------- Сохранение состояния ---------- */
  var lastSave = 0;
  function saveState(force) {
    lastSave = Date.now();
    var el = E.els[E.cur];
    var st = { queue: E.queue, orig: E.orig, qi: E.qi, pos: el ? (el.currentTime || 0) : 0 };
    try { Lib.kvSet('player', st).catch(function () {}); } catch (e) { /* */ }
  }
  E.saveState = saveState;

  E.restore = function () {
    return Lib.kvGet('player').then(function (st) {
      if (!st || !Array.isArray(st.queue)) return;
      var q = st.queue.filter(function (id) { return Lib.tracks.has(id); });
      if (!q.length) return;
      var id = st.queue[st.qi];
      E.queue = q;
      E.orig = (st.orig || q).filter(function (x) { return Lib.tracks.has(x); });
      E.qi = Math.max(0, q.indexOf(id));
      return playIndex(E.qi, { autoplay: false, pos: id && q.indexOf(id) >= 0 ? st.pos : 0 });
    }).catch(function () {});
  };

  /* ---------- Экран блокировки (Media Session) ---------- */
  function setupMediaSession() {
    if (!('mediaSession' in navigator)) return;
    var ms = navigator.mediaSession;
    function set(a, f) { try { ms.setActionHandler(a, f); } catch (e) { /* действие не поддерживается */ } }
    set('play', function () { E.play(); });
    set('pause', function () { E.pause(); });
    set('previoustrack', function () { E.prev(); });
    set('nexttrack', function () { E.next(); });
    set('seekto', function (d) { if (d && d.seekTime != null) E.seek(d.seekTime); });
    set('seekbackward', function (d) { var el = E.els[E.cur]; E.seek(el.currentTime - ((d && d.seekOffset) || 10)); });
    set('seekforward', function (d) { var el = E.els[E.cur]; E.seek(el.currentTime + ((d && d.seekOffset) || 10)); });
  }
  function updateMediaSession() {
    if (!('mediaSession' in navigator)) return;
    var t = curTrack();
    if (!t) { navigator.mediaSession.metadata = null; return; }
    var art = [];
    var u = Lib.coverURL(t.coverKey);
    if (u) art.push({ src: u, sizes: '400x400', type: 'image/jpeg' });
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist || '', album: t.album || '', artwork: art });
    } catch (e) { /* */ }
  }
  E.refreshMeta = updateMediaSession;
  function updateSessionState() {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = E.playing ? 'playing' : 'paused';
  }
  var lastPos = 0;
  function updateSessionPosition() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    var now = Date.now();
    if (now - lastPos < 1000) return;
    lastPos = now;
    var el = E.els[E.cur];
    if (!el || !isFinite(el.duration) || el.duration <= 0) return;
    try { navigator.mediaSession.setPositionState({ duration: el.duration, playbackRate: 1, position: Math.min(el.currentTime, el.duration) }); } catch (e) { /* */ }
  }
  E.refreshSession = updateMediaSession;
})();
