/* app.js — запуск, офлайн-готовность, обновление версии */
(function () {
  'use strict';
  var App = window.App, Lib = App.lib, E = App.engine, Prefs = App.prefs;
  var $ = function (s) { return document.querySelector(s); };
  var CACHE = 'mp-shell-' + U.APP_VERSION;
  App.offline = { state: 'none', n: 0, total: (window.SHELL_FILES || []).length };

  /* ---------- Офлайн-готовность ---------- */
  function offlineStatus() {
    var total = (window.SHELL_FILES || []).length;
    if (!('caches' in window) || !('serviceWorker' in navigator)) return Promise.resolve({ state: 'none', n: 0, total: total });
    return caches.has(CACHE).then(function (has) {
      if (!has) return { state: 'none', n: 0, total: total };
      return caches.open(CACHE).then(function (c) { return c.keys(); }).then(function (keys) {
        var n = keys.length;
        return { state: n >= total ? 'ready' : 'prep', n: n, total: total };
      });
    }).catch(function () { return { state: 'none', n: 0, total: total }; });
  }
  function refreshOffline() {
    return offlineStatus().then(function (o) {
      var changed = App.offline.state !== o.state;
      App.offline = o;
      if (changed && App.ui) App.ui.refreshPill();
      if (App.ui) App.ui.fillOffline(o);
      return o;
    });
  }

  /* ---------- Обновление ---------- */
  var dismissed = {}, lastCheck = 0, installing = false;

  function offerUpdate(ver, notes) {
    App.ui.dialog({
      title: 'Доступна версия ' + ver,
      text: (notes ? U.esc(notes) + '<br><br>' : '') + 'Сейчас установлена ' + U.APP_VERSION + '. Ваша музыка, избранное и плейлисты сохранятся.',
      ok: 'Установить', cancel: 'Позже'
    }).then(function (ok) {
      if (ok) install(ver); else dismissed[ver] = true;
    });
  }

  function check(manual) {
    var st = $('#st-upd');
    if (manual && st) st.textContent = 'Проверяем…';
    lastCheck = Date.now();
    return fetch('version.json?ts=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http');
      return r.json();
    }).then(function (j) {
      var up = U.cmpVersion(j.version, U.APP_VERSION) > 0;
      if (up) {
        if (st) st.textContent = 'Доступна версия ' + j.version;
        if (manual || !dismissed[j.version]) offerUpdate(j.version, j.notes);
      } else if (manual) {
        if (st) st.textContent = 'У вас последняя версия ' + U.APP_VERSION;
        App.ui.toast('У вас последняя версия');
      }
    }).catch(function () {
      if (manual) { if (st) st.textContent = 'Не удалось проверить (нет сети?)'; App.ui.toast('Не удалось проверить обновление'); }
    });
  }

  function install(ver) {
    if (installing) return;
    installing = true;
    E.saveState();
    var dlg = App.ui.dialog({ title: 'Обновление до ' + ver, text: '<span id="upd-step">Загрузка новой версии…</span>', cancel: false, ok: 'Скрыть' });
    function step(t) { var el = $('#upd-step'); if (el) el.textContent = t; }
    function fail(msg) {
      installing = false; step(msg);
      App.ui.toast(msg, 4000);
    }
    if (!('serviceWorker' in navigator)) { location.reload(); return; }
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) { location.reload(); return; }
      var onMsg = function (e) {
        if (e.data && e.data.type === 'sw-progress') step('Загрузка новой версии: ' + e.data.n + ' из ' + e.data.total);
      };
      navigator.serviceWorker.addEventListener('message', onMsg);
      var reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (reloaded) return; reloaded = true; step('Перезапуск приложения…'); setTimeout(function () { location.reload(); }, 250);
      });
      var timer = setTimeout(function () { navigator.serviceWorker.removeEventListener('message', onMsg); fail('Не удалось получить новую версию. Попробуйте позже.'); }, 90000);
      reg.update().then(function () {
        var w = reg.installing || reg.waiting;
        if (!w) { clearTimeout(timer); fail('Новая версия на сервере ещё не обновилась. Повторите через пару минут.'); return; }
        function done() { step('Установка…'); clearTimeout(timer); w.postMessage({ type: 'SKIP_WAITING' }); }
        if (w.state === 'installed') return done();
        w.addEventListener('statechange', function () {
          if (w.state === 'installed') done();
          else if (w.state === 'redundant') { clearTimeout(timer); fail('Не удалось установить обновление'); }
        });
      }).catch(function () { clearTimeout(timer); fail('Нет связи с сервером'); });
    });
  }

  App.upd = { check: check, install: install, offlineStatus: offlineStatus };

  /* ---------- Запуск ---------- */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('message', function (e) {
      var d = e.data || {};
      if (d.type === 'sw-progress') {
        App.offline = { state: d.n >= d.total ? 'ready' : 'prep', n: d.n, total: d.total };
        App.ui.refreshPill(); App.ui.fillOffline(App.offline);
      } else if (d.type === 'sw-active') refreshOffline();
    });
    navigator.serviceWorker.register('sw.js').then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () { refreshOffline(); }).catch(function () { /* без SW работает только онлайн */ });
  }

  function boot() {
    E.init();
    Lib.load().then(function () {
      App.ui.init();
      return E.restore();
    }).then(function () {
      registerSW();
      refreshOffline();
      // разовое перечитывание тегов у треков, добавленных прежним разбором (чинит «?????» и кодировку)
      setTimeout(function () {
        Lib.migrateTags().then(function (n) { if (n) { App.ui.render(); E.refreshMeta(); App.ui.toast('Данные треков обновлены: ' + n, 2600); } }).catch(function () {});
      }, 1200);
      if (Prefs.get('autoUpdate')) setTimeout(function () { check(false); }, 2500);
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* */ }
    }).catch(function (err) {
      console.error(err);
      var v = document.getElementById('view');
      v.innerHTML = '<div style="padding:40px 24px;text-align:center"><h2>Хранилище недоступно</h2><p>Браузер не даёт плееру сохранять музыку. Откройте приложение с экрана «Домой» (не в приватном режиме) и повторите.</p></div>';
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Prefs.get('autoUpdate') && Date.now() - lastCheck > 300000) check(false);
      if (document.hidden) E.saveState();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
