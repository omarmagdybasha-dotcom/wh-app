// Service worker: keeps the app itself on the phone so it opens with no internet.
// When you change any app file, bump this version so phones pick up the update.
const CACHE = 'wh-app-v6';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './lib/html5-qrcode.min.js', './lib/serif-600.woff2', './lib/naskh-600.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // data goes to Google directly, never cached
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Try the network for 3 s (so updates arrive), otherwise open the saved copy.
    e.respondWith((async () => {
      const cached = await caches.match('./index.html');
      try {
        const net = fetch(req).then(r => {
          if (r.ok) caches.open(CACHE).then(c => c.put('./index.html', r.clone()));
          return r;
        });
        if (!cached) return await net;
        return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 3000))]);
      } catch (err) {
        return cached || Response.error();
      }
    })());
    return;
  }

  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return r;
  })));
});
