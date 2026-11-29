const version = 'starbond-shell-explore-8';
const shell = ['./','./index.html','./style.css','./planning.js','./archive.js','./zoom.js','./app.js','./atlas.js','./vendor/satellite.js','./data/messier.json','./camera-math.js','./camera.js','./vendor/astronomy.js','./data/stars.json','./data/PROVENANCE.txt','./emblem.png','./manifest.webmanifest'];
self.addEventListener('install', event => event.waitUntil(caches.open(version).then(cache => cache.addAll(shell))));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('starbond-shell-') && key !== version).map(key => caches.delete(key)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !shell.some(path => new URL(path, self.registration.scope).href === url.href)) return;
  event.respondWith(caches.open(version).then(async cache => (await cache.match(event.request)) || fetch(event.request)));
});
