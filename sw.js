// =====================================================================
//  Service worker : permet d'installer le site comme une application
//  et de l'ouvrir même avec une connexion faible.
//
//  Règles de sécurité :
//   · on ne garde en cache QUE les fichiers du site (HTML, CSS, JS, polices, images)
//   · on ne touche JAMAIS aux appels vers Supabase (les données restent privées)
//   · les pages sont toujours redemandées au réseau d'abord (version la plus récente)
// =====================================================================
const CACHE = "yachad-ezer-v10";   // les vidéos (videos/) ne sont jamais mises en cache : trop lourdes
const ASSETS = [
  "./", "index.html", "suivi.html", "connexion.html", "devenir-intercesseur.html", "mot-de-passe.html",
  "membre.html", "admin.html", "contact.html", "comment-ca-marche.html",
  "css/style.css?v=10", "css/fonts.css?v=10",
  "js/boot.js?v=10", "js/i18n.js?v=10", "js/app.js?v=10", "js/config.js?v=10", "js/vendor/supabase-2.117.3.js",
  "js/pages/accueil.js?v=10", "js/pages/suivi.js?v=10", "js/pages/connexion.js?v=10", "js/pages/candidature.js?v=10",
  "js/pages/mot-de-passe.js?v=10", "js/pages/contact.js?v=10", "js/pages/comment.js?v=10", "js/pages/membre.js?v=10", "js/pages/admin.js?v=10",
  "js/profil.js?v=10", "js/traduire.js?v=10",
  // Les 8 langues supplémentaires : petites, gardées pour l'usage hors ligne
  ...["es", "pt", "sw", "ht", "de", "ru", "zh", "ko"].map((c) => "js/lang/" + c + ".js?v=10"),
  "favicon.svg", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;   // Supabase et autres : pas touché

  if (req.mode === "navigate") {
    // Pages : réseau d'abord, copie locale si hors ligne
    event.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
    );
    return;
  }
  // Fichiers (versionnés) : copie locale d'abord, sinon réseau
  event.respondWith(caches.match(req).then((cached) => cached || fetch(req)));
});
