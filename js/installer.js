// Bouton « Installer l'application » (pied de page de l'accueil).
// Android et ordinateur (Chrome, Edge) : le navigateur annonce qu'il peut installer le site
// (évènement beforeinstallprompt) ; on montre alors le bouton.
// iPhone et iPad : Safari n'a pas cet évènement ; le bouton explique comment faire à la main.
export function setupInstall(btn, hint) {
  if (!btn) return;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (standalone) return;   // déjà installée : rien à proposer

  let deferred = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();      // on garde l'invitation pour le clic sur notre bouton
    deferred = e;
    btn.hidden = false;
  });
  window.addEventListener("appinstalled", () => { btn.hidden = true; if (hint) hint.hidden = true; deferred = null; });

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);   // iPad récent se présente comme un Mac
  if (ios) btn.hidden = false;

  btn.addEventListener("click", async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null;
      btn.hidden = true;
    } else if (hint) {
      hint.hidden = !hint.hidden;
    }
  });
}
