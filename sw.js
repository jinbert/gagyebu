/* 오프라인용 service worker
   앱 파일을 고친 뒤 올릴 때는 아래 VERSION 숫자를 하나 올리세요. */
var VERSION = 'v6';
var CACHE = 'gagyebu-' + VERSION;
var ASSETS = [
  './',
  './index.html',
  './style.css',
  './recurring.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg'
];

self.addEventListener('install', function (e) {
  // cache: 'reload' = 브라우저에 남아 있는 옛 파일 말고 서버에서 새로 받아 온다.
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('gagyebu-') === 0 && k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// 저장해 둔 파일을 먼저 보여 주고, 인터넷이 되면 뒤에서 새 파일로 바꿔 둔다.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      var key = req.mode === 'navigate' ? './index.html' : req;
      return cache.match(key, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok && res.type === 'basic') cache.put(key, res.clone());
          return res;
        }).catch(function () { return hit; });
        return hit || net;
      });
    })
  );
});
