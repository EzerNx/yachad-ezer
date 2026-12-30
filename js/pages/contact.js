// Script de la page contact.html : signaler un problème, proposer une idée, poser une question.
//
// Sécurité et vie privée :
//  · le message passe par la fonction send_contact de la base (contrôles + 3 messages par heure) ;
//  · personne ne peut relire les messages, sauf l'admin ;
//  · les infos techniques (navigateur, appareil) ne partent QUE si la case est cochée,
//    et la personne voit exactement ce qui sera envoyé.
import { sb, t, lang, explain, isRateLimited, onLangChange, WHATSAPP_NUMBER } from "../app.js?v=27";
import { setupHumanCheck, getHumanPass, isHumanCheckError } from "../humain.js?v=27";
setupHumanCheck(document.getElementById("c-human"));

const $ = (id) => document.getElementById(id);
const kind = () => document.querySelector('input[name="c-kind"]:checked')?.value || "bug";

// Une ligne courte et lisible, ex. « Chrome 142 · Android · 412×915 »
function techInfo() {
  const ua = navigator.userAgent;
  const v = (re) => re.exec(ua)?.[1];
  const browser =
    v(/Edg\/(\d+)/) ? "Edge " + v(/Edg\/(\d+)/) :
    v(/SamsungBrowser\/(\d+)/) ? "Samsung Internet " + v(/SamsungBrowser\/(\d+)/) :
    v(/Firefox\/(\d+)/) ? "Firefox " + v(/Firefox\/(\d+)/) :
    v(/Chrome\/(\d+)/) ? "Chrome " + v(/Chrome\/(\d+)/) :
    v(/Version\/(\d+).*Safari/) ? "Safari " + v(/Version\/(\d+).*Safari/) : "?";
  const os =
    /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" :
    /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "?";
  const installed = matchMedia("(display-mode: standalone)").matches ? " · PWA" : "";
  return `${browser} · ${os} · ${screen.width}×${screen.height}${installed}`;
}
$("c-tech-value").textContent = techInfo();

// Les infos techniques sont surtout utiles pour un problème : cochées par défaut seulement dans ce cas
document.querySelectorAll('input[name="c-kind"]').forEach((r) => r.addEventListener("change", () => {
  $("c-tech").checked = kind() === "bug";
}));

// Compteur de caractères (2000 au plus)
const counter = () => { $("c-count").textContent = `${$("c-msg").value.length} / 2000`; };
$("c-msg").addEventListener("input", counter);
counter();

// La page d'où vient la personne, si elle a suivi un lien « Nous contacter » (ex. contact.html?page=membre).
// Seuls des noms connus sont acceptés : un lien piégé ne peut rien glisser dans le formulaire.
const PAGES = { membre: "membre.html", suivi: "suivi.html", connexion: "connexion.html", candidature: "devenir-intercesseur.html", conditions: "conditions.html" };
const from = new URLSearchParams(location.search).get("page");
if (from && Object.hasOwn(PAGES, from)) $("c-page").value = PAGES[from];

let lastError = null;
function showError() {
  if (!lastError) { $("c-err").hidden = true; return; }
  $("c-err").textContent = typeof lastError === "string" ? t(lastError) : explain(lastError);
  $("c-err").hidden = false;
}
const fail = (e) => { lastError = e; showError(); };

$("contactForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  lastError = null; showError();
  if ($("c-site").value) return;   // un robot a rempli le piège : on fait semblant que rien ne s'est passé

  const body = $("c-msg").value.trim();
  const email = $("c-email").value.trim();
  if (body.length < 10) return fail("ct.msg.err");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("join.e.email");
  if (!sb) return fail("f.notconfigured");

  const btn = $("c-btn");
  btn.disabled = true; btn.textContent = t("sending");
  // Anti-robots Cloudflare (même laissez-passer que le formulaire de demande)
  const human = await getHumanPass();
  if (human.missing) { btn.disabled = false; btn.textContent = t("ct.send"); return fail("f.human.err"); }
  const args = {
    p_kind: kind(),
    p_body: body,
    p_email: email || null,
    p_page: $("c-page").value.trim() || null,
    p_tech: $("c-tech").checked ? techInfo() : null,
    p_lang: lang(),
  };
  let { error } = await sb.rpc("send_contact", { ...args, p_pass: human.pass || null });
  // Migration 017 pas encore faite : la fonction n'a que 6 paramètres → on réessaie sans
  if (error && error.code === "PGRST202") ({ error } = await sb.rpc("send_contact", args));
  btn.disabled = false; btn.textContent = t("ct.send");
  if (error) return fail(isRateLimited(error) ? "err.spam" : isHumanCheckError(error) ? "f.human.err" : error);

  $("c-done-p").textContent = t(email ? "ct.done.p" : "ct.done.noreply");
  $("formSection").hidden = true;
  $("doneSection").hidden = false;
  $("doneSection").querySelector("h1").focus?.();
});

$("c-again").addEventListener("click", () => {
  $("contactForm").reset();
  $("c-tech").checked = true;
  counter();
  $("doneSection").hidden = true;
  $("formSection").hidden = false;
});

onLangChange(() => { showError(); counter(); });

// Bouton WhatsApp : ouvre une conversation avec le numéro WhatsApp Business de config.js,
// avec un premier message déjà écrit dans la langue du site. Caché si le numéro est vide.
function setupWhatsApp() {
  const num = String(WHATSAPP_NUMBER || "").replace(/\D/g, "");
  if (num.length < 8) return;
  $("waBox").hidden = false;
  $("waLink").href = "https://wa.me/" + num + "?text=" + encodeURIComponent(t("ct.wa.text"));
}
setupWhatsApp();
onLangChange(setupWhatsApp);
