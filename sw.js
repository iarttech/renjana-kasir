/* Service worker: menyimpan file aplikasi di tablet supaya bisa dibuka tanpa internet. */
const CACHE = 'renjana-kasir-v1.10.0';
const ASSETS = ['./', './index.html', './app.js', './style.css', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/logo.png', './icons/maskable-512.png', './templates/template-import-renjana.xlsx', './fonts/kaushan.woff2', './fonts/jakarta-400.woff2', './fonts/jakarta-500.woff2', './fonts/jakarta-600.woff2', './fonts/jakarta-700.woff2', './fonts/jakarta-800.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match('./index.html'))));
});
