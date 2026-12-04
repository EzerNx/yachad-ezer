// Script de la page comment-ca-marche.html : choisit la vidéo dans la langue du visiteur.
// Les vidéos sont dans le dossier videos/ (copies « web » produites par outils/video).
// Pour l'instant seulement en français et en anglais : les autres langues voient
// la version anglaise (sous-titrée) en attendant leur voix off.
const DISPONIBLES = ["fr", "en"];

function langueVideo() {
  const l = window.YE.lang();
  return DISPONIBLES.includes(l) ? l : "en";
}

function charger() {
  const l = langueVideo();
  for (const v of document.querySelectorAll("video[data-video]")) {
    const base = "videos/" + v.dataset.video + "-" + l;
    if (v.dataset.lang === l) continue;          // déjà la bonne langue
    v.dataset.lang = l;
    v.pause();
    v.poster = base + "-affiche.jpg";
    v.src = base + "-web.mp4";
    v.textContent = "";                           // retire l'ancienne piste de sous-titres
    const piste = document.createElement("track");
    piste.kind = "subtitles";
    piste.srclang = l;
    piste.label = window.YE.langName(l);
    piste.src = base + ".vtt";
    v.appendChild(piste);
    v.load();
  }
}

charger();
window.addEventListener("ye:lang", charger);
