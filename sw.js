// =====================================================================
//  Service worker : permet d'installer le site comme une application
//  et de l'ouvrir même avec une connexion faible.
//
//  Règles de sécurité :
//   · on ne garde en cache QUE les fichiers du site (HTML, CSS, JS, polices, images)
//   · on ne touche JAMAIS aux appels vers Supabase (les données restent privées)
//   · les pages sont toujours redemandées au réseau d'abord (version la plus récente)
// =====================================================================
const CACHE = "yachad-ezer-v25";   // les vidéos (videos/) ne sont jamais mises en cache : trop lourdes
const ASSETS = [
  // Les pages sont gardées SANS « .html » : Cloudflare Pages sert /contact directement,
  // alors que /contact.html y renvoie une redirection, qu'un service worker ne peut pas
  // resservir depuis son cache. GitHub Pages accepte aussi les adresses sans « .html ».
  "./", "suivi", "connexion", "devenir-intercesseur", "mot-de-passe",
  "membre", "admin", "contact", "comment-ca-marche", "conditions",
  "css/style.css?v=25", "css/fonts.css?v=25",
  "js/boot.js?v=25", "js/i18n.js?v=25", "js/app.js?v=25", "js/config.js?v=25", "js/vendor/supabase-2.117.3.js",
  "js/pages/accueil.js?v=25", "js/pages/suivi.js?v=25", "js/pages/connexion.js?v=25", "js/pages/candidature.js?v=25",
  "js/pages/mot-de-passe.js?v=25", "js/pages/contact.js?v=25", "js/pages/comment.js?v=25", "js/pages/conditions.js?v=25", "js/pages/membre.js?v=25", "js/pages/admin.js?v=25",
  "js/profil.js?v=25", "js/traduire.js?v=25", "js/partage.js?v=25", "js/categories.js?v=25", "js/mes-categories.js?v=25", "js/installer.js?v=25", "js/humain.js?v=25",
  // Les 8 langues supplémentaires : petites, gardées pour l'usage hors ligne
  ...["es", "pt", "sw", "ht", "de", "ru", "zh", "ko"].map((c) => "js/lang/" + c + ".js?v=25"),
  "favicon.svg", "icons/icon-192.png", "icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((a) => fetchPage(a).then(async (res) => {
        if (!res.ok) throw new Error("précache : " + a + " " + res.status);
        // Une page arrivée par une redirection ne peut pas être resservie telle quelle :
        // on en garde une copie « propre » (même contenu, sans la trace de redirection).
        const clean = res.redirected ? new Response(await res.blob(), { status: 200, headers: res.headers }) : res;
        return c.put(a, clean);
      }))))
      .then(() => self.skipWaiting())
  );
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
    // Pages : réseau d'abord, copie locale si hors ligne.
    // On range chaque page sous son nom sans « .html » (voir ASSETS), et on ne garde
    // jamais une redirection : seulement une vraie page reçue directement (200).
    const key = pageKey(url);
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(key, copy));
          }
          return res;
        })
        .catch(() => caches.match(key, { ignoreSearch: true }).then((r) => r || caches.match(new URL("./", self.registration.scope).href)))
    );
    return;
  }
  // Fichiers (versionnés) : copie locale d'abord, sinon réseau
  event.respondWith(caches.match(req).then((cached) => cached || fetch(req)));
});

// « /yachad-ezer/contact.html » et « /contact » → la même clé : « …/contact » ; l'accueil → « …/ ».
function pageKey(url) {
  const u = new URL(url.pathname.replace(/\.html$/, "").replace(/\/index$/, "/"), url.origin);
  return u.href;
}

// Une page sans « .html » (ex. « contact ») : si l'hébergeur ne la connaît pas sous ce nom,
// on la demande avec « .html ». Ainsi l'installation marche sur tous les hébergeurs.
function fetchPage(a) {
  const isPage = a !== "./" && !a.includes(".");
  return fetch(a).then((res) => (res.ok || !isPage ? res : fetch(a + ".html")));
}
