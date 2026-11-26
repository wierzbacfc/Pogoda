const BUILD_ID = 'development';
const BUILD_ASSETS = [];
const SCOPE = new URL(self.registration.scope);
const CACHE_PREFIX = `pogoda-pwa:${SCOPE.pathname}:`;
const CACHE_NAME = `${CACHE_PREFIX}v73-${BUILD_ID}`;

const STATIC_ASSETS = [
  './',
  './manifest.json',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/weather-3d/cloud.png',
  './icons/weather-3d/cloud_lightning.png',
  './icons/weather-3d/cloud_rain.png',
  './icons/weather-3d/cloud_snow.png',
  './icons/weather-3d/cloud_storm.png',
  './icons/weather-3d/crescent_moon.png',
  './icons/weather-3d/droplet.png',
  './icons/weather-3d/fog.png',
  './icons/weather-3d/moon_cloud.png',
  './icons/weather-3d/snowflake.png',
  './icons/weather-3d/sun.png',
  './icons/weather-3d/sun_cloud.png',
  './icons/weather-3d/sun_rain.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll([...STATIC_ASSETS, ...BUILD_ASSETS])),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const oldCaches = (await caches.keys()).filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME);
    await Promise.all(oldCaches.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

async function fetchManifest(request, cache) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
      return response;
    }
    return (await cache.match(request)) ?? response;
  } catch {
    return (await cache.match(request)) ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE.href)) return;

  const { pathname } = new URL(request.url);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (pathname === `${SCOPE.pathname}manifest.json`) return fetchManifest(request, cache);

    // Keep the shell and its hashed files on the same release until the update is applied.
    if (request.mode === 'navigate' && (pathname === SCOPE.pathname || pathname === `${SCOPE.pathname}index.html`)) {
      return (await cache.match(SCOPE.href)) ?? fetch(request);
    }

    return (await cache.match(request)) ?? fetch(request);
  })());
});
