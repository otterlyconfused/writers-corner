// Network first, so published changes show up without version bumps.
// Falls back to the saved copy when offline or when the network is slow.
const CACHE = 'journal';
const NETWORK_TIMEOUT_MS = 3000;

// Every file the app needs to open offline. Add new files here.
const APP_FILES = [
  './',
  'manifest.webmanifest',
  'css/styles.css',
  'images/linen.webp',
  'images/linen-light.webp',
  'images/linen-dark.webp',
  'images/papyrus-pale.webp',
  'images/papyrus.webp',
  'images/papyrus-dark.webp',
  'images/title.svg',
  'js/app.js',
  'js/backup.js',
  'js/db.js',
  'js/dom.js',
  'js/flow.js',
  'js/grid.js',
  'js/holding.js',
  'js/keyboard.js',
  'js/lock.js',
  'js/motion.js',
  'js/pages.js',
  'js/photos.js',
  'js/place.js',
  'js/settings.js',
  'js/swiping.js',
  'js/tags.js',
  'js/time.js',
  'js/words.js',
  'js/writing.js',
  'vendor/open-sans/open-sans.woff2',
  'vendor/open-sans/open-sans-medium.woff2',
  'vendor/open-sans/open-sans-bold.woff2',
  'vendor/noto-serif/noto-serif.woff2',
  'vendor/noto-serif/noto-serif-medium.woff2',
  'vendor/noto-serif/noto-serif-bold.woff2',
];

// The other fonts to choose from. They never change, so they are only fetched once, and the app works without them.
const FONT_FILES = [
  'vendor/lora/lora.woff2',
  'vendor/eb-garamond/eb-garamond.woff2',
  'vendor/crimson-pro/crimson-pro.woff2',
  'vendor/libre-baskerville/libre-baskerville.woff2',
  'vendor/playfair-display/playfair-display.woff2',
  'vendor/nunito/nunito.woff2',
  'vendor/raleway/raleway.woff2',
  'vendor/montserrat/montserrat.woff2',
  'vendor/quicksand/quicksand.woff2',
  'vendor/josefin-sans/josefin-sans.woff2',
  'vendor/caveat/caveat.woff2',
  'vendor/patrick-hand/patrick-hand.woff2',
  'vendor/indie-flower/indie-flower.woff2',
  'vendor/shadows-into-light/shadows-into-light.woff2',
  'vendor/architects-daughter/architects-daughter.woff2',
  'vendor/gloria-hallelujah/gloria-hallelujah.woff2',
  'vendor/kalam/kalam-light.woff2',
  'vendor/kalam/kalam.woff2',
  'vendor/kalam/kalam-bold.woff2',
  'vendor/handlee/handlee.woff2',
  'vendor/bad-script/bad-script.woff2',
  'vendor/mansalva/mansalva.woff2',
  'vendor/coming-soon/coming-soon.woff2',
  'vendor/nothing-you-could-do/nothing-you-could-do.woff2',
  'vendor/reenie-beanie/reenie-beanie.woff2',
  'vendor/covered-by-your-grace/covered-by-your-grace.woff2',
  'vendor/just-me-again-down-here/just-me-again-down-here.woff2',
  'vendor/waiting-for-the-sunrise/waiting-for-the-sunrise.woff2',
  'vendor/over-the-rainbow/over-the-rainbow.woff2',
  'vendor/la-belle-aurore/la-belle-aurore.woff2',
  'vendor/cedarville-cursive/cedarville-cursive.woff2',
  'vendor/homemade-apple/homemade-apple.woff2',
  'vendor/rock-salt/rock-salt.woff2',
  'vendor/zeyada/zeyada.woff2',
  'vendor/dancing-script/dancing-script.woff2',
  'vendor/sacramento/sacramento.woff2',
  'vendor/satisfy/satisfy.woff2',
  'vendor/cookie/cookie.woff2',
  'vendor/marck-script/marck-script.woff2',
  'vendor/parisienne/parisienne.woff2',
  'vendor/pinyon-script/pinyon-script.woff2',
  'vendor/tangerine/tangerine.woff2',
  'vendor/tangerine/tangerine-bold.woff2',
  'vendor/italianno/italianno.woff2',
  'vendor/petit-formal-script/petit-formal-script.woff2',
  'vendor/great-vibes/great-vibes.woff2',
  'vendor/alex-brush/alex-brush.woff2',
  'vendor/allura/allura.woff2',
  'vendor/courier-prime/courier-prime.woff2',
  'vendor/courier-prime/courier-prime-bold.woff2',
  'vendor/special-elite/special-elite.woff2',
  'vendor/cutive-mono/cutive-mono.woff2',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll(APP_FILES.map((url) => new Request(url, { cache: 'reload' })));
      await Promise.allSettled(FONT_FILES.map(async (url) => {
        if (!await cache.match(url)) await cache.add(url);
      }));
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== location.origin) return;

  const fromNetwork = (async () => {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) {
      const copy = response.clone();
      const cache = await caches.open(CACHE);
      await cache.put(request, copy);
    }
    return response;
  })();

  event.waitUntil(fromNetwork.catch(() => {}));
  event.respondWith(respond(request, fromNetwork));
});

async function respond(request, fromNetwork) {
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
  const response = await Promise.race([fromNetwork.catch(() => undefined), timeout]);
  if (response) return response;

  const cache = await caches.open(CACHE);
  const saved = await cache.match(request, { ignoreSearch: true });
  return saved ?? fromNetwork;
}
