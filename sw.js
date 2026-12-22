// Ouvre l'appli même sans réseau : le réseau d'abord, la copie sinon. Jamais les données.
const C = 'progression';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !(u.origin === location.origin || /^fonts\.(googleapis|gstatic)\.com$/.test(u.host))) return;
  e.respondWith((async () => {
    const cache = await caches.open(C);
    try {
      const r = await (u.origin === location.origin ? fetch(e.request, { cache: 'no-cache' }) : fetch(e.request));
      if (r.ok || r.type === 'opaque') cache.put(e.request, r.clone());
      return r;
    } catch (err) {
      const old = await cache.match(e.request, { ignoreSearch: u.origin === location.origin });
      if (old) return old;
      throw err;
    }
  })());
});
