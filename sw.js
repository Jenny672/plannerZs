// Keeps a copy of the app on the device so it opens offline. Online, the newest version wins.
const CACHE = 'planner-11', FILES = ["./", "index.html", "app.js", "firebase.js", "styles.css", "config.js", "manifest.webmanifest", "turtle-192.png", "vollkorn-latin-600-normal.woff2", "vollkorn-latin-ext-600-normal.woff2", "libre-franklin-latin-400-normal.woff2", "libre-franklin-latin-ext-400-normal.woff2", "libre-franklin-latin-600-normal.woff2", "libre-franklin-latin-ext-600-normal.woff2"];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('planner-') && n !== CACHE).map(n => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), old = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!old) return net;
    return Promise.race([net.then(r => r.ok ? r : old).catch(() => old), new Promise(r => setTimeout(() => r(old), 2500))]);
  })());
});
