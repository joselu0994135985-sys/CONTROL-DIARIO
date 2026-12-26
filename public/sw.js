// Solo muestra un aviso cuando no hay internet. No guarda datos financieros en el teléfono.
const CACHE = "aviso-v1";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.add("/sin-conexion.html"))); self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("/sin-conexion.html")));
});
