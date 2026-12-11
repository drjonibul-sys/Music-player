/* store.js — настройки, база IndexedDB, библиотека, плейлисты, импорт файлов */
(function () {
  'use strict';
  var App = window.App = window.App || {};

  /* ---------- Настройки (localStorage, на устройстве) ---------- */
  var PREF_KEY = 'mp.prefs.v1';
  var DEFAULTS = {
    theme: 'system',            // system | light | dark
    eq: { on: true, pre: 0, bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preset: 'Плоский', auto: true },
    customPresets: {},          // { имя: { pre, bands } }
    gapless: true,
    crossfade: 0,               // секунд, 0 = выкл
    rg: 'track',                // off | track | album
    autoUpdate: true,
    shuffle: false,
    repeat: 'off',              // off | all | one
    sortTracks: 'title'
  };
  var prefs = null;
  function loadPrefs() {
    var raw = {};
    try { raw = JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch (e) { raw = {}; }
    prefs = JSON.parse(JSON.stringify(DEFAULTS));
    Object.keys(raw).forEach(function (k) {
      if (k === 'eq' && raw.eq && typeof raw.eq === 'object') {
        Object.keys(raw.eq).forEach(function (j) { prefs.eq[j] = raw.eq[j]; });
      } else { prefs[k] = raw[k]; }
    });
    if (!Array.isArray(prefs.eq.bands) || prefs.eq.bands.length !== 10) prefs.eq.bands = DEFAULTS.eq.bands.slice();
    prefs.eq.bands = prefs.eq.bands.map(function (v) { return U.clamp(+v || 0, -12, 12); });
    prefs.eq.pre = U.clamp(+prefs.eq.pre || 0, -12, 12);
  }
  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* память переполнена */ }
  }
  var Prefs = App.prefs = {
    get: function (k) { if (!prefs) loadPrefs(); return prefs[k]; },
    set: function (k, v) { if (!prefs) loadPrefs(); prefs[k] = v; savePrefs(); },
    all: function () { if (!prefs) loadPrefs(); return prefs; },
    save: savePrefs
  };

  /* ---------- IndexedDB ---------- */
  var DB_NAME = 'muzyka.db', DB_VER = 1, dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = function () {
        var d = r.result;
        d.createObjectStore('tracks', { keyPath: 'id' });
        d.createObjectStore('blobs');
        d.createObjectStore('covers');
        d.createObjectStore('playlists', { keyPath: 'id' });
        d.createObjectStore('kv');
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function tx(stores, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(stores, mode), out;
        t.oncomplete = function () { res(out); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('abort')); };
        out = fn(t);
      });
    });
  }
  function rq(r) {
    return new Promise(function (res, rej) {
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }

  /* ---------- Библиотека ---------- */
  var Lib = App.lib = {
    tracks: new Map(),
    playlists: new Map(),
    covers: new Map(),   // coverKey -> Blob (уменьшенные обложки, держим в памяти)
    keys: new Set(),     // «имя|размер» — защита от дублей
    rev: 0               // растёт при любом изменении (сброс кэшей группировок)
  };
  var memo = {};
  function bump() { Lib.rev++; memo = {}; }
  function cached(name, fn) {
    if (memo[name] && memo[name].rev === Lib.rev) return memo[name].v;
    var v = fn();
    memo[name] = { rev: Lib.rev, v: v };
    return v;
  }

  Lib.load = function () {
    return tx(['tracks', 'playlists', 'covers'], 'readonly', function (t) {
      var p1 = rq(t.objectStore('tracks').getAll());
      var p2 = rq(t.objectStore('playlists').getAll());
      var p3 = new Promise(function (res, rej) {
        var out = [], c = t.objectStore('covers').openCursor();
        c.onsuccess = function () {
          var cur = c.result;
          if (cur) { out.push([cur.key, cur.value]); cur.continue(); } else res(out);
        };
        c.onerror = function () { rej(c.error); };
      });
      return Promise.all([p1, p2, p3]);
    }).then(function (r) {
      Lib.tracks.clear(); Lib.keys.clear(); Lib.playlists.clear(); Lib.covers.clear();
      r[0].forEach(function (t) { Lib.tracks.set(t.id, t); Lib.keys.add(t.key); });
      r[1].forEach(function (p) { Lib.playlists.set(p.id, p); });
      r[2].forEach(function (kv) { Lib.covers.set(kv[0], kv[1]); });
      bump();
    });
  };

  Lib.getBlob = function (id) {
    return tx(['blobs'], 'readonly', function (t) { return rq(t.objectStore('blobs').get(id)); });
  };

  Lib.put = function (t) {
    return tx(['tracks'], 'readwrite', function (x) { x.objectStore('tracks').put(t); });
  };

  /* Обложки: временные ссылки создаются один раз на ключ */
  var coverUrls = new Map();
  Lib.coverURL = function (key) {
    if (!key) return '';
    if (coverUrls.has(key)) return coverUrls.get(key);
    var b = Lib.covers.get(key);
    if (!b) return '';
    var u = URL.createObjectURL(b);
    coverUrls.set(key, u);
    return u;
  };
  function dropCoverUrl(key) {
    if (coverUrls.has(key)) { URL.revokeObjectURL(coverUrls.get(key)); coverUrls.delete(key); }
  }

  /* Уменьшение обложки до 400 px, JPEG */
  function makeCover(data, mime) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'image/jpeg' });
    function draw(src, w, h) {
      var k = Math.min(1, 400 / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
      var cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      var cx = cv.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch);
      cx.drawImage(src, 0, 0, cw, ch);
      return new Promise(function (res) { cv.toBlob(function (b) { res(b); }, 'image/jpeg', 0.82); });
    }
    if (window.createImageBitmap) {
      return createImageBitmap(blob).then(function (bm) {
        var p = draw(bm, bm.width, bm.height);
        return p.then(function (b) { if (bm.close) bm.close(); return b; });
      }).catch(function () { return viaImg(); });
    }
    return viaImg();
    function viaImg() {
      return new Promise(function (res) {
        var u = URL.createObjectURL(blob), im = new Image();
        im.onload = function () { draw(im, im.naturalWidth, im.naturalHeight).then(function (b) { URL.revokeObjectURL(u); res(b); }); };
        im.onerror = function () { URL.revokeObjectURL(u); res(null); };
        im.src = u;
      });
    }
  }

  function dbOf(x) {
    if (x == null) return null;
    if (typeof x === 'number') return isFinite(x) ? x : null;
    if (typeof x === 'object' && isFinite(x.dB)) return x.dB;
    return null;
  }

  function codecLabel(f, name) {
    var c = (f && (f.codec || '') + ' ' + (f.container || '')) || '';
    var ext = U.extOf(name);
    if (/flac/i.test(c)) return 'FLAC';
    if (/alac|apple lossless/i.test(c)) return 'ALAC';
    if (/layer 3|mp3/i.test(c)) return 'MP3';
    if (/aac|mp4a/i.test(c)) return 'AAC';
    if (/pcm/i.test(c) && /aiff|aifc/i.test(c)) return 'AIFF';
    if (/pcm/i.test(c) && /wav/i.test(c)) return 'WAV';
    if (/wav/i.test(c)) return 'WAV';
    if (/aiff/i.test(c)) return 'AIFF';
    return ext ? ext.toUpperCase() : 'AUDIO';
  }

  var TAGS_VER = 2; // версия разбора тегов (поднимать при улучшении разбора — треки перечитаются сами)

  /* Чтение тегов: возвращает {fields (текст), tech (техданные), md}. Мусор («?????») и кракозябры cp1251 чистятся. */
  function first(v) { return Array.isArray(v) ? v[0] : v; }
  async function readTags(file, opts) {
    var md = null;
    try { md = await window.MM.parseBlob(file, opts || { duration: true }); } catch (e) { md = null; }
    var c = md ? md.common : {}, f = md ? md.format : {};
    var fn = U.parseFilename(file.name);
    var clean = U.cleanTag;
    var albArt = clean(c.albumArtist || c.albumartist);
    var yr = parseInt(c.year || (c.date && String(c.date).slice(0, 4)), 10) || 0;
    var fields = {
      title: clean(c.title) || fn.title || String(file.name).replace(/\.[A-Za-z0-9]+$/, ''),
      artist: clean(c.artist) || albArt || fn.artist || '',
      album: clean(c.album),
      albumArtist: albArt,
      trackNo: (c.trackNumber || (c.track && c.track.no) || fn.track || 0) | 0,
      discNo: (c.discNumber || (c.disk && c.disk.no) || 0) | 0,
      year: yr,
      genre: clean(c.genres || c.genre),
      composer: clean(c.composer),
      comment: clean(c.comments || c.comment)
    };
    var tech = {
      duration: f.duration || 0,
      codec: codecLabel(f, file.name),
      lossless: !!f.lossless,
      bitDepth: f.bitsPerSample || 0,
      sampleRate: f.sampleRate || 0,
      bitrate: f.bitrate || 0,
      rgTrack: dbOf(c.replayGainTrackGain || c.replaygain_track_gain),
      rgAlbum: dbOf(c.replayGainAlbumGain || c.replaygain_album_gain)
    };
    return { fields: fields, tech: tech, md: md, common: c };
  }

  /* Добавление одного файла. Возвращает 'added' | 'dup' | 'quota' | 'error' */
  var idSeq = 0;
  async function addFile(file, rel, folderCovers) {
    var key = U.trackKey(file.name, file.size);
    if (Lib.keys.has(key)) return 'dup';
    var rd = await readTags(file, { duration: true });
    var c = rd.common;
    var id = U.uid() + (idSeq++).toString(36);
    var folder = U.folderOf(rel || file.webkitRelativePath || '');
    var t = {
      id: id, key: key, file: file.name, tv: TAGS_VER, edited: false,
      size: file.size, ext: U.extOf(file.name),
      folder: folder,
      addedAt: Date.now(),
      fav: false, favAt: 0, plays: 0, lastPlayed: 0,
      coverKey: ''
    };
    Object.assign(t, rd.fields, rd.tech);
    var ck = U.albumKey(t) || ('T' + id);
    var newCover = null;
    if (!Lib.covers.has(ck)) {
      var pic = c.picture && c.picture[0];
      try {
        if (pic && pic.data) newCover = await makeCover(pic.data, pic.format);
        if (!newCover && folderCovers && folderCovers[folder]) newCover = await makeCover(folderCovers[folder]);
      } catch (e) { newCover = null; }
    }
    if (newCover || Lib.covers.has(ck)) t.coverKey = ck;
    var blob = new Blob([file], { type: U.mimeFor(file.name) });
    try {
      await tx(['tracks', 'blobs', 'covers'], 'readwrite', function (x) {
        x.objectStore('blobs').put(blob, id);
        x.objectStore('tracks').put(t);
        if (newCover) x.objectStore('covers').put(newCover, ck);
      });
    } catch (e) {
      return (e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message)))) ? 'quota' : 'error';
    }
    Lib.tracks.set(id, t); Lib.keys.add(key);
    if (newCover) Lib.covers.set(ck, newCover);
    bump();
    return 'added';
  }

  /* Импорт списка файлов: items = [{file, rel}] */
  Lib.cancelImport = false;
  Lib.importFiles = async function (items, onProgress) {
    Lib.cancelImport = false;
    var folderCovers = {}, audio = [];
    items.forEach(function (it) {
      var rel = it.rel || it.file.webkitRelativePath || '';
      if (U.isAudioName(it.file.name)) audio.push({ file: it.file, rel: rel });
      else if (U.isCoverName(it.file.name)) folderCovers[U.folderOf(rel)] = it.file;
    });
    audio.sort(function (a, b) { return U.coll.compare(a.rel || a.file.name, b.rel || b.file.name); });
    var res = { added: 0, dup: 0, fail: [], quota: false, skipped: items.length - audio.length - Object.keys(folderCovers).length, cancelled: false };
    for (var i = 0; i < audio.length; i++) {
      if (Lib.cancelImport) { res.cancelled = true; break; }
      if (onProgress) onProgress(i, audio.length, audio[i].file.name);
      var r = await addFile(audio[i].file, audio[i].rel, folderCovers);
      if (r === 'added') res.added++;
      else if (r === 'dup') res.dup++;
      else if (r === 'quota') { res.quota = true; res.fail.push(audio[i].file.name); break; }
      else res.fail.push(audio[i].file.name);
    }
    if (onProgress) onProgress(audio.length, audio.length, '');
    return res;
  };

  /* Фоновое уточнение длительности (если тег её не дал) */
  Lib.fixDuration = function (id, d) {
    var t = Lib.tracks.get(id);
    if (!t || !isFinite(d) || d <= 0 || Math.abs((t.duration || 0) - d) < 1) return;
    t.duration = d; bump(); Lib.put(t).catch(function () {});
  };

  /* ---------- Правка данных трека (хранится в плеере; сам файл не меняется) ---------- */
  var TXT_FIELDS = ['title', 'artist', 'album', 'albumArtist', 'genre', 'composer', 'comment'];
  var NUM_FIELDS = ['trackNo', 'discNo', 'year'];
  Lib.EDIT_FIELDS = TXT_FIELDS.concat(NUM_FIELDS);

  Lib.updateTrack = async function (id, f, edited) {
    var t = Lib.tracks.get(id); if (!t) return null;
    var oldCk = t.coverKey;
    TXT_FIELDS.forEach(function (k) { if (f[k] != null) t[k] = String(f[k]).replace(/\s+/g, ' ').trim(); });
    NUM_FIELDS.forEach(function (k) { if (f[k] != null) t[k] = Math.max(0, parseInt(f[k], 10) || 0); });
    if (!t.title) t.title = U.parseFilename(t.file).title || t.file;
    t.edited = !!edited;
    t.tv = TAGS_VER;
    // обложка привязана к ключу «исполнитель альбома + альбом»: при смене альбома переносим её
    var ck = U.albumKey(t) || ('T' + id), putCover = null, dropOld = false;
    if (oldCk && oldCk !== ck) {
      var cv = Lib.covers.get(oldCk);
      if (Lib.covers.has(ck)) t.coverKey = ck;
      else if (cv) { putCover = cv; t.coverKey = ck; }
      else t.coverKey = '';
      var used = false;
      Lib.tracks.forEach(function (x) { if (x.id !== id && x.coverKey === oldCk) used = true; });
      dropOld = !used;
    } else if (!oldCk && Lib.covers.has(ck)) t.coverKey = ck;
    await tx(['tracks', 'covers'], 'readwrite', function (x) {
      x.objectStore('tracks').put(t);
      if (putCover) x.objectStore('covers').put(putCover, ck);
      if (dropOld) x.objectStore('covers').delete(oldCk);
    });
    if (putCover) Lib.covers.set(ck, putCover);
    if (dropOld) { Lib.covers.delete(oldCk); dropCoverUrl(oldCk); }
    bump();
    return t;
  };

  /* Вернуть данные трека к тегам из файла (с очисткой мусора) */
  Lib.resetTags = async function (id) {
    var t = Lib.tracks.get(id); if (!t) return null;
    var blob = await Lib.getBlob(id); if (!blob) return null;
    var rd = await readTags(new File([blob], t.file, { type: blob.type }), { duration: false });
    await Lib.updateTrack(id, rd.fields, false);
    return Lib.tracks.get(id);
  };

  /* Разовое фоновое перечитывание тегов у треков, добавленных старой версией разбора (не трогает правки пользователя) */
  Lib.migrateTags = async function () {
    var ids = [];
    Lib.tracks.forEach(function (t) { if (!t.edited && (t.tv || 0) < TAGS_VER) ids.push(t.id); });
    var n = 0;
    for (var i = 0; i < ids.length; i++) {
      var t = Lib.tracks.get(ids[i]); if (!t) continue;
      try {
        var blob = await Lib.getBlob(t.id);
        if (blob) {
          var rd = await readTags(new File([blob], t.file, { type: blob.type }), { duration: false });
          var before = [t.title, t.artist, t.album, t.genre].join('|');
          await Lib.updateTrack(t.id, rd.fields, false);
          if (before !== [t.title, t.artist, t.album, t.genre].join('|')) n++;
        }
      } catch (e) { t.tv = TAGS_VER; Lib.put(t).catch(function () {}); }
      await new Promise(function (r) { setTimeout(r, 20); });
    }
    return n;
  };

  /* Полные данные файла для окна «О файле»: общие теги, формат и «сырые» теги контейнера */
  Lib.inspect = async function (id) {
    var t = Lib.tracks.get(id); if (!t) return null;
    var blob = await Lib.getBlob(id); if (!blob) return null;
    var md = await window.MM.parseBlob(new File([blob], t.file, { type: blob.type }), { duration: true, skipCovers: true });
    return md;
  };

  Lib.setFav = function (id, on) {
    var t = Lib.tracks.get(id);
    if (!t) return Promise.resolve();
    t.fav = !!on; t.favAt = on ? Date.now() : 0;
    bump();
    return Lib.put(t);
  };

  Lib.markPlayed = function (id) {
    var t = Lib.tracks.get(id);
    if (!t) return;
    t.plays = (t.plays || 0) + 1; t.lastPlayed = Date.now();
    bump(); Lib.put(t).catch(function () {});
  };

  Lib.deleteTracks = async function (ids) {
    var set = new Set(ids), usedCovers = new Set(), pls = [];
    ids.forEach(function (id) { var t = Lib.tracks.get(id); if (t && t.coverKey) usedCovers.add(t.coverKey); });
    Lib.playlists.forEach(function (p) {
      var n = p.ids.filter(function (x) { return !set.has(x); });
      if (n.length !== p.ids.length) { p.ids = n; pls.push(p); }
    });
    ids.forEach(function (id) { var t = Lib.tracks.get(id); if (t) Lib.keys.delete(t.key); Lib.tracks.delete(id); });
    var still = new Set();
    Lib.tracks.forEach(function (t) { if (t.coverKey) still.add(t.coverKey); });
    var dropCovers = [];
    usedCovers.forEach(function (k) { if (!still.has(k)) dropCovers.push(k); });
    await tx(['tracks', 'blobs', 'covers', 'playlists'], 'readwrite', function (x) {
      ids.forEach(function (id) { x.objectStore('tracks').delete(id); x.objectStore('blobs').delete(id); });
      dropCovers.forEach(function (k) { x.objectStore('covers').delete(k); });
      pls.forEach(function (p) { x.objectStore('playlists').put(p); });
    });
    dropCovers.forEach(function (k) { Lib.covers.delete(k); dropCoverUrl(k); });
    bump();
  };

  Lib.clearAll = async function () {
    await tx(['tracks', 'blobs', 'covers', 'playlists', 'kv'], 'readwrite', function (x) {
      ['tracks', 'blobs', 'covers', 'playlists', 'kv'].forEach(function (n) { x.objectStore(n).clear(); });
    });
    Lib.tracks.clear(); Lib.keys.clear(); Lib.playlists.clear(); Lib.covers.clear();
    coverUrls.forEach(function (u) { URL.revokeObjectURL(u); }); coverUrls.clear();
    bump();
  };

  /* ---------- Плейлисты ---------- */
  function putPl(p) { return tx(['playlists'], 'readwrite', function (x) { x.objectStore('playlists').put(p); }); }
  Lib.createPlaylist = async function (name, ids) {
    var p = { id: U.uid(), name: String(name || 'Плейлист').trim() || 'Плейлист', ids: (ids || []).slice(), createdAt: Date.now() };
    Lib.playlists.set(p.id, p); bump();
    await putPl(p);
    return p;
  };
  Lib.renamePlaylist = async function (id, name) {
    var p = Lib.playlists.get(id); if (!p) return;
    p.name = String(name || '').trim() || p.name; bump(); await putPl(p);
  };
  Lib.deletePlaylist = async function (id) {
    Lib.playlists.delete(id); bump();
    await tx(['playlists'], 'readwrite', function (x) { x.objectStore('playlists').delete(id); });
  };
  Lib.addToPlaylist = async function (id, ids) {
    var p = Lib.playlists.get(id); if (!p) return 0;
    var n = 0;
    ids.forEach(function (x) { if (p.ids.indexOf(x) < 0) { p.ids.push(x); n++; } });
    bump(); await putPl(p);
    return n;
  };
  Lib.removeFromPlaylist = async function (id, index) {
    var p = Lib.playlists.get(id); if (!p) return;
    p.ids.splice(index, 1); bump(); await putPl(p);
  };
  Lib.movePlaylistItem = async function (id, index, delta) {
    var p = Lib.playlists.get(id); if (!p) return;
    var j = index + delta;
    if (j < 0 || j >= p.ids.length) return;
    var x = p.ids[index]; p.ids[index] = p.ids[j]; p.ids[j] = x;
    bump(); await putPl(p);
  };

  /* ---------- kv ---------- */
  Lib.kvGet = function (k) { return tx(['kv'], 'readonly', function (x) { return rq(x.objectStore('kv').get(k)); }); };
  Lib.kvSet = function (k, v) { return tx(['kv'], 'readwrite', function (x) { x.objectStore('kv').put(v, k); }); };

  /* ---------- Выборки ---------- */
  function tr(ids) { return ids.map(function (id) { return Lib.tracks.get(id); }).filter(Boolean); }
  Lib.byIds = tr;

  function trackOrder(a, b) {
    return ((a.discNo || 0) - (b.discNo || 0)) || ((a.trackNo || 0) - (b.trackNo || 0)) || U.coll.compare(a.title, b.title);
  }

  Lib.sortedIds = function (by) {
    var arr = Array.from(Lib.tracks.values());
    var c = U.coll.compare;
    arr.sort(function (a, b) {
      if (by === 'artist') return c(a.artist || 'я', b.artist || 'я') || c(a.album, b.album) || trackOrder(a, b);
      if (by === 'album') return c(a.album || 'я', b.album || 'я') || trackOrder(a, b);
      if (by === 'added') return (b.addedAt - a.addedAt) || c(a.title, b.title);
      if (by === 'duration') return (b.duration || 0) - (a.duration || 0);
      return c(a.title, b.title);
    });
    return arr.map(function (t) { return t.id; });
  };

  Lib.albums = function () {
    return cached('albums', function () {
      var m = new Map();
      Lib.tracks.forEach(function (t) {
        var k = U.albumKey(t) || ('~' + (t.artist || '').toLowerCase());
        var a = m.get(k);
        if (!a) {
          a = { key: k, name: t.album || 'Без альбома', artist: t.albumArtist || t.artist || 'Неизвестный исполнитель', tracks: [], coverKey: '', year: 0, dur: 0 };
          m.set(k, a);
        }
        a.tracks.push(t);
        if (!a.coverKey && t.coverKey) a.coverKey = t.coverKey;
        if (!a.year && t.year) a.year = t.year;
        a.dur += t.duration || 0;
      });
      var out = Array.from(m.values());
      out.forEach(function (a) { a.tracks.sort(trackOrder); a.ids = a.tracks.map(function (t) { return t.id; }); });
      out.sort(function (x, y) { return U.coll.compare(x.name, y.name) || U.coll.compare(x.artist, y.artist); });
      return out;
    });
  };

  Lib.artists = function () {
    return cached('artists', function () {
      var m = new Map();
      Lib.tracks.forEach(function (t) {
        var n = t.artist || 'Неизвестный исполнитель';
        var a = m.get(n);
        if (!a) { a = { name: n, tracks: [], albums: new Set(), coverKey: '' }; m.set(n, a); }
        a.tracks.push(t);
        a.albums.add(U.albumKey(t) || '~');
        if (!a.coverKey && t.coverKey) a.coverKey = t.coverKey;
      });
      var out = Array.from(m.values());
      out.forEach(function (a) {
        a.tracks.sort(function (x, y) { return U.coll.compare(x.album || 'я', y.album || 'я') || trackOrder(x, y); });
        a.ids = a.tracks.map(function (t) { return t.id; });
      });
      out.sort(function (x, y) { return U.coll.compare(x.name, y.name); });
      return out;
    });
  };

  Lib.folders = function () {
    return cached('folders', function () {
      var m = new Map();
      Lib.tracks.forEach(function (t) {
        var f = t.folder || '';
        var a = m.get(f);
        if (!a) { a = { path: f, name: f || 'Выбранные файлы', tracks: [], coverKey: '' }; m.set(f, a); }
        a.tracks.push(t);
        if (!a.coverKey && t.coverKey) a.coverKey = t.coverKey;
      });
      var out = Array.from(m.values());
      out.forEach(function (a) {
        a.tracks.sort(function (x, y) { return U.coll.compare(x.file, y.file); });
        a.ids = a.tracks.map(function (t) { return t.id; });
      });
      out.sort(function (x, y) { return U.coll.compare(x.name, y.name); });
      return out;
    });
  };

  Lib.favIds = function () {
    return Array.from(Lib.tracks.values()).filter(function (t) { return t.fav; })
      .sort(function (a, b) { return b.favAt - a.favAt; }).map(function (t) { return t.id; });
  };
  Lib.recentAddedIds = function () {
    return Array.from(Lib.tracks.values()).sort(function (a, b) { return b.addedAt - a.addedAt; }).slice(0, 100).map(function (t) { return t.id; });
  };
  Lib.recentPlayedIds = function () {
    return Array.from(Lib.tracks.values()).filter(function (t) { return t.lastPlayed; })
      .sort(function (a, b) { return b.lastPlayed - a.lastPlayed; }).slice(0, 100).map(function (t) { return t.id; });
  };
  Lib.totalSize = function () {
    var s = 0; Lib.tracks.forEach(function (t) { s += t.size || 0; }); return s;
  };

  /* ---------- Резервная копия (без самой музыки) ---------- */
  Lib.exportBackup = function () {
    var keyOf = function (id) { var t = Lib.tracks.get(id); return t ? t.key : null; };
    var p = Prefs.all();
    return {
      app: 'muzyka', format: 1, version: U.APP_VERSION, created: new Date().toISOString(),
      favorites: Lib.favIds().map(keyOf).filter(Boolean),
      edits: Array.from(Lib.tracks.values()).filter(function (t) { return t.edited; }).map(function (t) {
        var o = { key: t.key }; Lib.EDIT_FIELDS.forEach(function (k) { o[k] = t[k]; }); return o;
      }),
      playlists: Array.from(Lib.playlists.values()).map(function (pl) {
        return { name: pl.name, keys: pl.ids.map(keyOf).filter(Boolean) };
      }),
      settings: { eq: p.eq, customPresets: p.customPresets, gapless: p.gapless, crossfade: p.crossfade, rg: p.rg, theme: p.theme }
    };
  };

  Lib.importBackup = async function (data) {
    if (!data || data.app !== 'muzyka' || !Array.isArray(data.favorites) || !Array.isArray(data.playlists)) throw new Error('bad');
    var byKey = new Map();
    Lib.tracks.forEach(function (t) { byKey.set(t.key, t); });
    var favs = 0, miss = 0, pls = 0, eds = 0;
    if (Array.isArray(data.edits)) {
      for (var e0 = 0; e0 < data.edits.length; e0++) {
        var ed = data.edits[e0], te = ed && byKey.get(ed.key);
        if (te) { await Lib.updateTrack(te.id, ed, true); eds++; }
      }
    }
    for (var i = 0; i < data.favorites.length; i++) {
      var t = byKey.get(data.favorites[i]);
      if (t) { if (!t.fav) { t.fav = true; t.favAt = Date.now() - i; await Lib.put(t); } favs++; } else miss++;
    }
    for (var j = 0; j < data.playlists.length; j++) {
      var pl = data.playlists[j];
      if (!pl || !Array.isArray(pl.keys)) continue;
      var ids = pl.keys.map(function (k) { var x = byKey.get(k); if (!x) miss++; return x ? x.id : null; }).filter(Boolean);
      await Lib.createPlaylist(String(pl.name || 'Плейлист'), ids);
      pls++;
    }
    var s = data.settings;
    if (s && typeof s === 'object') {
      if (s.eq && Array.isArray(s.eq.bands) && s.eq.bands.length === 10) {
        var e = Prefs.get('eq');
        e.on = s.eq.on !== false; e.pre = U.clamp(+s.eq.pre || 0, -12, 12); e.auto = s.eq.auto !== false;
        e.bands = s.eq.bands.map(function (v) { return U.clamp(+v || 0, -12, 12); }); e.preset = s.eq.preset || '';
        Prefs.set('eq', e);
      }
      if (s.customPresets && typeof s.customPresets === 'object') Prefs.set('customPresets', s.customPresets);
      ['gapless', 'crossfade', 'rg', 'theme'].forEach(function (k) { if (s[k] !== undefined) Prefs.set(k, s[k]); });
    }
    bump();
    return { favs: favs, pls: pls, miss: miss, edits: eds };
  };

  App.util = { open: open, tx: tx };
})();
