// 인터넷이 되면 새 자료를 받고 안 되면 저장해 둔 자료로 연다
const CACHE = 'rental-answer-a435a64e';
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'data.json', 'app.css?v=a435a64e', 'guide.js?v=a435a64e', 'find.js?v=a435a64e', 'live.js?v=a435a64e', 'app.js?v=a435a64e', 'manifest.webmanifest', 'icon-192.png'])));
});
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) cache.put(req, res.clone()); return res; });
    const slow = new Promise(r => setTimeout(async () => r(await cache.match(req)), 2500));
    try {
      return (await Promise.race([net, slow])) || (await net);
    } catch (err) {
      return (await cache.match(req)) || Response.error();
    }
  })());
});
