/* ============================================
   ⚽ يومي — Service Worker
   يخلي التطبيق يشتغل أوفلاين بعد أول فتح
============================================ */
'use strict';

importScripts('js/version.js');
var CACHE = 'yawmi-' + (self.APP_VERSION || 'dev');

var CORE = [
  './',
  './index.html',
  './html/app.html',
  './css/styles.css',
  './css/index.css',
  './css/app.css',
  './js/app.js',
  './js/dayplus.js',
  './js/local.js',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/site.webmanifest'
];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE).then(function(cache) {
      return Promise.all(CORE.map(function(url) {
        return cache.add(url).catch(function() {});
      }));
    }).then(function() { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.filter(function(k) { return k !== CACHE; })
        .map(function(k) { return caches.delete(k); }));
    }).then(function() { return self.clients.claim(); })
  );
});

function saveInCache(req, res) {
  if (res && res.status === 200 && res.type === 'basic') {
    var copy = res.clone();
    caches.open(CACHE).then(function(c) { c.put(req, copy); }).catch(function() {});
  }
  return res;
}

self.addEventListener('fetch', function(event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  // صفحات HTML: من الشبكة الأول (عشان التحديثات توصل)، والكاش لو مفيش نت
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith(
      fetch(req).then(function(res) { return saveInCache(req, res); })
        .catch(function() {
          return caches.match(req).then(function(hit) {
            return hit || caches.match('./html/app.html');
          });
        })
    );
    return;
  }

  // الملفات الثابتة (CSS / JS / صور): من الكاش الأول
  event.respondWith(
    caches.match(req).then(function(hit) {
      if (hit) return hit;
      return fetch(req).then(function(res) { return saveInCache(req, res); });
    })
  );
});
