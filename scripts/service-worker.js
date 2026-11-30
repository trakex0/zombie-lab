const scope = new URL(self.registration.scope);
const index = new URL('index.html', scope);
const urls = new Set(FILES.map(file => new URL(file, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...urls])));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('zombie-lab-') && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const request = new URL(event.request.url);
  const home = request.origin === scope.origin &&
    (request.pathname === scope.pathname || request.pathname === index.pathname);
  const url = home ? index.href : event.request.url;
  if (!urls.has(url)) return;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url)) || fetch(event.request)));
});
