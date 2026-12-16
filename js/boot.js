// Lancé tout en haut de chaque page, AVANT l'affichage :
// applique le thème et la langue choisis, pour éviter un « flash » de la mauvaise couleur.
// Si la langue n'est ni le français ni l'anglais, on commence tout de suite
// à télécharger son fichier (js/lang/<code>.js) : il arrive plus vite.
(function () {
  // Anti-« clickjacking » : un autre site ne doit pas pouvoir afficher Yachad Ezer
  // en cachette dans un cadre pour piéger les clics. GitHub Pages ne permet pas
  // l'en-tête HTTP qui l'interdit (frame-ancestors) : on le fait ici en attendant.
  if (window.self !== window.top) {
    document.documentElement.style.display = "none";
    try {
      window.top.location.replace(window.self.location.href);
    } catch (e) {
      /* cadre bloqué : la page reste cachée */
    }
    return;
  }
  var LANGS = ["fr", "en", "es", "pt", "sw", "ht", "de", "ru", "zh", "ko"];
  var HTML = { fr: "fr-CA", en: "en-CA", pt: "pt-BR", zh: "zh-Hans" };
  try {
    var theme = localStorage.getItem("ye-theme");
    if (theme === "dark" || theme === "light")
      document.documentElement.setAttribute("data-theme", theme);
  } catch (e) {}
  var lang = null;
  try {
    lang = localStorage.getItem("ye-lang");
  } catch (e) {}
  if (LANGS.indexOf(lang) < 0) {
    lang = "en"; // aucune de nos langues : l’anglais est le plus partagé
    var wanted =
      navigator.languages && navigator.languages.length
        ? navigator.languages
        : [navigator.language || "fr"];
    for (var i = 0; i < wanted.length; i++) {
      var c = String(wanted[i] || "")
        .toLowerCase()
        .split("-")[0];
      if (LANGS.indexOf(c) >= 0) {
        lang = c;
        break;
      }
    }
  }
  document.documentElement.lang = HTML[lang] || lang;
  if (lang !== "fr" && lang !== "en") {
    var s = document.createElement("script");
    s.id = "ye-pack-" + lang;
    s.src = "js/lang/" + lang + ".js?v=18";
    document.head.appendChild(s);
  }
})();
