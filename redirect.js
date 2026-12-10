// Yachad Ezer a déménagé sur https://yachadezer.com
// On garde le chemin, les paramètres et surtout la partie après « # »
// (le lien de suivi privé #t=… et les liens de connexion en ont besoin).
(function () {
  var path = location.pathname.replace(/^\/yachad-ezer/, "") || "/";
  location.replace("https://yachadezer.com" + path + location.search + location.hash);
})();
