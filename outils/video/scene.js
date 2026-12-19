// =====================================================================
//  Le « moteur » de la vidéo, dans la page scene.html.
//
//  Idée clé : une vidéo n'est qu'une suite d'images. Ici, chaque mouvement
//  est une animation CSS. Au lieu de la laisser jouer toute seule, on la met
//  en PAUSE et on la place à un instant précis : frame(2.5) dessine
//  exactement l'image de la seconde 2,5. Le script generer.mjs appelle
//  frame() 30 fois par seconde de vidéo et photographie la page à chaque fois.
//  Résultat : une vidéo parfaitement fluide, même sur un ordinateur lent.
//
//  Le même moteur sert à toutes les vidéos : chaque scène dit sa durée
//  (<body data-duree="53">) et ses moments d'aperçu (data-apercu="3.5 8.5 …").
// =====================================================================

const DUREE = Number(document.body.dataset.duree) || 53;   // durée totale, en secondes
window.DUREE = DUREE;
document.documentElement.style.setProperty("--duree", DUREE);

const SVG = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

// ---------- 1. Les textes (contenu/<langue>.json, fourni par generer.mjs) ----------
// Un mot entre {accolades} est mis en valeur (doré, italique).
function remplir(contenu) {
  const lire = (cle) => cle.split(".").reduce((o, k) => (o == null ? o : o[k]), contenu);
  document.querySelectorAll("[data-k]").forEach((el) => {
    const texte = lire(el.dataset.k);
    if (typeof texte !== "string") throw new Error("Texte manquant dans le fichier de contenu : " + el.dataset.k);
    el.replaceChildren();
    // « Un {code}, jamais un nom » → "Un ", <em>code</em>, ", jamais un nom"
    texte.split(/(\{[^}]*\})/).forEach((morceau) => {
      if (!morceau) return;
      if (morceau.startsWith("{")) {
        const em = document.createElement("em");
        em.textContent = morceau.slice(1, -1);
        el.append(em);
      } else {
        el.append(morceau);
      }
    });
  });
  if (contenu.langue) document.documentElement.lang = contenu.langue;
}

// ---------- 2. Les dessins ----------
function logo(svg) {
  svg.append(svgEl("rect", { width: 64, height: 64, rx: 16, fill: "#1E2A57" }));
  const g = svgEl("g", { class: "flame" });
  g.append(svgEl("path", { d: "M32 7c7 11 16 19 15 33-1 10-7 17-15 17s-15-7-15-17c0-9 7-14 10-24 2 5 4 7 5 9 1-6 1-12 0-18z", fill: "#E7B85A" }));
  g.append(svgEl("path", { d: "M32 30c4 6 8 10 7 16-1 5-4 8-7 8s-7-3-7-8c0-5 4-8 7-16z", fill: "#FBF1DC" }));
  svg.append(g);
}
function coche(el) {
  const svg = svgEl("svg", { viewBox: "0 0 24 24" });
  svg.append(svgEl("path", { d: "M5 12l5 5 9-10" }));
  el.append(svg);
}
// Une personne qui lève les mains (la même silhouette que sur le site)
function personne(x, y, taille, arriere, decalage) {
  const g = svgEl("g", { class: "p" + (arriere ? " b" : ""), transform: `translate(${x} ${y}) scale(${taille})` });
  g.append(svgEl("circle", { cx: 0, cy: -80, r: 11 }));
  g.append(svgEl("path", { d: "M-15,-64 Q0,-70 15,-64 L23,0 L-23,0 Z" }));
  for (const [cote, dx] of [["l", -13], ["r", 13]]) {
    const epaule = svgEl("g", { transform: `translate(${dx} -61)` });
    epaule.append(svgEl("line", { class: "arm " + cote, x1: 0, y1: 0, x2: 0, y2: 34, style: `animation-delay:${decalage}s` }));
    g.append(epaule);
  }
  return g;
}
function dessiner() {
  document.querySelectorAll("[data-logo]").forEach(logo);
  document.querySelectorAll("[data-check]").forEach(coche);

  // Étincelles qui montent (positions fixes : la vidéo est identique à chaque génération)
  const sparks = document.getElementById("sparks");
  for (let i = 0; sparks && i < 26; i++) {
    const s = document.createElement("i");
    s.className = "spark";
    s.style.left = 60 + ((i * 397) % 960) + "px";
    s.style.top = 1100 + ((i * 211) % 700) + "px";
    s.style.animationDelay = -((i * 0.73) % 9) + "s";
    s.style.transform = "scale(" + (0.6 + (i % 5) * 0.2) + ")";
    sparks.append(s);
  }

  // La foule : visible au début, discrète pendant les écrans, revient à la fin
  const foule = document.getElementById("praise");
  if (!foule) return;   // certaines vidéos n'ont pas la foule
  [120, 300, 480, 660, 840, 1000].forEach((x, i) => foule.append(personne(x, 470, 1.9, true, -i * 0.7)));
  [40, 220, 400, 580, 760, 940, 1080].forEach((x, i) => foule.append(personne(x, 540, 2.5, false, -i * 0.45)));
  foule.animate(
    [{ opacity: 1 }, { opacity: 1, offset: 0.08 }, { opacity: 0.25, offset: 0.12 }, { opacity: 0.25, offset: 0.86 }, { opacity: 1 }],
    { duration: DUREE * 1000, fill: "both" });
}

// ---------- 3. Dessiner l'image de l'instant t (en secondes) ----------
window.frame = (t) => {
  // Texte qui s'écrit lettre par lettre (data-cps = caractères par seconde)
  document.querySelectorAll(".type").forEach((el) => {
    if (!el.dataset.full) el.dataset.full = el.textContent;
    const n = Math.max(0, Math.floor((t - Number(el.dataset.t0)) * Number(el.dataset.cps)));
    el.textContent = el.dataset.full.slice(0, n);
  });
  // Compteur qui monte de 0 à data-to
  document.querySelectorAll(".count").forEach((el) => {
    const p = Math.min(1, Math.max(0, (t - Number(el.dataset.t0)) / Number(el.dataset.dur)));
    el.textContent = String(Math.round(p * Number(el.dataset.to)));
  });
  // Toutes les animations CSS : en pause, placées à l'instant t
  document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t * 1000; });
};

// ---------- Démarrage ----------
// generer.mjs attend window.pret avant de photographier quoi que ce soit.
window.APERCU = (document.body.dataset.apercu || "").split(/\s+/).filter(Boolean).map(Number);
window.pret = (async () => {
  remplir(window.CONTENU || {});
  dessiner();
  await document.fonts.ready;
  window.frame(0);
  return DUREE;
})();
