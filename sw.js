const CACHE = 'prime-physique-v20-sunrise';
const ASSETS = ['./index.html', './app.css', './home.js', './figure/figure.js', './figure/body.json', './figure/body-normal.jpg', './figure/body-light.jpg', './figure/body-id.png',
  './fonts/sofia-sans-cyrillic-wght-normal.woff2', './fonts/sofia-sans-latin-wght-normal.woff2', './fonts/sofia-sans-extra-condensed-cyrillic-wght-normal.woff2', './fonts/sofia-sans-extra-condensed-latin-wght-normal.woff2',
  './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  e.respondWith(
    fetch(e.request).then(res => {
      if(res.ok && e.request.url.includes(self.location.origin)){
        const clone = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
      }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
