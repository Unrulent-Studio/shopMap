// Supermarkets have terrible reception: serve the app from cache at once and
// refresh the cache behind the scenes. The API and map services are never cached.
const CACHE = 'shopmap-11';
const SHELL = ['index.html', 'app.js', 'map.js', 'state.js', 'style.css', 'icon.svg', 'manifest.webmanifest',
  'core/sections.js', 'core/parse.js', 'core/layout.js', 'core/route.js', 'core/places.js', 'core/community.js', 'core/chains.js', 'core/tiles.js', 'tilemap.js'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('shopmap-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const key = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(key);
    const fresh = fetch(e.request).then((res) => { if (res.ok) cache.put(key, res.clone()); return res; });
    if (!cached) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    return cached;
  }));
});
