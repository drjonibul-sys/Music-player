/* sw.js — офлайн-оболочка приложения «Музыка».
   Сама музыка хранится в IndexedDB и сюда не попадает.
   ВАЖНО: VERSION менять при каждом выпуске (вместе с util.js и version.json). */
importScripts('shell.js');

const VERSION = '1.2.0';
const CACHE = 'mp-shell-' + VERSION;

function broadcast(msg) {
  self.clients.matchAll({ includeUncontrolled: true }).then(function (cs) { cs.forEach(function (c) { c.postMessage(msg); }); });
}

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const c = await caches.open(CACHE);
    const total = SHELL_FILES.length;
    let n = 0;
    await Promise.all(SHELL_FILES.map(function (f) {
      return c.add(new Request(f, { cache: 'reload' })).then(function () { n++; broadcast({ type: 'sw-progress', n: n, total: total }); });
    }));
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    const names = await caches.keys();
    await Promise.all(names.filter(function (k) { return k.indexOf('mp-shell-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
    broadcast({ type: 'sw-active', version: VERSION });
  })());
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // версия — всегда с сервера, мимо кэша
  if (url.pathname.endsWith('/version.json')) {
    e.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }
  e.respondWith((async function () {
    const c = await caches.open(CACHE);
    let r = await c.match(req, { ignoreSearch: true });
    if (r) return r;
    if (req.mode === 'navigate') { r = await c.match('index.html'); if (r) return r; }
    try { return await fetch(req); } catch (err) { return new Response('Нет сети', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  })());
});
