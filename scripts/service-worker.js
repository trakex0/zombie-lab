const prefix = 'zombie-lab-';
const scope = new URL(self.registration.scope);
const index = new URL('index.html', scope).href;
const urls = new Set(FILES.map(file => new URL(file, scope).href));

function appCaches() {
  return caches.keys().then(keys => keys.filter(key => key.startsWith(prefix) && key !== CACHE));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([...urls].map(url => new Request(url, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const previous = await appCaches();
    // Keep the prior bundle available to pages that are still loading it.
    await Promise.all(previous.slice(0, -1).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  const home = url.pathname === scope.pathname || url.pathname === new URL(index).pathname;
  const build = url.searchParams.get('build');
  const file = home ? index : build ? new URL(url.pathname, scope).href : url.href;
  if (!urls.has(file)) return;

  event.respondWith((async () => {
    if (build && request.destination !== 'document' && /^[a-f0-9]{16}$/.test(build)) {
      return (await caches.match(file, {cacheName: prefix + build})) || fetch(request);
    }
    // Older pages used unversioned scripts and styles.
    if (!build && (request.destination === 'script' || request.destination === 'style')) {
      const previous = (await appCaches()).at(-1);
      const old = previous && await caches.match(file, {cacheName: previous});
      if (old) return old;
    }
    return (await caches.match(file, {cacheName: CACHE})) || fetch(request);
  })());
});
