/* ui.js — интерфейс: вкладки, списки, плеер, эквалайзер, настройки */
(function () {
  'use strict';
  var App = window.App = window.App || {};
  var Lib = App.lib, Prefs = App.prefs, E = App.engine;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = U.esc;
  var enc = encodeURIComponent, dec = decodeURIComponent;

  /* ---------- Иконки ---------- */
  var IC = {
    play: ['f', '<path d="M8 5v14l11-7z"/>'],
    pause: ['f', '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>'],
    next: ['f', '<path d="M6 5l9 7-9 7zM17 5h2v14h-2z"/>'],
    prev: ['f', '<path d="M18 5l-9 7 9 7zM5 5h2v14H5z"/>'],
    more: ['f', '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>'],
    heartf: ['f', '<path d="M12 21s-7-4.6-9.3-9.2C1.2 8.6 3 5 6.4 5c2 0 3.6 1.2 4.6 2.8h2C14 6.2 15.6 5 17.6 5 21 5 22.8 8.6 21.3 11.8 19 16.4 12 21 12 21z"/>'],
    heart: ['s', '<path d="M12 21s-7-4.6-9.3-9.2C1.2 8.6 3 5 6.4 5c2 0 3.6 1.2 4.6 2.8h2C14 6.2 15.6 5 17.6 5 21 5 22.8 8.6 21.3 11.8 19 16.4 12 21 12 21z"/>'],
    shuffle: ['s', '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'],
    repeat: ['s', '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>'],
    repeat1: ['s', '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/><path d="M11 10h1.5v5"/>'],
    queue: ['s', '<path d="M3 6h14M3 12h14M3 18h8"/><circle cx="18" cy="17" r="2.5"/><path d="M20.5 17V9"/>'],
    eq: ['s', '<path d="M5 4v6M5 14v6M12 4v2M12 10v10M19 4v10M19 18v2"/><circle cx="5" cy="12" r="2"/><circle cx="12" cy="8" r="2"/><circle cx="19" cy="16" r="2"/>'],
    timer: ['s', '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>'],
    plus: ['s', '<path d="M12 5v14M5 12h14"/>'],
    search: ['s', '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'],
    back: ['s', '<path d="M15 5l-7 7 7 7"/>'],
    down: ['s', '<path d="M5 9l7 7 7-7"/>'],
    list: ['s', '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'],
    gear: ['s', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'],
    music: ['s', '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'],
    albums: ['s', '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="12" cy="12" r="4"/>'],
    user: ['s', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'],
    folder: ['s', '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'],
    trash: ['s', '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'],
    x: ['s', '<path d="M6 6l12 12M18 6L6 18"/>'],
    info: ['s', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>'],
    edit: ['s', '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'],
    up: ['s', '<path d="M5 15l7-7 7 7"/>'],
    clock: ['s', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],
    check: ['s', '<path d="M5 12l5 5 9-10"/>']
  };
  function ic(n, sz) {
    var d = IC[n]; if (!d) return '';
    sz = sz || 22;
    var a = d[0] === 'f' ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
    return '<svg class="ic" width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" ' + a + ' aria-hidden="true">' + d[1] + '</svg>';
  }

  function plural(n, f) {
    var m = Math.abs(n) % 100, d = m % 10;
    if (m > 10 && m < 20) return f[2];
    if (d > 1 && d < 5) return f[1];
    if (d === 1) return f[0];
    return f[2];
  }
  var nTracks = function (n) { return n + ' ' + plural(n, ['трек', 'трека', 'треков']); };

  /* ---------- Состояние интерфейса ---------- */
  var S = { tab: 'music', seg: 'tracks', q: '', stack: [], scroll: {}, listIds: [], listCtx: null, seeking: false, playerOpen: false };
  var view, tabsEl, miniEl, playerEl, layerEl, toastEl;

  function route() { return S.stack.length ? S.stack[S.stack.length - 1] : null; }
  function sig() { return S.tab + '|' + S.stack.map(function (r) { return r.t + ':' + r.k; }).join('/') + '|' + (S.stack.length ? '' : S.seg); }

  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2600);
  }

  /* ---------- Слои: листы и окна ---------- */
  function showLayer(html, cls) {
    var el = document.createElement('div');
    el.className = 'layer-item ' + (cls || '');
    el.innerHTML = html;
    layerEl.appendChild(el);
    el.close = function () { if (el.parentNode) el.parentNode.removeChild(el); if (el._onclose) el._onclose(); };
    requestAnimationFrame(function () { el.classList.add('in'); });
    return el;
  }
  function closeTopLayer() { var l = layerEl.lastElementChild; if (l && l.close) l.close(); }

  function sheet(title, items) {
    return new Promise(function (res) {
      var done = false;
      var body = items.map(function (it, i) {
        if (it.hr) return '<div class="hr"></div>';
        return '<button class="item' + (it.danger ? ' danger' : '') + '" data-pick="' + i + '">' + (it.icon ? ic(it.icon) : '<span class="ic0"></span>') +
          '<span>' + esc(it.label) + '</span></button>';
      }).join('');
      var el = showLayer('<div class="back" data-act="layer-close"></div><div class="sheet"><div class="grab"></div>' +
        (title ? '<h3>' + esc(title) + '</h3>' : '') + '<div class="sheet-body">' + body + '</div></div>');
      el._onclose = function () { if (!done) { done = true; res(null); } };
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-pick]');
        if (!b) return;
        done = true; el.close(); res(items[+b.dataset.pick].id);
      });
    });
  }

  function dialog(o) {
    return new Promise(function (res) {
      var done = false;
      var el = showLayer('<div class="back"></div><div class="dlg" role="dialog"><h3>' + esc(o.title || '') + '</h3>' +
        (o.text ? '<p>' + o.text + '</p>' : '') +
        (o.input ? '<input class="field" id="dlg-in" type="text" maxlength="60" autocomplete="off" value="' + esc(o.input.value || '') + '" placeholder="' + esc(o.input.placeholder || '') + '">' : '') +
        '<div class="btns">' + (o.cancel === false ? '' : '<button class="btn" data-d="0">' + esc(o.cancel || 'Отмена') + '</button>') +
        '<button class="btn pri' + (o.danger ? ' danger' : '') + '" data-d="1">' + esc(o.ok || 'ОК') + '</button></div></div>', o.input ? 'center top' : 'center');
      function fin(v) { if (done) return; done = true; el.close(); res(v); }
      el._onclose = function () { if (!done) { done = true; res(o.input ? null : false); } };
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-d]');
        if (!b) return;
        if (b.dataset.d === '1') { var inp = $('#dlg-in', el); fin(o.input ? (inp.value.trim() || null) : true); }
        else fin(o.input ? null : false);
      });
      var inp = $('#dlg-in', el);
      if (inp) { setTimeout(function () { inp.focus(); inp.select(); }, 60); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { fin(inp.value.trim() || null); } }); }
    });
  }

  /* ---------- Элементы разметки ---------- */
  function cover(key, name, cls) {
    var u = Lib.coverURL(key);
    if (u) return '<div class="cv ' + (cls || '') + '"><img src="' + u + '" alt="" decoding="async"></div>';
    return '<div class="cv ph ' + (cls || '') + '" style="--h:' + U.hue(name) + '"><span>' + esc(U.initial(name)) + '</span></div>';
  }

  function head(title, o) {
    o = o || {};
    return '<header class="head"><div class="h-in">' +
      (o.back ? '<button class="ib back" data-act="back" aria-label="Назад">' + ic('back', 24) + '</button>' : '') +
      '<div class="h-t"><h1>' + esc(title) + '</h1>' + (o.sub ? '<div class="h-s">' + o.sub + '</div>' : '') + '</div>' +
      '<div class="h-r">' + (o.right || '') + '</div></div></header>';
  }

  function rowHTML(t, i) {
    var now = E.queue[E.qi] === t.id;
    var badge = U.isHiRes(t) ? '<span class="badge hi">Hi-Res</span>' : (t.lossless ? '<span class="badge">' + esc(t.codec) + '</span>' : '');
    return '<div class="row' + (now ? ' now' : '') + '" data-i="' + i + '" data-id="' + t.id + '">' + cover(t.coverKey, t.album || t.title) +
      '<div class="rt"><div class="t1">' + esc(t.title) + '</div><div class="t2">' + esc(t.artist || 'Неизвестный исполнитель') + (t.album ? ' · ' + esc(t.album) : '') + '</div></div>' +
      '<div class="rm">' + badge + (t.fav ? '<span class="fv">' + ic('heartf', 14) + '</span>' : '') + '<span class="dur">' + U.fmtTime(t.duration) + '</span></div>' +
      '<button class="ib more" data-act="menu" aria-label="Меню трека">' + ic('more', 20) + '</button></div>';
  }

  function listHTML(ids) {
    S.listIds = ids;
    return '<div class="list">' + ids.map(function (id, i) { return rowHTML(Lib.tracks.get(id), i); }).join('') + '</div>';
  }

  function toolbar(ids, extra) {
    var dur = 0; ids.forEach(function (id) { dur += (Lib.tracks.get(id).duration || 0); });
    return '<div class="tb"><button class="btn pri" data-act="play-all">' + ic('play', 18) + '<span>Играть</span></button>' +
      '<button class="btn" data-act="shuf-all">' + ic('shuffle', 18) + '<span>Перемешать</span></button>' + (extra || '') + '</div>' +
      '<div class="cnt">' + nTracks(ids.length) + (dur ? ' · ' + U.fmtTotal(dur) : '') + '</div>';
  }

  function emptyHTML(title, text, btn) {
    return '<div class="empty"><div class="e-ic">' + ic('music', 40) + '</div><h2>' + esc(title) + '</h2><p>' + text + '</p>' + (btn || '') + '</div>';
  }
  var addBtn = '<button class="btn pri" data-act="add">' + ic('plus', 18) + '<span>Добавить музыку</span></button>';

  /* ---------- Вкладки ---------- */
  var TABS = [['music', 'Музыка', 'music'], ['fav', 'Избранное', 'heart'], ['pl', 'Плейлисты', 'list'], ['eq', 'Эквалайзер', 'eq'], ['more', 'Ещё', 'gear']];
  function renderTabs() {
    tabsEl.innerHTML = TABS.map(function (t) {
      return '<button class="tab' + (S.tab === t[0] && !S.playerOpen ? ' on' : '') + '" data-act="tab" data-t="' + t[0] + '">' + ic(t[2], 24) + '<span>' + t[1] + '</span></button>';
    }).join('');
  }

  function pill() {
    var o = App.offline || {};
    if (o.state === 'ready') return '<button class="pill ok" data-act="tab" data-t="more">Офлайн: готово</button>';
    if (o.state === 'prep') return '<button class="pill warn" data-act="tab" data-t="more">Подготовка к офлайн…</button>';
    if (navigator.onLine === false) return '<button class="pill bad" data-act="tab" data-t="more">Нет сети</button>';
    return '';
  }

  /* ---------- Рендер ---------- */
  function saveScroll() { if (view) S.scroll[sig()] = view.scrollTop; }
  function render(mode) {
    var y = view ? view.scrollTop : 0;
    var r = route(), html = '';
    if (r) html = detailPage(r);
    else if (S.tab === 'music') html = musicPage();
    else if (S.tab === 'fav') html = favPage();
    else if (S.tab === 'pl') html = plPage();
    else if (S.tab === 'eq') html = eqPage();
    else html = morePage();
    view.innerHTML = html;
    renderTabs();
    if (!r && S.tab === 'music') renderMusicList();
    if (!r && S.tab === 'eq') bindEqSliders();
    if (!r && S.tab === 'more') moreAsync();
    view.scrollTop = mode === 'nav' ? (S.scroll[sig()] || 0) : y;
    updateMini();
    document.documentElement.classList.toggle('has-mini', !!E.queue[E.qi]);
  }

  /* --- Музыка --- */
  function musicPage() {
    var n = Lib.tracks.size;
    var sub = n ? nTracks(n) + ' · ' + U.fmtBytes(Lib.totalSize()) : '';
    var h = head('Музыка', { sub: sub, right: pill() + '<button class="ib" data-act="add" aria-label="Добавить музыку">' + ic('plus', 24) + '</button>' });
    if (!n) return h + emptyHTML('Библиотека пуста', 'Добавьте музыку из приложения «Файлы»: FLAC, MP3, M4A, WAV и другие форматы. После добавления плеер работает без интернета.', addBtn);
    var segs = [['tracks', 'Треки'], ['albums', 'Альбомы'], ['artists', 'Исполнители'], ['folders', 'Папки']];
    return h + '<div class="search">' + ic('search', 18) + '<input id="q" type="search" placeholder="Поиск" value="' + esc(S.q) + '" autocomplete="off" autocorrect="off" autocapitalize="off" enterkeyhint="search"></div>' +
      '<div class="seg">' + segs.map(function (s) { return '<button class="' + (S.seg === s[0] ? 'on' : '') + '" data-act="seg" data-s="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div>' +
      '<div id="list"></div>';
  }

  function renderMusicList() {
    var box = $('#list'); if (!box) return;
    var q = S.q.trim().toLowerCase(), out = '';
    if (S.seg === 'tracks') {
      var ids = Lib.sortedIds(Prefs.get('sortTracks'));
      if (q) ids = ids.filter(function (id) { var t = Lib.tracks.get(id); return (t.title + ' ' + t.artist + ' ' + t.album).toLowerCase().indexOf(q) >= 0; });
      var sorts = [['title', 'По названию'], ['artist', 'По исполнителю'], ['album', 'По альбому'], ['added', 'Недавно добавленные'], ['duration', 'По длительности']];
      var sel = '<select id="sort" aria-label="Сортировка">' + sorts.map(function (s) { return '<option value="' + s[0] + '"' + (Prefs.get('sortTracks') === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select>';
      out = ids.length ? toolbar(ids) + '<div class="sortrow">' + sel + '</div>' + listHTML(ids) : '<div class="none">Ничего не найдено</div>';
      S.listCtx = { type: 'all' };
    } else if (S.seg === 'albums') {
      var al = Lib.albums().filter(function (a) { return !q || (a.name + ' ' + a.artist).toLowerCase().indexOf(q) >= 0; });
      out = al.length ? '<div class="grid">' + al.map(function (a) {
        return '<button class="alb" data-act="open" data-t="album" data-k="' + enc(a.key) + '">' + cover(a.coverKey, a.name, 'big') +
          '<div class="a1">' + esc(a.name) + '</div><div class="a2">' + esc(a.artist) + (a.year ? ' · ' + a.year : '') + '</div></button>';
      }).join('') + '</div>' : '<div class="none">Ничего не найдено</div>';
    } else if (S.seg === 'artists') {
      var ar = Lib.artists().filter(function (a) { return !q || a.name.toLowerCase().indexOf(q) >= 0; });
      out = ar.length ? '<div class="list">' + ar.map(function (a) {
        return '<button class="row2" data-act="open" data-t="artist" data-k="' + enc(a.name) + '">' + cover(a.coverKey, a.name, 'round') +
          '<div class="rt"><div class="t1">' + esc(a.name) + '</div><div class="t2">' + a.albums.size + ' ' + plural(a.albums.size, ['альбом', 'альбома', 'альбомов']) + ' · ' + nTracks(a.tracks.length) + '</div></div></button>';
      }).join('') + '</div>' : '<div class="none">Ничего не найдено</div>';
    } else {
      var fo = Lib.folders().filter(function (f) { return !q || f.name.toLowerCase().indexOf(q) >= 0; });
      out = fo.length ? '<div class="list">' + fo.map(function (f) {
        return '<button class="row2" data-act="open" data-t="folder" data-k="' + enc(f.path) + '"><div class="cv ph fold">' + ic('folder', 22) + '</div>' +
          '<div class="rt"><div class="t1">' + esc(f.name) + '</div><div class="t2">' + nTracks(f.tracks.length) + '</div></div></button>';
      }).join('') + '</div>' : '<div class="none">Ничего не найдено</div>';
    }
    box.innerHTML = out;
  }

  /* --- Избранное --- */
  function favPage() {
    var ids = Lib.favIds();
    var h = head('Избранное');
    S.listCtx = { type: 'fav' };
    if (!ids.length) return h + emptyHTML('Пока пусто', 'Нажмите сердце в плеере или выберите «В избранное» в меню трека.');
    return h + toolbar(ids) + listHTML(ids);
  }

  /* --- Плейлисты --- */
  function plPage() {
    var pls = Array.from(Lib.playlists.values()).sort(function (a, b) { return U.coll.compare(a.name, b.name); });
    var h = head('Плейлисты', { right: '<button class="ib" data-act="pl-new" aria-label="Новый плейлист">' + ic('plus', 24) + '</button>' });
    var ra = Lib.recentAddedIds().length, rp = Lib.recentPlayedIds().length;
    var smart = '<div class="list">' +
      '<button class="row2" data-act="open" data-t="recentAdded" data-k=""><div class="cv ph fold">' + ic('plus', 22) + '</div><div class="rt"><div class="t1">Недавно добавленные</div><div class="t2">' + nTracks(ra) + '</div></div></button>' +
      '<button class="row2" data-act="open" data-t="recentPlayed" data-k=""><div class="cv ph fold">' + ic('clock', 22) + '</div><div class="rt"><div class="t1">Недавно воспроизведённые</div><div class="t2">' + nTracks(rp) + '</div></div></button></div>';
    var mine = pls.length ? '<h4 class="sect">Мои плейлисты</h4><div class="list">' + pls.map(function (p) {
      var f = Lib.tracks.get(p.ids[0]);
      return '<button class="row2" data-act="open" data-t="pl" data-k="' + p.id + '">' + cover(f ? f.coverKey : '', p.name) +
        '<div class="rt"><div class="t1">' + esc(p.name) + '</div><div class="t2">' + nTracks(p.ids.length) + '</div></div></button>';
    }).join('') + '</div>' : '<div class="none">Своих плейлистов нет. Нажмите «+», чтобы создать.</div>';
    return h + smart + mine;
  }

  /* --- Подробные страницы --- */
  function detailPage(r) {
    var ids = [], title = '', sub = '', right = '', top = '';
    if (r.t === 'album') {
      var a = Lib.albums().find(function (x) { return x.key === r.k; });
      if (!a) { S.stack.pop(); return musicPage(); }
      ids = a.ids; title = a.name; sub = esc(a.artist) + (a.year ? ' · ' + a.year : '');
      top = '<div class="hero">' + cover(a.coverKey, a.name, 'hero') + '</div>';
      S.listCtx = { type: 'album' };
    } else if (r.t === 'artist') {
      var ar = Lib.artists().find(function (x) { return x.name === r.k; });
      if (!ar) { S.stack.pop(); return musicPage(); }
      ids = ar.ids; title = ar.name; sub = nTracks(ids.length);
      S.listCtx = { type: 'artist' };
    } else if (r.t === 'folder') {
      var f = Lib.folders().find(function (x) { return x.path === r.k; });
      if (!f) { S.stack.pop(); return musicPage(); }
      ids = f.ids; title = f.name; sub = nTracks(ids.length);
      S.listCtx = { type: 'folder' };
    } else if (r.t === 'pl') {
      var p = Lib.playlists.get(r.k);
      if (!p) { S.stack.pop(); return plPage(); }
      ids = p.ids.filter(function (id) { return Lib.tracks.has(id); }); title = p.name; sub = nTracks(ids.length);
      right = '<button class="ib" data-act="pl-menu" aria-label="Действия">' + ic('more', 24) + '</button>';
      S.listCtx = { type: 'pl', id: p.id };
    } else if (r.t === 'recentAdded') {
      ids = Lib.recentAddedIds(); title = 'Недавно добавленные'; S.listCtx = { type: 'recent' };
    } else {
      ids = Lib.recentPlayedIds(); title = 'Недавно воспроизведённые'; S.listCtx = { type: 'recent' };
    }
    var body = ids.length ? toolbar(ids) + listHTML(ids) : '<div class="none">Здесь пока нет треков</div>';
    S.listIds = ids;
    return head(title, { back: true, sub: sub, right: right }) + top + body;
  }

  /* --- Эквалайзер --- */
  function eqMatch(eq) {
    var all = {}, k;
    for (k in E.PRESETS) all[k] = E.PRESETS[k];
    var cp = Prefs.get('customPresets') || {};
    for (k in cp) all[k] = cp[k];
    for (k in all) {
      var p = all[k];
      if (Math.abs((p.pre || 0) - eq.pre) < 0.01 && p.bands.every(function (v, i) { return Math.abs(v - eq.bands[i]) < 0.01; })) return k;
    }
    return '';
  }
  function eqPage() {
    var eq = Prefs.get('eq'), cp = Prefs.get('customPresets') || {};
    var active = eqMatch(eq);
    var chips = Object.keys(E.PRESETS).map(function (n) { return '<button class="chip' + (active === n ? ' on' : '') + '" data-act="eq-preset" data-n="' + enc(n) + '">' + esc(n) + '</button>'; }).join('') +
      Object.keys(cp).map(function (n) { return '<button class="chip cust' + (active === n ? ' on' : '') + '" data-act="eq-preset" data-n="' + enc(n) + '">' + esc(n) + '</button>'; }).join('');
    var bands = eq.bands.map(function (v, i) {
      return '<div class="eq-band" data-i="' + i + '"><div class="eq-db">' + fmtDb(v) + '</div><div class="eq-track"><div class="eq-mid"></div><div class="eq-fill"></div><div class="eq-thumb"></div></div><div class="eq-f">' + E.LABELS[i] + '</div></div>';
    }).join('');
    var isCust = active && cp[active];
    return head('Эквалайзер', { right: '<label class="sw"><input type="checkbox" id="eq-on"' + (eq.on ? ' checked' : '') + '><span></span></label>' }) +
      '<div class="chips">' + chips + '</div>' +
      '<div class="card eq-card' + (eq.on ? '' : ' off') + '"><div class="eq-scale"><span>+12</span><span>0</span><span>−12</span></div><div class="eq-bands">' + bands + '</div></div>' +
      '<div class="card"><div class="srow"><div class="sl"><div>Предусиление</div><div class="sub">Общая громкость до эквалайзера</div></div><div class="sc"><span id="eq-pre-v">' + fmtDb(eq.pre) + ' дБ</span></div></div>' +
      '<input id="eq-pre" class="rng" type="range" min="-12" max="12" step="0.5" value="' + eq.pre + '">' +
      '<div class="srow"><div class="sl"><div>Автозапас громкости</div><div class="sub">Снижает уровень при подъёме полос, чтобы звук не искажался</div></div><div class="sc"><label class="sw"><input type="checkbox" id="eq-auto"' + (eq.auto ? ' checked' : '') + '><span></span></label></div></div></div>' +
      '<div class="tb"><button class="btn" data-act="eq-reset">Сбросить</button><button class="btn pri" data-act="eq-save">Сохранить пресет</button>' + (isCust ? '<button class="btn danger-o" data-act="eq-del" data-n="' + enc(active) + '">Удалить пресет</button>' : '') + '</div>' +
      '<p class="note">Эквалайзер работает на всём воспроизведении (FLAC, MP3, M4A, WAV). Двойное касание по ползунку возвращает полосу на 0.</p>';
  }
  function fmtDb(v) { v = Math.round(v * 2) / 2; return (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.abs(v)).replace('.', ','); }

  function paintBands() {
    var eq = Prefs.get('eq');
    view.querySelectorAll('.eq-band').forEach(function (b) {
      var v = eq.bands[+b.dataset.i], pct = (12 - v) / 24 * 100;
      var th = $('.eq-thumb', b), fl = $('.eq-fill', b);
      th.style.top = pct + '%';
      if (v >= 0) { fl.style.top = pct + '%'; fl.style.height = (50 - pct) + '%'; } else { fl.style.top = '50%'; fl.style.height = (pct - 50) + '%'; }
      $('.eq-db', b).textContent = fmtDb(v);
    });
    var pv = $('#eq-pre-v'); if (pv) pv.textContent = fmtDb(eq.pre) + ' дБ';
    var m = eqMatch(eq);
    view.querySelectorAll('.chip').forEach(function (c) { c.classList.toggle('on', m && dec(c.dataset.n) === m); });
  }
  var eqSaveT = null;
  function eqChanged() { E.applyEQ(); clearTimeout(eqSaveT); eqSaveT = setTimeout(function () { Prefs.save(); }, 250); }

  function bindEqSliders() {
    view.querySelectorAll('.eq-track').forEach(function (tr) {
      var band = tr.parentNode, i = +band.dataset.i, active = false, lastTap = 0, moved = false;
      function setFrom(ev) {
        var r = tr.getBoundingClientRect();
        var y = U.clamp((ev.clientY - r.top) / r.height, 0, 1);
        var v = Math.round((12 - 24 * y) * 2) / 2;
        var eq = Prefs.get('eq');
        if (eq.bands[i] !== v) { eq.bands[i] = v; eq.preset = ''; paintBands(); eqChanged(); }
      }
      tr.addEventListener('pointerdown', function (e) {
        active = true; moved = false; tr.setPointerCapture(e.pointerId);
        var now = Date.now();
        if (now - lastTap < 320) { var eq = Prefs.get('eq'); eq.bands[i] = 0; paintBands(); eqChanged(); active = false; lastTap = 0; return; }
        lastTap = now;
        setFrom(e);
      });
      tr.addEventListener('pointermove', function (e) { if (active) { moved = true; setFrom(e); } });
      function end() { active = false; if (moved) lastTap = 0; }
      tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
    });
    paintBands();
  }

  function applyPreset(name) {
    var p = E.PRESETS[name] || (Prefs.get('customPresets') || {})[name];
    if (!p) return;
    var eq = Prefs.get('eq');
    eq.bands = p.bands.slice(); eq.pre = p.pre || 0; eq.preset = name;
    paintBands(); var r = $('#eq-pre'); if (r) r.value = eq.pre;
    eqChanged();
  }

  /* --- Ещё (настройки) --- */
  function sw(id, on) { return '<label class="sw"><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '><span></span></label>'; }
  function srow(l, c, sub, id) { return '<div class="srow"' + (id ? ' id="' + id + '"' : '') + '><div class="sl"><div>' + l + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div><div class="sc">' + c + '</div></div>'; }
  function sel(id, val, opts) { return '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; }
  function morePage() {
    var P = Prefs.all();
    return head('Ещё') +
      '<h4 class="sect">Воспроизведение</h4><div class="card">' +
      srow('Без пауз между треками', sw('s-gapless', P.gapless), 'Следующий трек готовится заранее') +
      srow('Плавный переход', sel('s-cf', P.crossfade, [[0, 'Выкл'], [2, '2 с'], [4, '4 с'], [6, '6 с'], [8, '8 с'], [12, '12 с']]), 'Наложение конца одного трека на начало другого') +
      srow('Выравнивание громкости', sel('s-rg', P.rg, [['off', 'Выкл'], ['track', 'По треку'], ['album', 'По альбому']]), 'ReplayGain из тегов файла; только снижает громкость') +
      '</div>' +
      '<h4 class="sect">Библиотека</h4><div class="card">' +
      '<button class="srow btnrow" data-act="add"><div class="sl"><div>Добавить музыку</div><div class="sub">Файлы или папка из приложения «Файлы»</div></div><div class="sc">' + ic('plus', 20) + '</div></button>' +
      srow('В памяти плеера', '<span id="st-lib">' + nTracks(Lib.tracks.size) + ' · ' + U.fmtBytes(Lib.totalSize()) + '</span>') +
      srow('Память устройства', '<span id="st-quota">…</span>', 'Занято плеером / доступно браузеру', 'row-quota') +
      srow('Защита от автоочистки', '<span id="st-persist">…</span>', 'iOS может очистить данные сайта при нехватке места', 'row-persist') +
      '<button class="srow btnrow danger" data-act="clear-all"><div class="sl"><div>Очистить библиотеку</div><div class="sub">Удалить всю музыку из плеера</div></div><div class="sc">' + ic('trash', 20) + '</div></button></div>' +
      '<h4 class="sect">Оформление</h4><div class="card">' + srow('Тема', sel('s-theme', P.theme, [['system', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']])) + '</div>' +
      '<h4 class="sect">Резервная копия</h4><div class="card">' +
      '<button class="srow btnrow" data-act="bk-out"><div class="sl"><div>Сохранить копию</div><div class="sub">Избранное, плейлисты и настройки звука (без самой музыки)</div></div><div class="sc">' + ic('up', 20) + '</div></button>' +
      '<label class="srow btnrow" for="in-backup"><div class="sl"><div>Восстановить из копии</div><div class="sub">Сначала добавьте те же файлы, затем выберите копию</div></div><div class="sc">' + ic('down', 20) + '</div></label></div>' +
      '<h4 class="sect">Работа без интернета</h4><div class="card">' +
      srow('Состояние', '<span id="st-off">…</span>', '', 'row-off') +
      srow('Файлы приложения', '<span id="st-files">…</span>') +
      '<button class="srow btnrow" data-act="off-refresh"><div class="sl"><div>Обновить статус</div></div><div class="sc"></div></button></div>' +
      '<h4 class="sect">Обновление</h4><div class="card">' +
      srow('Версия', '<span>' + U.APP_VERSION + '</span>') +
      srow('Проверять автоматически', sw('s-autoupd', P.autoUpdate), 'При запуске и возврате в приложение') +
      '<button class="srow btnrow" data-act="upd-check"><div class="sl"><div>Проверить обновление</div><div class="sub" id="st-upd">Нажмите для проверки</div></div><div class="sc">' + ic('check', 20) + '</div></button></div>' +
      '<p class="note foot">Музыка · версия ' + U.APP_VERSION + '</p>';
  }

  function moreAsync() {
    try {
      if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) {
        var el = $('#st-quota'); if (el) el.textContent = U.fmtBytes(e.usage || 0) + ' из ' + U.fmtBytes(e.quota || 0);
      });
      if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(function (p) {
        var el = $('#st-persist'); if (!el) return;
        el.innerHTML = p ? 'Включена' : '<button class="btn sm" data-act="persist">Включить</button>';
      });
      else { var e2 = $('#st-persist'); if (e2) e2.textContent = 'Недоступна'; }
    } catch (e) { /* */ }
    if (App.upd) App.upd.offlineStatus().then(function (o) { fillOffline(o); });
  }
  function fillOffline(o) {
    var s = $('#st-off'), f = $('#st-files');
    if (!s || !f || !o) return;
    s.textContent = o.state === 'ready' ? 'Готово' : (o.state === 'prep' ? 'Подготовка…' : 'Недоступно');
    s.className = o.state === 'ready' ? 'okt' : '';
    f.textContent = o.total ? o.n + ' из ' + o.total : '—';
  }

  /* ---------- Мини-плеер и полный плеер ---------- */
  function updateMini() {
    var t = E.current();
    if (!t) { miniEl.innerHTML = ''; miniEl.classList.remove('on'); return; }
    miniEl.classList.add('on');
    miniEl.innerHTML = '<div class="m-prog"><i id="m-bar"></i></div><button class="m-main" data-act="p-open">' + cover(t.coverKey, t.album || t.title, 'sm') +
      '<div class="rt"><div class="t1">' + esc(t.title) + '</div><div class="t2">' + esc(t.artist || 'Неизвестный исполнитель') + '</div></div></button>' +
      '<button class="ib" data-act="toggle" aria-label="' + (E.playing ? 'Пауза' : 'Играть') + '">' + ic(E.playing ? 'pause' : 'play', 28) + '</button>' +
      '<button class="ib" data-act="next" aria-label="Следующий">' + ic('next', 26) + '</button>';
    updateTimes();
  }

  function renderPlayer() {
    var t = E.current();
    if (!t) { playerEl.innerHTML = ''; return; }
    var el = E.curEl(), dur = isFinite(el.duration) && el.duration > 0 ? el.duration : (t.duration || 0);
    var rep = E.repeat === 'one' ? 'repeat1' : 'repeat';
    playerEl.innerHTML =
      '<div class="p-top"><button class="ib" data-act="p-close" aria-label="Свернуть">' + ic('down', 28) + '</button><div class="p-cap">Сейчас играет</div><button class="ib" data-act="menu-cur" aria-label="Меню">' + ic('more', 24) + '</button></div>' +
      '<div class="p-art">' + cover(t.coverKey, t.album || t.title, 'player') + '</div>' +
      '<div class="p-info"><div class="p-t">' + esc(t.title) + '</div><div class="p-a">' + esc(t.artist || 'Неизвестный исполнитель') + (t.album ? ' — ' + esc(t.album) : '') + '</div>' +
      '<div class="p-f">' + esc(U.formatLabel(t)) + (U.isHiRes(t) ? ' <span class="badge hi">Hi-Res</span>' : '') + '</div></div>' +
      '<div class="p-seek"><input type="range" id="seek" class="rng" min="0" max="1000" step="1" value="0" aria-label="Перемотка"><div class="p-times"><span id="t-cur">0:00</span><span id="t-dur">' + U.fmtTime(dur) + '</span></div></div>' +
      '<div class="p-ctl"><button class="ib tr" data-act="prev" aria-label="Предыдущий">' + ic('prev', 40) + '</button>' +
      '<button class="big" data-act="toggle" aria-label="' + (E.playing ? 'Пауза' : 'Играть') + '">' + ic(E.playing ? 'pause' : 'play', 38) + '</button>' +
      '<button class="ib tr" data-act="next" aria-label="Следующий">' + ic('next', 40) + '</button></div>' +
      '<div class="p-sec"><button class="ib' + (E.shuffle ? ' act' : '') + '" data-act="shuffle" aria-label="Перемешать">' + ic('shuffle', 24) + '</button>' +
      '<button class="ib' + (E.repeat !== 'off' ? ' act' : '') + '" data-act="repeat" aria-label="Повтор">' + ic(rep, 24) + '</button>' +
      '<button class="ib' + (t.fav ? ' fav' : '') + '" data-act="fav-cur" aria-label="Избранное">' + ic(t.fav ? 'heartf' : 'heart', 26) + '</button>' +
      '<button class="ib" data-act="p-eq" aria-label="Эквалайзер">' + ic('eq', 26) + '</button>' +
      '<button class="ib' + (E.sleep ? ' act' : '') + '" data-act="sleep" aria-label="Таймер сна">' + ic('timer', 26) + '</button>' +
      '<button class="ib" data-act="queue" aria-label="Очередь">' + ic('queue', 26) + '</button></div>';
    updateTimes();
  }

  function updateTimes() {
    var el = E.curEl(), t = E.current();
    if (!el || !t) return;
    var dur = isFinite(el.duration) && el.duration > 0 ? el.duration : (t.duration || 0);
    var cur = el.currentTime || 0, pct = dur ? Math.min(1, cur / dur) : 0;
    var mb = $('#m-bar'); if (mb) mb.style.width = (pct * 100) + '%';
    if (S.playerOpen && !S.seeking) {
      var sk = $('#seek'); if (sk) { sk.value = Math.round(pct * 1000); sk.style.setProperty('--p', (pct * 100) + '%'); }
      var tc = $('#t-cur'); if (tc) tc.textContent = U.fmtTime(cur);
      var td = $('#t-dur'); if (td) td.textContent = U.fmtTime(dur);
    }
  }

  function openPlayer() {
    if (!E.current()) return;
    S.playerOpen = true;
    document.documentElement.classList.add('p-open');
    renderPlayer();
    playerEl.classList.add('open');
    playerEl.setAttribute('aria-hidden', 'false');
    renderTabs();
  }
  function closePlayer() {
    S.playerOpen = false;
    document.documentElement.classList.remove('p-open');
    playerEl.classList.remove('open');
    playerEl.setAttribute('aria-hidden', 'true');
    playerEl.style.transform = '';
    renderTabs();
  }

  function updateNow() {
    var cur = E.queue[E.qi];
    view.querySelectorAll('.row').forEach(function (r) { r.classList.toggle('now', r.dataset.id === cur); });
  }

  /* ---------- Меню трека и действия ---------- */
  function trackMenu(id, ctx) {
    var t = Lib.tracks.get(id); if (!t) return;
    var items = [
      { id: 'next', label: 'Играть следом', icon: 'next' },
      { id: 'end', label: 'В конец очереди', icon: 'queue' },
      { id: 'fav', label: t.fav ? 'Убрать из избранного' : 'В избранное', icon: t.fav ? 'heartf' : 'heart' },
      { id: 'pl', label: 'Добавить в плейлист…', icon: 'list' }
    ];
    if (ctx && ctx.type === 'pl') {
      items.push({ hr: 1 });
      items.push({ id: 'up', label: 'Выше в плейлисте', icon: 'up' });
      items.push({ id: 'dn', label: 'Ниже в плейлисте', icon: 'down' });
      items.push({ id: 'rm', label: 'Убрать из плейлиста', icon: 'x' });
    }
    items.push({ hr: 1 });
    if (t.album) items.push({ id: 'alb', label: 'Перейти к альбому', icon: 'albums' });
    items.push({ id: 'art', label: 'Перейти к исполнителю', icon: 'user' });
    items.push({ id: 'edit', label: 'Изменить данные', icon: 'edit' });
    items.push({ id: 'info', label: 'О файле', icon: 'info' });
    items.push({ id: 'del', label: 'Удалить из плеера', icon: 'trash', danger: true });
    return sheet(t.title, items).then(function (a) {
      if (!a) return;
      if (a === 'next') { E.addNext([id]); toast('Сыграет следующим'); }
      else if (a === 'end') { E.addEnd([id]); toast('Добавлено в очередь'); }
      else if (a === 'fav') { toggleFav(id); }
      else if (a === 'pl') { pickPlaylist([id]); }
      else if (a === 'up' || a === 'dn') {
        var p = Lib.playlists.get(ctx.id), idx = p.ids.indexOf(id);
        Lib.movePlaylistItem(ctx.id, idx, a === 'up' ? -1 : 1).then(function () { render(); });
      }
      else if (a === 'rm') { var p2 = Lib.playlists.get(ctx.id); Lib.removeFromPlaylist(ctx.id, p2.ids.indexOf(id)).then(function () { render(); }); }
      else if (a === 'alb') { closePlayer(); goto({ t: 'album', k: U.albumKey(t) }); }
      else if (a === 'art') { closePlayer(); goto({ t: 'artist', k: t.artist || 'Неизвестный исполнитель' }); }
      else if (a === 'edit') { editTrack(id); }
      else if (a === 'info') { showInfo(t); }
      else if (a === 'del') { deleteTracks([id]); }
    });
  }

  /* ---------- «О файле»: все данные и теги ---------- */
  var COMMON_SKIP = { title: 1, artist: 1, artists: 1, album: 1, albumArtist: 1, albumartist: 1, trackNumber: 1, track: 1, discNumber: 1, disk: 1, year: 1, genres: 1, genre: 1, composer: 1, comments: 1, comment: 1, picture: 1, customTags: 1, lyrics: 1 };
  var COMMON_LABELS = {
    date: 'Дата', originaldate: 'Дата оригинала', originalyear: 'Год оригинала', releasedate: 'Дата выпуска', lyricist: 'Автор текста', writer: 'Автор', conductor: 'Дирижёр',
    remixer: 'Ремикс', arranger: 'Аранжировка', engineer: 'Звукорежиссёр', producer: 'Продюсер', djmixer: 'DJ-микс', mixer: 'Сведение', technician: 'Техник', label: 'Лейбл',
    grouping: 'Группа', subtitle: 'Подзаголовок', description: 'Описание', bpm: 'Темп (BPM)', key: 'Тональность', mood: 'Настроение', language: 'Язык', copyright: 'Авторские права',
    license: 'Лицензия', isrc: 'ISRC', barcode: 'Штрихкод', catalognumber: 'Каталожный номер', media: 'Носитель', releasecountry: 'Страна выпуска', releasestatus: 'Статус выпуска',
    releasetype: 'Тип выпуска', work: 'Произведение', movement: 'Часть', movementIndex: 'Номер части', movementTotal: 'Всего частей', encodedby: 'Кодировал', encodersettings: 'Настройки кодировщика',
    encoderSettings: 'Настройки кодировщика', originalalbum: 'Оригинальный альбом', originalartist: 'Оригинальный исполнитель', compilation: 'Сборник', totaltracks: 'Всего треков', totaldiscs: 'Всего дисков',
    titlesort: 'Название (для сортировки)', artistsort: 'Исполнитель (для сортировки)', albumsort: 'Альбом (для сортировки)', albumartistsort: 'Исп. альбома (для сортировки)', composersort: 'Композитор (для сортировки)',
    website: 'Сайт', gapless: 'Без пауз', rating: 'Рейтинг', podcast: 'Подкаст', category: 'Категория', show: 'Передача', showMovement: 'Часть передачи', averageLevel: 'Средний уровень', peakLevel: 'Пиковый уровень',
    replayGainTrackGain: 'ReplayGain (трек)', replayGainTrackPeak: 'ReplayGain пик (трек)', replayGainAlbumGain: 'ReplayGain (альбом)', replayGainAlbumPeak: 'ReplayGain пик (альбом)', replayGainUndo: 'ReplayGain отмена',
    musicbrainz_recordingid: 'MusicBrainz: запись', musicbrainz_trackid: 'MusicBrainz: трек', musicbrainz_albumid: 'MusicBrainz: альбом', musicbrainz_artistid: 'MusicBrainz: исполнитель', musicbrainz_releasegroupid: 'MusicBrainz: группа выпусков',
    musicbrainz_workid: 'MusicBrainz: произведение', musicbrainz_albumartistid: 'MusicBrainz: исп. альбома', musicip_puid: 'MusicIP PUID', musicip_fingerprint: 'MusicIP отпечаток', acoustid_id: 'AcoustID', acoustid_fingerprint: 'AcoustID отпечаток',
    discogs_release_id: 'Discogs: выпуск', discogs_artist_id: 'Discogs: исполнитель', discogs_label_id: 'Discogs: лейбл', discogs_master_release_id: 'Discogs: мастер', discogs_votes: 'Discogs: голоса', discogs_rating: 'Discogs: рейтинг', artists: 'Исполнители'
  };
  var NATIVE_SKIP = /^(APIC|PIC|covr|METADATA_BLOCK_PICTURE|GEOB|PRIV|Cover Art)/i;

  function fmtVal(v, depth) {
    depth = depth || 0;
    if (v == null || v === '') return '';
    if (typeof v === 'boolean') return v ? 'Да' : 'Нет';
    if (typeof v === 'number') return String(v);
    if (typeof v === 'string') { var x = U.fixMojibake(v.replace(/\u0000/g, ' ').trim()); return x.length > 700 ? x.slice(0, 700) + '…' : x; }
    if (v instanceof Date) return v.toLocaleDateString('ru-RU');
    if (Array.isArray(v)) return v.map(function (z) { return fmtVal(z, depth + 1); }).filter(Boolean).join(', ');
    if (v instanceof Uint8Array || (typeof ArrayBuffer !== 'undefined' && v instanceof ArrayBuffer)) return '(двоичные данные, ' + U.fmtBytes(v.byteLength) + ')';
    if (typeof v === 'object') {
      if (v.text != null) return fmtVal(v.text, depth + 1);
      if (v.dB != null && isFinite(v.dB)) return (+v.dB).toFixed(2).replace('.', ',') + ' дБ';
      if (v.no != null || v.of != null) return (v.no || '—') + (v.of ? ' из ' + v.of : '');
      if (v.name != null && v.value != null) return v.name + ': ' + fmtVal(v.value, depth + 1);
      if (v.description != null && v.value != null) return v.description + ': ' + fmtVal(v.value, depth + 1);
      if (v.value != null) return fmtVal(v.value, depth + 1);
      try { var j = JSON.stringify(v); return j.length > 300 ? j.slice(0, 300) + '…' : j; } catch (e) { return ''; }
    }
    return String(v);
  }

  function irow(l, v) { return (v == null || v === '') ? '' : '<div class="ir"><span>' + esc(l) + '</span><b>' + esc(String(v)) + '</b></div>'; }
  function isec(title, rows) { return rows ? '<div class="isec">' + esc(title) + '</div><div class="info">' + rows + '</div>' : ''; }

  function showInfo(t) {
    var rg = function (v) { return v != null ? (+v).toFixed(2).replace('.', ',') + ' дБ' : ''; };
    var main = irow('Название', t.title) + irow('Исполнитель', t.artist) + irow('Альбом', t.album) + irow('Исполнитель альбома', t.albumArtist) +
      irow('Трек №', t.trackNo ? String(t.trackNo) : '') + irow('Диск №', t.discNo ? String(t.discNo) : '') + irow('Год', t.year ? String(t.year) : '') +
      irow('Жанр', t.genre) + irow('Композитор', t.composer) + irow('Комментарий', t.comment);
    var file = irow('Файл', t.file) + irow('Размер', U.fmtBytes(t.size)) + irow('Папка', t.folder) +
      irow('Добавлен', t.addedAt ? new Date(t.addedAt).toLocaleDateString('ru-RU') : '') + irow('Воспроизведений', t.plays ? String(t.plays) : '') +
      irow('Последнее воспроизведение', t.lastPlayed ? new Date(t.lastPlayed).toLocaleDateString('ru-RU') + ' ' + new Date(t.lastPlayed).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '') +
      irow('Данные изменены вручную', t.edited ? 'Да' : '');
    var snd = irow('Формат', U.formatLabel(t)) + irow('Длительность', U.fmtTime(t.duration)) +
      irow('ReplayGain (трек)', rg(t.rgTrack)) + irow('ReplayGain (альбом)', rg(t.rgAlbum));
    var el = showLayer('<div class="back" data-act="layer-close"></div><div class="sheet"><div class="grab"></div><h3>' + esc(t.title) + '</h3>' +
      '<div class="sheet-body ibody">' + isec('Основное', main) + '<div id="i-snd">' + isec('Звук', snd) + '</div>' + isec('Файл', file) +
      '<div id="i-more"><div class="inote">Читаю теги файла…</div></div></div>' +
      '<div class="sheet-foot"><div class="btns"><button class="btn pri" data-i="edit">' + ic('edit', 18) + '<span>Изменить</span></button><button class="btn" data-i="close">Закрыть</button></div></div></div>');
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-i]'); if (!b) return;
      el.close();
      if (b.dataset.i === 'edit') editTrack(t.id);
    });
    Lib.inspect(t.id).then(function (md) {
      var box = $('#i-more', el); if (!box || !md) { if (box) box.innerHTML = ''; return; }
      var c = md.common || {}, f = md.format || {}, html = '';
      // звук
      var ch = f.numberOfChannels, chs = ch === 1 ? 'Моно' : ch === 2 ? 'Стерео' : ch ? ch + ' канала(ов)' : '';
      var tech = irow('Контейнер', f.container) + irow('Кодек', [f.codec, f.codecProfile].filter(Boolean).join(' · ')) +
        irow('Битрейт', f.bitrate ? Math.round(f.bitrate / 1000) + ' кбит/с' : '') + irow('Частота дискретизации', f.sampleRate ? f.sampleRate.toLocaleString('ru-RU') + ' Гц' : '') +
        irow('Разрядность', f.bitsPerSample ? f.bitsPerSample + ' бит' : '') + irow('Каналы', chs) + irow('Без потерь', f.lossless != null ? (f.lossless ? 'Да' : 'Нет') : '') +
        irow('Кодировщик', fmtVal(c.encodersettings || c.encoderSettings || f.tool)) + irow('Типы тегов', (f.tagTypes || []).join(', '));
      var snd = $('#i-snd', el); if (snd) snd.insertAdjacentHTML('beforeend', isec('Технические данные', tech));
      // повреждённые теги
      var bad = ['title', 'artist', 'album'].some(function (k) { var v = c[k]; return v && !U.cleanTag(v) && U.isJunkTag(v) && /[?�]/.test(String(v)); });
      if (bad) html += '<div class="inote warn">В файле название и исполнитель записаны знаками «?» — кириллица потеряна при создании файла. Плеер взял данные из имени файла. Исправить: кнопка «Изменить».</div>';
      // прочие теги
      var rows = '';
      Object.keys(c).forEach(function (k) {
        if (COMMON_SKIP[k]) return;
        var v = fmtVal(c[k]); if (v) rows += irow(COMMON_LABELS[k] || k, v);
      });
      html += isec('Другие теги файла', rows);
      // слова
      var lyr = c.lyrics ? fmtVal(c.lyrics) : '';
      if (lyr) html += '<div class="isec">Текст песни</div><div class="lyr">' + esc(lyr).replace(/\n/g, '<br>') + '</div>';
      // «сырые» теги
      var nat = md.native || {}, nrows = '';
      Object.keys(nat).forEach(function (tt) {
        var list = (nat[tt] || []).filter(function (x) { return !NATIVE_SKIP.test(String(x.id)); });
        if (!list.length) return;
        nrows += '<div class="ntype">' + esc(tt) + '</div>' + list.map(function (x) { var v = fmtVal(x.value); return v ? irow(String(x.id), v) : ''; }).join('');
      });
      if (nrows) html += '<details class="raw"><summary>Все теги в файле</summary><div class="info">' + nrows + '</div></details>';
      box.innerHTML = html;
    }).catch(function () { var box = $('#i-more', el); if (box) box.innerHTML = '<div class="inote">Не удалось прочитать теги файла.</div>'; });
  }

  /* ---------- Изменение данных трека ---------- */
  function editTrack(id) {
    var t = Lib.tracks.get(id); if (!t) return;
    var F = [
      ['title', 'Название', 'text', 200], ['artist', 'Исполнитель', 'text', 200], ['album', 'Альбом', 'text', 200], ['albumArtist', 'Исполнитель альбома', 'text', 200],
      ['genre', 'Жанр', 'text', 80], ['composer', 'Композитор', 'text', 200]
    ];
    var N = [['year', 'Год'], ['trackNo', 'Трек №'], ['discNo', 'Диск №']];
    function fld(k, l, type, max) { return '<label class="fl"><span>' + l + '</span><input class="field" data-k="' + k + '" type="text" maxlength="' + max + '" autocomplete="off" value="' + esc(t[k] || '') + '"></label>'; }
    var html = '<div class="back" data-act="layer-close"></div><div class="sheet"><div class="grab"></div><h3>Изменить данные</h3><div class="sheet-body ebody">' +
      F.slice(0, 4).map(function (x) { return fld(x[0], x[1], x[2], x[3]); }).join('') +
      '<div class="fl3">' + N.map(function (x) { return '<label class="fl"><span>' + x[1] + '</span><input class="field" data-k="' + x[0] + '" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" value="' + (t[x[0]] ? t[x[0]] : '') + '"></label>'; }).join('') + '</div>' +
      F.slice(4).map(function (x) { return fld(x[0], x[1], x[2], x[3]); }).join('') +
      '<label class="fl"><span>Комментарий</span><input class="field" data-k="comment" type="text" maxlength="500" autocomplete="off" value="' + esc(t.comment || '') + '"></label>' +
      '<div class="inote">Изменения хранятся в плеере, сам файл не меняется. Они войдут в резервную копию.</div></div>' +
      '<div class="sheet-foot"><div class="btns"><button class="btn pri" data-e="save">Сохранить</button><button class="btn" data-e="reset">Из файла</button><button class="btn" data-e="cancel">Отмена</button></div></div></div>';
    var el = showLayer(html);
    var body = $('.sheet-body', el);
    el.addEventListener('focusin', function (e) {
      if (e.target.tagName !== 'INPUT') return;
      body.classList.add('kb');
      var inp = e.target; setTimeout(function () { try { inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) { /* */ } }, 320);
    });
    el.addEventListener('focusout', function () { setTimeout(function () { if (!el.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') body.classList.remove('kb'); }, 120); });
    function done() { render(); if (S.playerOpen) renderPlayer(); E.refreshMeta(); }
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-e]'); if (!b) return;
      var a = b.dataset.e;
      if (a === 'cancel') { el.close(); return; }
      if (a === 'save') {
        var f = {};
        el.querySelectorAll('input[data-k]').forEach(function (i) { f[i.dataset.k] = i.value; });
        el.close();
        Lib.updateTrack(id, f, true).then(function () { toast('Данные сохранены'); done(); });
      }
      if (a === 'reset') {
        dialog({ title: 'Вернуть данные из файла?', text: 'Ваши правки этого трека будут заменены тегами из файла (а если они пустые или повреждены — данными из имени файла).', ok: 'Вернуть' }).then(function (ok) {
          if (!ok) return;
          el.close();
          Lib.resetTags(id).then(function () { toast('Данные возвращены'); done(); });
        });
      }
    });
  }

  function toggleFav(id) {
    var t = Lib.tracks.get(id); if (!t) return;
    Lib.setFav(id, !t.fav).then(function () {
      toast(t.fav ? 'Добавлено в избранное' : 'Убрано из избранного', 1600);
      if (S.playerOpen) renderPlayer();
      if (S.tab === 'fav' || !route()) render();
    });
  }

  function pickPlaylist(ids) {
    var pls = Array.from(Lib.playlists.values()).sort(function (a, b) { return U.coll.compare(a.name, b.name); });
    var items = [{ id: '__new', label: 'Новый плейлист…', icon: 'plus' }].concat(pls.map(function (p) { return { id: p.id, label: p.name + ' · ' + p.ids.length, icon: 'list' }; }));
    sheet('Добавить в плейлист', items).then(function (a) {
      if (!a) return;
      if (a === '__new') {
        dialog({ title: 'Новый плейлист', input: { placeholder: 'Название' }, ok: 'Создать' }).then(function (name) {
          if (!name) return;
          Lib.createPlaylist(name, ids).then(function () { toast('Плейлист «' + name + '» создан'); render(); });
        });
      } else {
        Lib.addToPlaylist(a, ids).then(function (n) { toast(n ? 'Добавлено в плейлист' : 'Уже в плейлисте'); render(); });
      }
    });
  }

  function deleteTracks(ids) {
    var n = ids.length;
    dialog({ title: 'Удалить из плеера?', text: n === 1 ? 'Файл будет удалён из памяти плеера на этом телефоне. Исходный файл в «Файлах» не изменится.' : 'Будет удалено треков: ' + n + '. Исходные файлы в «Файлах» не изменятся.', ok: 'Удалить', danger: true }).then(function (ok) {
      if (!ok) return;
      E.purge(ids);
      Lib.deleteTracks(ids).then(function () { toast('Удалено'); render(); if (S.playerOpen && !E.current()) closePlayer(); });
    });
  }

  function queueSheet() {
    function body() {
      var cur = E.qi, out = '';
      E.queue.forEach(function (id, i) {
        var t = Lib.tracks.get(id); if (!t) return;
        out += '<div class="qrow' + (i === cur ? ' now' : '') + '" data-i="' + i + '"><button class="qmain" data-act="q-jump" data-i="' + i + '">' +
          '<span class="qn">' + (i === cur ? ic('play', 14) : (i + 1)) + '</span><span class="rt"><span class="t1">' + esc(t.title) + '</span><span class="t2">' + esc(t.artist || 'Неизвестный исполнитель') + '</span></span></button>' +
          (i === cur ? '' : '<button class="ib" data-act="q-del" data-i="' + i + '" aria-label="Убрать">' + ic('x', 18) + '</button>') + '</div>';
      });
      return out || '<div class="none">Очередь пуста</div>';
    }
    var el = showLayer('<div class="back" data-act="layer-close"></div><div class="sheet tall"><div class="grab"></div><h3>Очередь · ' + E.queue.length + '</h3>' +
      '<div class="sheet-body" id="qbody">' + body() + '</div><div class="sheet-foot"><button class="btn" data-act="q-clear">Очистить после текущего</button></div></div>');
    var cur = $('.qrow.now', el); if (cur) cur.scrollIntoView({ block: 'center' });
    var fn = function () {
      if (!el.parentNode) { return; }
      $('#qbody', el).innerHTML = body(); $('h3', el).textContent = 'Очередь · ' + E.queue.length;
    };
    E.on('queue', fn); E.on('track', fn);
  }

  function sleepSheet() {
    var left = E.sleepLeft();
    var t = E.sleep ? (E.sleep.endOfTrack ? 'Выключится в конце трека' : 'Осталось ' + Math.ceil(left / 60000) + ' мин') : 'Таймер сна';
    var items = [15, 30, 45, 60, 90].map(function (m) { return { id: m, label: m + ' мин', icon: 'timer' }; });
    items.push({ id: 'track', label: 'В конце трека', icon: 'timer' });
    if (E.sleep) items.push({ id: 'off', label: 'Выключить таймер', icon: 'x', danger: true });
    sheet(t, items).then(function (a) {
      if (!a) return;
      if (a === 'off') { E.setSleep(0); toast('Таймер выключен'); }
      else { E.setSleep(a === 'track' ? 'track' : +a); toast(a === 'track' ? 'Остановится в конце трека' : 'Остановится через ' + a + ' мин'); }
      if (S.playerOpen) renderPlayer();
    });
  }

  /* ---------- Навигация ---------- */
  function goto(r) {
    saveScroll();
    if (r.t === 'album' || r.t === 'artist' || r.t === 'folder') S.tab = 'music';
    S.stack.push(r);
    delete S.scroll[sig()];
    render('nav');
  }
  function back() {
    S.stack.pop();
    render('nav');
  }

  /* ---------- Импорт ---------- */
  function importDialog() {
    var el = showLayer('<div class="back"></div><div class="dlg"><h3>Добавление музыки</h3><p id="imp-name" class="imp-name">Подготовка…</p>' +
      '<div class="bar"><i id="imp-bar"></i></div><p id="imp-n" class="sub">0 из 0</p><div class="btns"><button class="btn" id="imp-cancel">Остановить</button></div></div>', 'center');
    $('#imp-cancel', el).addEventListener('click', function () { Lib.cancelImport = true; this.textContent = 'Останавливаю…'; });
    return el;
  }

  function doImport(fileList) {
    var items = Array.from(fileList).map(function (f) { return { file: f, rel: f.webkitRelativePath || '' }; });
    if (!items.length) return;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* */ }
    var dlg = importDialog(), t0 = 0;
    Lib.importFiles(items, function (i, n, name) {
      var now = Date.now(); if (now - t0 < 80 && i < n) return; t0 = now;
      var b = $('#imp-bar'), nm = $('#imp-name'), c = $('#imp-n');
      if (b) b.style.width = (n ? i / n * 100 : 100) + '%';
      if (nm) nm.textContent = name || 'Готово';
      if (c) c.textContent = i + ' из ' + n;
    }).then(function (r) {
      dlg.close();
      render();
      var parts = [];
      if (r.added) parts.push('добавлено: ' + r.added);
      if (r.dup) parts.push('уже были: ' + r.dup);
      if (r.fail.length) parts.push('не удалось: ' + r.fail.length);
      if (r.skipped > 0) parts.push('пропущено не-аудио: ' + r.skipped);
      if (r.quota) {
        dialog({ title: 'Недостаточно места', text: 'Память, доступная плееру, закончилась. Освободите место на телефоне или удалите часть треков и повторите.', cancel: false, ok: 'Понятно' });
      } else if (r.fail.length) {
        dialog({ title: 'Готово', text: esc(parts.join(', ')) + '.<br><br>Не удалось прочитать:<br>' + r.fail.slice(0, 6).map(esc).join('<br>') + (r.fail.length > 6 ? '<br>…' : ''), cancel: false, ok: 'Закрыть' });
      } else {
        toast(r.cancelled ? 'Остановлено · ' + parts.join(', ') : (parts.join(', ') || 'Нет подходящих файлов').replace(/^./, function (c) { return c.toUpperCase(); }), 3600);
      }
    }).catch(function () { dlg.close(); toast('Ошибка при добавлении'); });
  }

  /* ---------- Сохранение файла (копия) ---------- */
  function saveFile(blob, name) {
    try {
      var f = new File([blob], name, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        return navigator.share({ files: [f] }).catch(function (e) { if (!e || e.name !== 'AbortError') dl(); });
      }
    } catch (e) { /* */ }
    dl();
    function dl() {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    }
  }

  /* ---------- Обработчик нажатий ---------- */
  function onClick(e) {
    var row = e.target.closest('.row');
    var b = e.target.closest('[data-act]');
    if (row && (!b || b.dataset.act !== 'menu') && !e.target.closest('.more')) {
      if (!b || b === row) {
        var i = +row.dataset.i;
        E.playList(S.listIds, i);
        return;
      }
    }
    if (!b) return;
    var a = b.dataset.act;
    switch (a) {
      case 'tab': saveScroll(); S.tab = b.dataset.t; S.stack = []; closePlayer(); render('nav'); break;
      case 'seg': S.seg = b.dataset.s; S.q = ''; delete S.scroll[sig()]; render('nav'); break;
      case 'back': back(); break;
      case 'open': goto({ t: b.dataset.t, k: dec(b.dataset.k) }); break;
      case 'menu': var rw = b.closest('.row'); trackMenu(rw.dataset.id, S.listCtx); break;
      case 'menu-cur': var ct = E.current(); if (ct) trackMenu(ct.id, null); break;
      case 'play-all': E.playList(S.listIds, 0); break;
      case 'shuf-all': E.setShuffle(true); E.playList(S.listIds, Math.floor(Math.random() * S.listIds.length)); break;
      case 'add': addSheet(); break;
      case 'layer-close': closeTopLayer(); break;
      case 'p-open': openPlayer(); break;
      case 'p-close': closePlayer(); break;
      case 'toggle': E.toggle(); break;
      case 'next': E.next(); break;
      case 'prev': E.prev(); break;
      case 'shuffle': E.setShuffle(!E.shuffle); break;
      case 'repeat': E.cycleRepeat(); break;
      case 'fav-cur': var c2 = E.current(); if (c2) toggleFav(c2.id); break;
      case 'p-eq': saveScroll(); closePlayer(); S.tab = 'eq'; S.stack = []; render('nav'); break;
      case 'sleep': sleepSheet(); break;
      case 'queue': queueSheet(); break;
      case 'q-jump': E.jump(+b.dataset.i); break;
      case 'q-del': E.removeAt(+b.dataset.i); break;
      case 'q-clear': E.clearAfter(); break;
      case 'pl-new':
        dialog({ title: 'Новый плейлист', input: { placeholder: 'Название' }, ok: 'Создать' }).then(function (n) { if (n) Lib.createPlaylist(n).then(function () { render(); }); });
        break;
      case 'pl-menu': plMenu(); break;
      case 'eq-preset': applyPreset(dec(b.dataset.n)); break;
      case 'eq-reset': applyPreset('Плоский'); break;
      case 'eq-save':
        dialog({ title: 'Сохранить пресет', input: { placeholder: 'Название пресета' }, ok: 'Сохранить' }).then(function (n) {
          if (!n) return;
          if (E.PRESETS[n]) { toast('Это имя занято встроенным пресетом'); return; }
          var eq = Prefs.get('eq'), cp = Prefs.get('customPresets') || {};
          cp[n] = { pre: eq.pre, bands: eq.bands.slice() };
          Prefs.set('customPresets', cp); eq.preset = n; Prefs.save(); render(); toast('Пресет сохранён');
        });
        break;
      case 'eq-del':
        var nm = dec(b.dataset.n);
        dialog({ title: 'Удалить пресет «' + nm + '»?', ok: 'Удалить', danger: true }).then(function (ok) {
          if (!ok) return; var cp = Prefs.get('customPresets') || {}; delete cp[nm]; Prefs.set('customPresets', cp); render();
        });
        break;
      case 'clear-all':
        dialog({ title: 'Очистить библиотеку?', text: 'Вся музыка, избранное и плейлисты будут удалены из плеера на этом телефоне. Исходные файлы в «Файлах» не изменятся.', ok: 'Очистить', danger: true }).then(function (ok) {
          if (!ok) return;
          E.purge(Array.from(Lib.tracks.keys()));
          Lib.clearAll().then(function () { closePlayer(); render(); toast('Библиотека очищена'); });
        });
        break;
      case 'persist':
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function (g) { toast(g ? 'Защита включена' : 'iOS не разрешила защиту'); moreAsync(); });
        break;
      case 'bk-out':
        var data = Lib.exportBackup();
        saveFile(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), 'muzyka-kopiya-' + new Date().toISOString().slice(0, 10) + '.json');
        break;
      case 'off-refresh': if (App.upd) App.upd.offlineStatus().then(fillOffline); break;
      case 'upd-check': if (App.upd) App.upd.check(true); break;
    }
  }

  function plMenu() {
    var r = route(); if (!r || r.t !== 'pl') return;
    sheet(Lib.playlists.get(r.k).name, [{ id: 'ren', label: 'Переименовать', icon: 'info' }, { id: 'del', label: 'Удалить плейлист', icon: 'trash', danger: true }]).then(function (a) {
      if (a === 'ren') {
        dialog({ title: 'Переименовать', input: { value: Lib.playlists.get(r.k).name }, ok: 'Сохранить' }).then(function (n) { if (n) Lib.renamePlaylist(r.k, n).then(function () { render(); }); });
      } else if (a === 'del') {
        dialog({ title: 'Удалить плейлист?', text: 'Сами треки останутся в библиотеке.', ok: 'Удалить', danger: true }).then(function (ok) {
          if (ok) Lib.deletePlaylist(r.k).then(function () { S.stack.pop(); render('nav'); });
        });
      }
    });
  }

  function addSheet() {
    showLayer('<div class="back" data-act="layer-close"></div><div class="sheet"><div class="grab"></div><h3>Добавить музыку</h3><div class="sheet-body">' +
      '<label class="item" for="in-files">' + ic('music') + '<span>Выбрать файлы</span></label>' +
      '<label class="item" for="in-folder">' + ic('folder') + '<span>Выбрать папку целиком</span></label>' +
      '<label class="item subitem" for="in-any"><span class="ic0"></span><span>Файлы не выбираются? Показать все файлы</span></label>' +
      '<p class="note">Поддерживаются FLAC (в том числе 24 бит), MP3, M4A/AAC, ALAC, WAV, AIFF. Музыка копируется в память плеера и играет без интернета.</p></div></div>');
  }

  function onChange(e) {
    var t = e.target, id = t.id, P = Prefs;
    if (id === 'eq-on') { var eq = P.get('eq'); eq.on = t.checked; P.save(); E.applyEQ(); $('.eq-card').classList.toggle('off', !eq.on); }
    else if (id === 'eq-auto') { P.get('eq').auto = t.checked; P.save(); E.applyEQ(); }
    else if (id === 'eq-pre') { var e2 = P.get('eq'); e2.pre = +t.value; paintBands(); eqChanged(); }
    else if (id === 's-gapless') P.set('gapless', t.checked);
    else if (id === 's-cf') P.set('crossfade', +t.value);
    else if (id === 's-rg') { P.set('rg', t.value); E.reapplyRg(); }
    else if (id === 's-theme') { P.set('theme', t.value); applyTheme(); }
    else if (id === 's-autoupd') P.set('autoUpdate', t.checked);
    else if (id === 'sort') { P.set('sortTracks', t.value); renderMusicList(); }
    else if (id === 'seek') {
      var el = E.curEl(), d = isFinite(el.duration) ? el.duration : 0;
      E.seek(+t.value / 1000 * d); S.seeking = false;
    }
    else if (id === 'in-files' || id === 'in-folder' || id === 'in-any') {
      var files = Array.from(t.files || []); t.value = '';
      closeTopLayer();
      doImport(files);
    }
    else if (id === 'in-backup') {
      var f = t.files && t.files[0]; t.value = '';
      if (!f) return;
      f.text().then(function (s) { return Lib.importBackup(JSON.parse(s)); }).then(function (r) {
        render(); E.applyEQ(); applyTheme();
        dialog({ title: 'Копия восстановлена', text: 'Избранное: ' + r.favs + '. Плейлистов: ' + r.pls + '.' + (r.edits ? ' Правок данных треков: ' + r.edits + '.' : '') + (r.miss ? '<br>Не найдено треков: ' + r.miss + ' (сначала добавьте эти файлы).' : ''), cancel: false, ok: 'Закрыть' });
      }).catch(function () { dialog({ title: 'Не удалось прочитать копию', text: 'Выберите файл, сохранённый в этом плеере.', cancel: false, ok: 'Закрыть' }); });
    }
  }

  function onInput(e) {
    var t = e.target;
    if (t.id === 'q') { S.q = t.value; renderMusicList(); }
    else if (t.id === 'seek') {
      S.seeking = true;
      var el = E.curEl(), d = isFinite(el.duration) ? el.duration : 0;
      var tc = $('#t-cur'); if (tc) tc.textContent = U.fmtTime(+t.value / 1000 * d);
      t.style.setProperty('--p', (+t.value / 10) + '%');
    }
    else if (t.id === 'eq-pre') { var eq = Prefs.get('eq'); eq.pre = +t.value; paintBands(); eqChanged(); }
  }

  function applyTheme() {
    var th = Prefs.get('theme'), r = document.documentElement;
    if (th === 'light' || th === 'dark') r.dataset.theme = th; else delete r.dataset.theme;
  }

  /* ---------- Жест «смахнуть вниз» для полного плеера ---------- */
  function bindSwipe() {
    var sy = 0, dy = 0, on = false;
    playerEl.addEventListener('touchstart', function (e) {
      if (e.target.closest('input,button.big,.p-ctl,.p-sec')) { on = false; return; }
      on = true; sy = e.touches[0].clientY; dy = 0; playerEl.style.transition = 'none';
    }, { passive: true });
    playerEl.addEventListener('touchmove', function (e) {
      if (!on) return;
      dy = e.touches[0].clientY - sy;
      if (dy > 0) playerEl.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: true });
    playerEl.addEventListener('touchend', function () {
      if (!on) return; on = false; playerEl.style.transition = '';
      if (dy > 110) closePlayer(); else playerEl.style.transform = '';
    });
  }

  /* ---------- Запуск ---------- */
  var UI = App.ui = {
    toast: toast, dialog: dialog, sheet: sheet, render: render, applyTheme: applyTheme,
    refreshPill: function () { if (!route() && S.tab === 'music') render(); },
    fillOffline: fillOffline,
    init: function () {
      view = $('#view'); tabsEl = $('#tabs'); miniEl = $('#mini'); playerEl = $('#player'); layerEl = $('#layer'); toastEl = $('#toast');
      applyTheme();
      var root = $('#app');
      root.addEventListener('click', onClick);
      root.addEventListener('change', onChange);
      root.addEventListener('input', onInput);
      document.querySelectorAll('#in-files,#in-folder,#in-any,#in-backup').forEach(function (i) { i.addEventListener('change', onChange); });
      bindSwipe();
      E.on('track', function () { updateMini(); updateNow(); if (S.playerOpen) renderPlayer(); document.documentElement.classList.toggle('has-mini', !!E.current()); });
      E.on('state', function () { updateMini(); if (S.playerOpen) renderPlayer(); });
      E.on('time', updateTimes);
      E.on('error', function (m) { toast(m, 3000); });
      E.on('sleep', function () { if (S.playerOpen) renderPlayer(); });
      window.addEventListener('online', function () { UI.refreshPill(); });
      window.addEventListener('offline', function () { UI.refreshPill(); });
      render();
    }
  };
})();
