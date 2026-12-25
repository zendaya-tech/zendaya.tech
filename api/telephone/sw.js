// Garde la page elle-même, pour l'ouvrir sans Internet. Jamais les données.
const NAME = "kora-telephone-1";
const FILES = ["./", "app.js", "base.js", "draw.js", "frame.js", "kora.js", "style.css", "icone.svg", "app.webmanifest"];
self.addEventListener("install", (event) => event.waitUntil(caches.open(NAME).then((kept) => kept.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (event) => event.waitUntil(
  caches.keys().then((names) => Promise.all(names.filter((name) => name !== NAME).map((name) => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith("/telephone/")) return;
  // Le réseau d'abord : une nouvelle version arrive tout de suite.
  event.respondWith(fetch(event.request).then((found) => {
    if (found.ok) {
      const copy = found.clone();
      event.waitUntil(caches.open(NAME).then((kept) => kept.put(event.request, copy)));
    }
    return found;
  }).catch(async () => (await caches.match(event.request, { ignoreSearch: true })) ?? Response.error()));
});
