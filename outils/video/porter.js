// Vidéo réseaux 01 : sous-titres incrustés, tirés de contenu.voix ({ t, fin, texte }).
// Appelé à chaque image après le moteur commun (scene.js).
(() => {
  const voix = (window.CONTENU && window.CONTENU.voix) || [];
  const cap = document.querySelector(".caption span");
  const base = window.frame;
  window.frame = (t) => {
    base(t);
    const v = voix.find((l) => t >= l.t && t < (l.fin ?? l.t + 4));
    cap.textContent = v ? v.texte : "";
    cap.parentElement.style.opacity = v ? 1 : 0;
  };
})();
