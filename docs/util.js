/* util.js — чистые функции без обращения к DOM (проверяются тестом tests/logic.test.js) */
(function (root) {
  'use strict';
  var U = {};

  U.APP_VERSION = '1.0.0';

  // Сравнение версий по числам: 1.10.0 новее 1.9.0
  U.cmpVersion = function (a, b) {
    var pa = String(a).split('.').map(function (x) { return parseInt(x, 10) || 0; });
    var pb = String(b).split('.').map(function (x) { return parseInt(x, 10) || 0; });
    var n = Math.max(pa.length, pb.length);
    for (var i = 0; i < n; i++) {
      var d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  };

  U.uid = function () {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  };

  U.fmtTime = function (s) {
    if (!isFinite(s) || s < 0) s = 0;
    s = Math.floor(s);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    var xx = (x < 10 ? '0' : '') + x;
    if (h) return h + ':' + (m < 10 ? '0' : '') + m + ':' + xx;
    return m + ':' + xx;
  };

  U.fmtBytes = function (b) {
    if (!isFinite(b) || b < 0) b = 0;
    if (b < 1024) return b + ' Б';
    if (b < 1048576) return (b / 1024).toFixed(0) + ' КБ';
    if (b < 1073741824) return (b / 1048576).toFixed(1).replace('.', ',') + ' МБ';
    return (b / 1073741824).toFixed(2).replace('.', ',') + ' ГБ';
  };

  U.fmtTotal = function (sec) {
    sec = Math.round(sec || 0);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h) return h + ' ч ' + m + ' мин';
    return m + ' мин';
  };

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  var MIME = {
    flac: 'audio/flac', mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac',
    alac: 'audio/mp4', wav: 'audio/wav', wave: 'audio/wav', aif: 'audio/aiff', aiff: 'audio/aiff',
    aifc: 'audio/aiff', caf: 'audio/x-caf'
  };
  U.EXTS = Object.keys(MIME);
  U.extOf = function (name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(name || '');
    return m ? m[1].toLowerCase() : '';
  };
  U.isAudioName = function (name) { return !!MIME[U.extOf(name)]; };
  U.mimeFor = function (name) { return MIME[U.extOf(name)] || 'audio/mpeg'; };
  U.isCoverName = function (name) {
    return /^(cover|folder|front|album|artwork|albumart)\.(jpe?g|png|webp)$/i.test(name || '');
  };

  // «01 - Исполнитель - Название.flac» → {track, artist, title}
  U.parseFilename = function (name) {
    var base = String(name || '').replace(/\.[A-Za-z0-9]+$/, '').replace(/_/g, ' ').trim();
    var track = 0;
    var m = /^(\d{1,3})\s*[.\-)\s]\s*(.+)$/.exec(base);
    if (m) { track = parseInt(m[1], 10); base = m[2].trim(); }
    var parts = base.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) return { track: track, artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
    return { track: track, artist: '', title: base };
  };

  // Папка из относительного пути «Альбом/CD1/файл.flac» → «Альбом/CD1»
  U.folderOf = function (relPath) {
    if (!relPath) return '';
    var p = String(relPath).split('/');
    p.pop();
    return p.join('/');
  };

  U.trackKey = function (name, size) { return name + '|' + size; };

  U.albumKey = function (t) {
    if (!t.album) return '';
    return ((t.albumArtist || t.artist || '') + '\u0001' + t.album).toLowerCase();
  };

  // ReplayGain: только понижение громкости (чтобы не было перегруза)
  U.rgRatio = function (db) {
    if (db == null || !isFinite(db)) return 1;
    return Math.min(1, Math.pow(10, db / 20));
  };

  // Предусиление с запасом: при подъёме полос понижаем общий уровень на максимальный подъём
  U.eqPreDb = function (eq) {
    if (!eq || !eq.on) return 0;
    var pre = +eq.pre || 0;
    if (eq.auto) {
      var mx = 0;
      for (var i = 0; i < eq.bands.length; i++) if (eq.bands[i] > mx) mx = eq.bands[i];
      pre -= mx;
    }
    return pre;
  };

  U.dbToGain = function (db) { return Math.pow(10, db / 20); };

  U.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  U.shuffled = function (ids, firstId) {
    var a = ids.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    if (firstId != null) {
      var k = a.indexOf(firstId);
      if (k > 0) { a.splice(k, 1); a.unshift(firstId); }
    }
    return a;
  };

  U.hue = function (s) {
    var h = 0;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return h;
  };

  U.initial = function (s) {
    s = String(s || '').trim();
    return s ? s.charAt(0).toUpperCase() : '♪';
  };

  // Подпись формата: «FLAC · 24 бит / 96 кГц», «MP3 · 320 кбит/с»
  U.formatLabel = function (t) {
    var parts = [t.codec || (t.ext || '').toUpperCase()];
    if (t.lossless && t.bitDepth) {
      var sr = t.sampleRate ? (Math.round(t.sampleRate / 100) / 10).toString().replace('.', ',') + ' кГц' : '';
      parts.push(t.bitDepth + ' бит' + (sr ? ' / ' + sr : ''));
    } else if (t.bitrate) {
      parts.push(Math.round(t.bitrate / 1000) + ' кбит/с');
    }
    return parts.join(' · ');
  };

  U.isHiRes = function (t) {
    return !!(t.lossless && ((t.bitDepth || 0) > 16 || (t.sampleRate || 0) > 48000));
  };

  U.coll = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator('ru', { numeric: true, sensitivity: 'base' }) : { compare: function (a, b) { return a < b ? -1 : a > b ? 1 : 0; } };

  root.U = U;
  if (typeof module !== 'undefined' && module.exports) module.exports = U;
})(typeof self !== 'undefined' ? self : this);
