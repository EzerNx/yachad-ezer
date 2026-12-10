// Ancien service worker de ezernx.github.io/yachad-ezer : il se retire tout seul.
// Les téléphones qui avaient installé l'ancienne version reçoivent ce fichier,
// effacent leurs copies locales, puis rechargent la page, qui redirige vers yachadezer.com.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url);
  })());
});
