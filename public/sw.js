/* Pages, APIs, RSC and documents use the network. Only public brand assets persist. */
const ASSET_CACHE = 'alislah-public-assets-v3';
const ASSETS = new Set(['/images/logo.png', '/favicon.ico', '/icon.png', '/apple-icon.png', '/icons/blue-emblem/android-chrome-192.png', '/icons/blue-emblem/android-chrome-512.png', '/icons/blue-emblem/android-chrome-maskable-512.png']);
const LEGACY_CACHES = new Set([
  'alislah-public-assets-v1', 'alislah-public-assets-v2', 'start-url', 'pages', 'others', 'apis', 'next-data', 'next-image', 'static-image-assets',
  'cross-origin', 'static-js-assets', 'static-style-assets', 'static-font-assets', 'google-fonts', 'google-fonts-webfonts',
]);
function cacheable(request) {
  const url = new URL(request.url);
  return request.method === 'GET' && url.origin === self.location.origin && !url.search && ASSETS.has(url.pathname);
}
self.addEventListener('install', event => {
  event.waitUntil(caches.open(ASSET_CACHE).then(cache => cache.addAll([...ASSETS])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name === ASSET_CACHE) continue;
      if (LEGACY_CACHES.has(name) || /^(workbox-|next-pwa|alislah-private)/.test(name)) {
        await caches.delete(name);
      } else {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          const url = new URL(request.url);
          if (/\/storage\/v1\//.test(url.pathname) || url.searchParams.has('_rsc') ||
              (url.origin === self.location.origin && /^\/(api|admin|management|ksa|agent|remote|login|track|medical-reports)(\/|$)/.test(url.pathname))) {
            await cache.delete(request);
          }
        }
      }
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (!cacheable(event.request)) return;
  event.respondWith((async () => {
    const cache = await caches.open(ASSET_CACHE);
    const hit = await cache.match(event.request);
    if (hit) return hit;
    const response = await fetch(event.request);
    if (response.ok && response.type === 'basic') await cache.put(event.request, response.clone());
    return response;
  })());
});
