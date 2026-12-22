/* Star Nav offline cache: everything the app needs, fetched once. Only
   caches named starnav-* are ever deleted: the origin (nyanneaw.github.io)
   is shared with the main site. Bump VERSION when any file changes so
   phones pick up the new set. */
const VERSION = 'starnav-16';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png',
  'fonts/Anuphan.woff2', 'fonts/IBMPlexMono-Regular.woff2', 'fonts/IBMPlexMono-Medium.woff2', 'fonts/Kanit-Black.woff2',
  'js/app.js', 'js/i18n.js', 'js/ui.js', 'js/store.js', 'js/exif.js', 'js/camera.js', 'js/handview.js', 'js/hand.js', 'js/worker.js',
  'js/astro.js', 'js/catalog.js', 'js/detect.js', 'js/solve.js', 'js/locate.js', 'js/dov.js', 'js/budget.js', 'js/synth.js',
  'js/trace.js', 'js/skyphoto.js', 'js/map.js', 'js/method.js', 'js/methoddata.js', 'js/film.js', 'js/globe.js', 'js/starcolor.js', 'js/pole.js', 'js/world.js', 'js/steps.js', 'js/demo.js', 'js/mapscreen.js', 'js/compass.js', 'js/cop.js', 'js/handdiagrams.js',
  'data/stars.json', 'data/eop.json', 'data/dov_th.json', 'data/dov_th.bin', 'data/dov_sim.json', 'data/places_th.bin', 'data/map_th.bin', 'data/world.bin'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('starnav-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
