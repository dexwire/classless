// Offline support. Always tries the network first so updates show up at once,
// and falls back to the last copy when there is no connection.
const CACHE = 'classless-v22';
const FILES = [
  './', 'css/app.css', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'js/app.js', 'js/game.js', 'js/world.js', 'js/powers.js', 'js/gear.js', 'js/goods.js', 'js/market.js', 'js/decide.js', 'js/meet.js', 'js/atlas.js', 'js/town.js', 'js/atlasart.js', 'js/atlasview.js', 'js/worldmap.js', 'js/places.js', 'js/board.js', 'js/art.js', 'js/net.js', 'js/voice.js', 'js/traits.js', 'js/rules.js', 'js/dice.js', 'js/dieshape.js', 'js/dm.js', 'js/campaign.js', 'js/bestiary.js', 'js/dungeon.js', 'js/ideas.js', 'js/stories.js', 'js/dmicons.js', 'js/sigil.js', 'js/icons.js', 'js/tree.js', 'js/store.js', 'js/cloud.js', 'js/config.js', 'vendor/cloud.js',
  'fonts/grenze-gotisch-latin-wght-normal.woff2', 'fonts/alegreya-sans-latin-400-normal.woff2', 'fonts/alegreya-sans-latin-700-normal.woff2', 'fonts/alegreya-sans-latin-800-normal.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('classless-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Leaves sign-in and database traffic alone.
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.search) return;
  event.respondWith(fetch(event.request).then((response) => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(event.request, copy)); }
    return response;
  }).catch(async () => (await caches.match(event.request)) || (event.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
