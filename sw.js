// Bei jedem Update nur diese Versionsnummer erhöhen. Sie steht nur hier;
// der Elternbereich liest sie aus dem Cache-Namen.
const VERSION = "2.0.1";
const CACHE = "lesefuchs-v" + VERSION;
const FILES = [
  "./", "index.html", "style.css", "app.js", "words.js", "manifest.webmanifest",
  "icon-192%20(1).png", "icon-512%20(1).png", "icon-maskable-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Erst Cache (offline sofort da), im Hintergrund nichts nachladen –
// neue Versionen kommen über den neuen Cache-Namen.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request))
  );
});
