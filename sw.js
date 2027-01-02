const CACHE_NAME = 'battleships-cache-20270102.3';
const ASSETS = [
  './',
  './index.html',
  './salvo.html',
  './manifest.json',
  './css/styles.css',
  './css/salvo.css',
  './js/rules.js',
  './js/placement.js',
  './js/state.js',
  './js/ai.js',
  './js/ships-svg.js',
  './js/sfx-data.js',
  './js/audio.js',
  './js/cannon.js',
  './js/vendor/jsqr.min.js',
  './js/qr-lite.js',
  './js/p2p-rtc.js',
  './js/p2p-ui.js',
  './js/app.js',
  './js/salvo-rules.js',
  './js/salvo-placement.js',
  './js/salvo-state.js',
  './js/salvo-ai.js',
  './js/salvo-ships-svg.js',
  './js/salvo-sea-fx.js',
  './js/salvo-app.js',
  './assets/ocean-400m.jpg',
  './assets/wave.gif',
  './assets/wave-2.gif',
  './assets/wave-3.gif',
  './assets/fire-atlas.webp',
  './assets/ships/modern-carrier.png',
  './assets/ships/modern-battleship.png',
  './assets/ships/modern-cruiser.png',
  './assets/ships/modern-submarine.png',
  './assets/ships/modern-corvette.png',
  './assets/ships/modern-destroyer.png',
  './assets/ships/modern-patrol.png',
  './assets/ships/classic-carrier.png',
  './assets/ships/classic-battleship.png',
  './assets/ships/classic-cruiser.png',
  './assets/ships/classic-submarine.png',
  './assets/ships/classic-corvette.png',
  './assets/ships/classic-destroyer.png',
  './assets/ships/classic-patrol.png',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          ASSETS.map((url) =>
            fetch(new Request(url, { cache: 'no-cache' }))
              .then((res) => (res && res.ok ? cache.put(url, res) : null))
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

// Network-first with ETag revalidation (bypasses GitHub Pages' 10-min HTTP max-age=600)
// and seamless offline cache fallback.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic' && !reqUrl.search) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(event.request, { ignoreSearch: true })
          .then((cached) => cached || caches.match('./index.html'))
      )
  );
});
