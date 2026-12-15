// Offline cache for the web/PWA build (not used inside the Android app, which loads local files).
const CACHE = 'gd-v2';
const CORE = ['./', 'index.html', 'css/style.css', 'js/data.js', 'js/sim.js', 'js/icons.js', 'js/assets.js', 'js/render.js', 'js/audio.js', 'js/main.js', 'manifest.webmanifest', 'assets/icons/icon-192.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((ca) => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
