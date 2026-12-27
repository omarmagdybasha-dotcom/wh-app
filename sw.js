// Service worker: keeps the app itself on the phone so it opens with no internet.
// When you change any app file, bump this version so phones pick up the update.
const CACHE = 'wh-app-v10';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './lib/html5-qrcode.min.js', './lib/serif-600.woff2', './lib/naskh-600.woff2'];

// Save a fresh copy of every app file (skip the browser's HTTP cache, which can hold an older file)
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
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
    // Online: get the newest page (wait up to 4 s) and save it as the offline copy.
    // Offline or too slow: open the saved copy.
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match('./index.html');
      const net = fetch(url.pathname.endsWith('/') ? url.pathname + 'index.html' : req.url, { cache: 'no-cache' })
        .then(async r => {
          if (r.ok) await cache.put('./index.html', r.clone());   // copy taken before the page uses the body
          return r;
        });
      if (!saved) return net;
      try {
        return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000))]);
      } catch (err) {
        net.catch(() => {});                                     // let a slow download still refresh the copy
        return saved;
      }
    })());
    return;
  }

  // App files (scanner, fonts, icons): saved copy first, refreshed in the background
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    const net = fetch(req, { cache: 'no-cache' }).then(async r => { if (r.ok) await cache.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    return r || Response.error();
  })());
});
