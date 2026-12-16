/**
 * service-worker.js
 * Makes CampusConnect work offline and installable.
 *
 * Strategy:
 *   - App shell (HTML, CSS, JS modules, fonts, icons, stamps): cache-first.
 *     They are stored on install and served from the cache after that.
 *   - sample-data.json: network-first, falling back to the cache, so event
 *     data is fresh when online and still available offline.
 *   - Posters: cached the first time they load (they may not exist yet, so
 *     they are not part of the pre-cache list, which must never fail).
 *
 * !!! IMPORTANT: BUMP THE CACHE VERSION AFTER EVERY CHANGE !!!
 * Because the app shell is served cache-first, users keep seeing the OLD
 * files until this version string changes. Change 'campusconnect-v1' to
 * 'campusconnect-v2' (and so on) whenever you edit any file, then reload
 * twice. The activate step below deletes the old cache.
 */
const CACHE = 'campusconnect-v31';

const FIREBASE_SDK_URLS = [
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js',
  'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js',
];

/** Files the app needs to start offline. Keep this list in sync with the project. */
const APP_SHELL = [
  './',
  'index.html',
  'manifest.json',
  'sample-data.json',
  'css/styles.css',
  'js/app.js',
  'js/pwa.js',
  'js/store.js',
  'js/data.js',
  'js/firebase-config.js',
  'js/firebase.js',
  'js/utils.js',
  'js/recommend.js',
  'js/calendar.js',
  'js/actions.js',
  'js/components/icons.js',
  'js/components/toast.js',
  'js/components/eventCard.js',
  'js/components/layout.js',
  'js/components/qr.js',
  'js/components/posterMotion.js',
  'js/components/posterUpload.js',
  'js/components/scrollFade.js',
  'js/components/backdropMotion.js',
  'js/components/tour.js',
  'js/screens/setup.js',
  'js/screens/discover.js',
  'js/screens/event.js',
  'js/screens/clubs.js',
  'js/screens/club.js',
  'js/screens/myEvents.js',
  'js/screens/passport.js',
  'js/screens/profile.js',
  'js/screens/create.js',
  'js/screens/dashboard.js',
  'js/screens/checkin.js',
  'js/screens/scan.js',
  'vendor/qrcode.mjs',
  'fonts/inter-latin-400-normal.woff2',
  'fonts/inter-latin-500-normal.woff2',
  'fonts/inter-latin-600-normal.woff2',
  'fonts/inter-latin-700-normal.woff2',
  'fonts/fraunces-latin-600-normal.woff2',
  'fonts/fraunces-latin-700-normal.woff2',
  'fonts/space-mono-latin-400-normal.woff2',
  'fonts/space-mono-latin-700-normal.woff2',
  'fonts/grenze-gotisch-latin-700-normal.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/nav/discover.svg',
  'icons/nav/clubs.svg',
  'icons/nav/my-events.svg',
  'icons/nav/passport.svg',
  'icons/nav/profile.svg',
  'icons/nav/dashboard.svg',
  'icons/nav/create.svg',
  'icons/ui/back.svg',
  'icons/ui/share.svg',
  'icons/ui/calendar.svg',
  'icons/ui/pin.svg',
  'icons/ui/ticket.svg',
  'icons/ui/bookmark.svg',
  'icons/ui/search.svg',
  'icons/ui/chevron.svg',
  'icons/ui/clock.svg',
  'icons/ui/join.svg',
  'icons/ui/bell.svg',
  'posters/open-mic-night.png',
  'posters/praise-thee.png',
  'posters/pixel-art-jam.png',
  // animated poster layers (posterMotion.js)
  'posters/anim/open-mic-mic.png',
  'posters/anim/open-mic-ribbons.svg',
  'posters/anim/open-mic-echo-inner.svg',
  'posters/anim/open-mic-echo-middle.svg',
  'posters/anim/open-mic-echo-outer.svg',
  'posters/anim/praise-thee-sky.png',
  'posters/anim/pixel-art-jam-arm-1.png',
  'posters/anim/pixel-art-jam-arm-2.png',
  'posters/anim/pixel-art-jam-mage.png',
  'posters/anim/pixel-art-jam-mage-raised.png',
  'posters/anim/pixel-art-jam-mage-eyes.png',
  'posters/anim/pixel-art-jam-challenger.png',
  'stamps/tech.png',
  'stamps/career.png',
  'stamps/music.png',
  'stamps/sports.png',
  'stamps/faith.png',
  'stamps/arts.png',
  'stamps/entrepreneurship.png',
  'stamps/academic-talks.png',
];

// Install: download the app shell into the cache, then activate straight away.
// cache: 'reload' skips the browser's HTTP cache, so a new version never
// stores an old copy of a file (such as a re-exported poster).
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async (cache) => {
        await cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' })));
        await Promise.allSettled(FIREBASE_SDK_URLS.map((url) => cache.add(new Request(url, { mode: 'cors' }))));
      })
      .then(() => self.skipWaiting()),
  );
});

// Activate: delete caches from older versions, then take control of open pages.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Network first: try the network, keep a copy, use the cache if offline. */
async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    throw err;
  }
}

/** Cache first: use the cached copy if there is one, otherwise fetch and store it. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request, { cache: 'reload' });
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Cache pinned Firebase gstatic SDK files for offline use, but never cache
  // Firestore, Auth, or other external API requests.
  if (url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/13.5.1/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (url.origin !== self.location.origin) return; // Firestore, Auth, Google Maps, WhatsApp go straight to the network

  // Setup pages in tools/ are separate pages, not part of the app shell.
  if (url.pathname.startsWith(new URL('tools/', self.registration.scope).pathname)) return;

  if (url.pathname.endsWith('/sample-data.json')) {
    event.respondWith(networkFirst(request));
    return;
  }

  // Page loads (including ?role=exec links): serve the cached app shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('index.html').then((cached) => cached || fetch(request)),
    );
    return;
  }

  event.respondWith(cacheFirst(request));
});
