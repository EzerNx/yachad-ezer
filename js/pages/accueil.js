// Script de la page index.html (page publique)
import { sb, configured, showConfigWarning, t, lang, onLangChange, h, relDate,
         isRateLimited, randomToken, sha256Hex, copyText, PRIVACY_OFFICER } from "../app.js?v=28";
import { setupInstall } from "../installer.js?v=28";
import { setupHumanCheck, getHumanPass, isHumanCheckError } from "../humain.js?v=28";

const $ = (id) => document.getElementById(id);
const loadedAt = Date.now();
let lastWantsContact = null;
showConfigWarning($("prayerForm"));
setupHumanCheck($("f-human"));

// ---------- Responsable Loi 25 (vient de config.js) ----------
function renderOfficer() {
  const box = $("officer");
  box.textContent = "";
  if (PRIVACY_OFFICER.email) {
    box.append(h("b", {}, PRIVACY_OFFICER.name || t("privacy.officer.title")), " · ",
      h("a", { href: "mailto:" + PRIVACY_OFFICER.email }, PRIVACY_OFFICER.email));
  } else {
    box.append(h("b", {}, t("privacy.officer.missing")));
  }
}
renderOfficer();

// ---------- Formulaire ----------
const text = $("f-text");

// Langue de la demande : par défaut celle du site, la personne peut la changer.
// (Les noms des langues sont écrits dans chaque langue : « Español », « 한국어 »…)
const langSel = $("f-lang");
let langTouched = false;
function fillLangs() {
  langSel.replaceChildren(...window.YE.langs().map((c) => h("option", { value: c, lang: c }, window.YE.langName(c))));
  if (!langTouched) langSel.value = lang();
}
langSel.addEventListener("change", () => { langTouched = true; });
fillLangs();
text.addEventListener("input", () => { $("charCount").textContent = text.value.length + " / 1500"; });
$("f-wantContact").addEventListener("change", (e) => { $("contactBox").hidden = !e.target.checked; });
// Moyen de contact choisi : « courriel », « telephone » ou « whatsapp »
const via = () => document.querySelector('input[name="via"]:checked')?.value || "courriel";
document.querySelectorAll('input[name="via"]').forEach((r) => r.addEventListener("change", () => {
  const phone = via() !== "courriel";
  $("telField").hidden = !phone;
  $("mailField").hidden = phone;
  $("waHint").hidden = via() !== "whatsapp";
  $("f-tel").placeholder = via() === "whatsapp" ? "+1 450 555 0123" : "450 555-0123";
}));

// Validation : on vérifie ici pour aider la personne,
// et la base revérifie (contraintes CHECK) pour la sécurité.
const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const telOk = (v) => { const d = v.replace(/\D/g, ""); return d.length >= 10 && d.length <= 15; };
// WhatsApp : format international obligatoire (+ indicatif), seul format compris par un lien wa.me
const waOk = (v) => /^\+[0-9][0-9 ().-]{6,20}$/.test(v) && telOk(v);
const show = (id, on) => { $(id).hidden = !on; return on; };

function validate() {
  let bad = false;
  bad = show("err-text", text.value.trim().length < 5) || bad;
  if ($("f-wantContact").checked) {
    const m = via();
    const val = (m === "courriel" ? $("f-email") : $("f-tel")).value.trim();
    bad = show("err-contact", !(m === "courriel" ? emailOk(val) : m === "whatsapp" ? waOk(val) : telOk(val))) || bad;
    // data-i18n : le bon message reste affiché si la personne change de langue ensuite
    $("err-contact").dataset.i18n = m === "whatsapp" ? "contact.err.wa" : "contact.err";
    $("err-contact").textContent = t($("err-contact").dataset.i18n);
    bad = show("err-consentContact", !$("f-consentContact").checked) || bad;
  } else {
    show("err-contact", false); show("err-consentContact", false);
  }
  bad = show("err-consent", !$("f-consent").checked) || bad;
  bad = show("err-age", !$("f-age").checked) || bad;
  return !bad;
}

function thanksText() {
  if (lastWantsContact === null) return;
  $("thanksText").textContent = t(lastWantsContact ? "thanks.contact" : "thanks.nocontact");
}

function finish(wantsContact, followUrl) {
  lastWantsContact = wantsContact;
  thanksText();
  $("followBox").hidden = !followUrl;
  if (followUrl) {
    $("followUrl").value = followUrl;
    $("followOpen").href = followUrl;
  }
  $("prayerForm").reset();
  langTouched = false;
  langSel.value = lang();
  $("contactBox").hidden = true;
  $("charCount").textContent = "0 / 1500";
  $("formSection").hidden = true;
  $("thanks").hidden = false;
  $("thanks").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "center" });
  $("thanksTitle").focus({ preventScroll: true });   // les lecteurs d'écran annoncent la confirmation
}

function sendError(key) {
  const el = $("err-send");
  el.setAttribute("data-i18n", key);
  el.textContent = t(key);
  show("err-send", true);
}

$("prayerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  show("err-send", false);
  if (!validate()) {
    document.querySelector(".err:not([hidden])")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const wants = $("f-wantContact").checked;

  // Anti-robot simple : champ piège rempli, ou envoi en moins de 3 secondes.
  // (La base a aussi son propre anti-spam : 5 envois par heure et par personne.)
  if ($("f-website").value || Date.now() - loadedAt < 3000) { finish(wants, null); return; }

  if (!configured || !sb) { sendError("f.notconfigured"); return; }

  const btn = $("submitBtn");
  btn.disabled = true; btn.textContent = t("sending");
  try {
    // Anti-robots Cloudflare (si la clé de site est dans config.js)
    const human = await getHumanPass();
    if (human.missing) { sendError("f.human.err"); return; }

    // On crée l'identifiant ici pour pouvoir y rattacher l'identité juste après.
    const id = crypto.randomUUID();
    const needs = [...document.querySelectorAll('input[name="need"]:checked')].map((i) => i.value);

    // Lien de suivi : le jeton reste chez la personne, la base ne reçoit que son empreinte.
    const token = randomToken();
    const followHash = await sha256Hex(token);

    const row = {
      id,
      body: text.value.trim(),
      needs: needs.length ? needs : ["priere"],
      wants_contact: wants,
      age_confirmed: true,
      lang: langSel.value || lang(),
      follow_hash: followHash,
      category: $("f-cat").value || "autre",
    };
    if (human.pass) row.human_pass = human.pass;
    let { error } = await sb.from("prayer_requests").insert(row);
    let followUrl = new URL("suivi.html#t=" + token, location.href).href;
    // Si la migration 016 n'est pas encore faite, on envoie sans le laissez-passer.
    if (error && error.code === "PGRST204" && /human_pass/.test(error.message || "")) {
      delete row.human_pass;
      ({ error } = await sb.from("prayer_requests").insert(row));
    }
    // Si la migration 002 n'est pas encore faite, on envoie sans les nouvelles colonnes.
    // Si la migration 010 n'est pas encore faite, on envoie sans la catégorie.
    if (error && error.code === "PGRST204" && /category/.test(error.message || "")) {
      delete row.category;
      ({ error } = await sb.from("prayer_requests").insert(row));
    }
    if (error && error.code === "PGRST204") {
      delete row.lang; delete row.follow_hash; followUrl = null;
      ({ error } = await sb.from("prayer_requests").insert(row));
    }
    if (error) throw error;

    const firstName = $("f-name").value.trim();
    if (firstName || wants) {
      const m = via();
      const { error: e2 } = await sb.from("request_private").insert({
        request_id: id,
        first_name: firstName,
        contact_method: wants ? m : null,
        contact_value: wants ? (m === "courriel" ? $("f-email") : $("f-tel")).value.trim() : null,
        contact_consent_at: wants ? new Date().toISOString() : null,
      });
      if (e2) throw e2;
    }
    finish(wants, followUrl);
  } catch (err) {
    console.error(err);
    sendError(isRateLimited(err) ? "err.spam" : isHumanCheckError(err) ? "f.human.err" : "f.send.err");
  } finally {
    btn.disabled = false; btn.textContent = t("f.submit");
  }
});

$("followCopy").addEventListener("click", () =>
  copyText($("followUrl").value, $("followUrl"), t("follow.copied"), t("follow.copySel")));

$("againBtn").addEventListener("click", () => {
  $("thanks").hidden = true;
  $("formSection").hidden = false;
  text.focus();
});

// ---------- Compteur « prières offertes cette semaine » ----------
// La base ne renvoie qu'un nombre (migration 012). En dessous de 5, on n'affiche rien :
// un petit chiffre découragerait plus qu'il n'encouragerait.
let prayersWeek = 0;
function renderCount() {
  const show = prayersWeek >= 5;
  $("heroCount").hidden = !show;
  if (show) $("heroCountText").textContent = t("count.week", { n: prayersWeek.toLocaleString(document.documentElement.lang || undefined) });
}
async function loadCount() {
  if (!sb) return;
  const { data, error } = await sb.rpc("prayers_this_week");
  if (error || typeof data !== "number") return;   // migration 012 pas encore faite : rien à afficher
  prayersWeek = data;
  renderCount();
}
loadCount();

// ---------- Bouton « Confier une demande » collant (téléphone) ----------
// Visible seulement quand ni les boutons du haut de page ni le formulaire ne sont à l'écran.
function reduceMotion() { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
const sticky = $("stickyCta");
if (sticky && "IntersectionObserver" in window) {
  const seen = new Map();
  const update = () => {
    const on = [...seen.values()].every((v) => !v);
    sticky.classList.toggle("on", on);
    sticky.setAttribute("aria-hidden", String(!on));
    sticky.tabIndex = on ? 0 : -1;
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => seen.set(e.target, e.isIntersecting));
    update();
  }, { threshold: 0 });
  [document.querySelector(".hero .cta"), $("demande")].forEach((el) => { if (el) { seen.set(el, true); io.observe(el); } });
  sticky.addEventListener("click", (e) => {
    e.preventDefault();
    $("demande").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
    setTimeout(() => text.focus({ preventScroll: true }), reduceMotion() ? 0 : 500);
  });
}

// Lien « Confidentialité » du pied de page : on ouvre le détail complet.
function openPrivacyIfAsked() { if (location.hash === "#confidentialite") $("privacyAll").open = true; }
window.addEventListener("hashchange", openPrivacyIfAsked);
openPrivacyIfAsked();
// ---------- Verset du jour ----------
// L'admin prépare les versets (migration 013). La base ne montre que ceux dont la date est arrivée.
// On prend le plus récent dans la langue du visiteur ; s'il date d'aujourd'hui, il remplace
// le verset habituel. Sinon (ou si la table n'existe pas encore), on garde le verset habituel.
let verses = [];
const band = $("verseBand");
const usual = band ? [band.querySelector("blockquote").cloneNode(true), band.querySelector("cite").cloneNode(true)] : null;
function todayIso() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function renderVerse() {
  if (!band) return;
  const v = verses.find((x) => x.lang === lang() && x.verse_date === todayIso());
  const quote = band.querySelector("blockquote"), cite = band.querySelector("cite");
  $("verseToday").hidden = !v;
  if (v) {
    quote.removeAttribute("data-i18n"); cite.removeAttribute("data-i18n");
    quote.textContent = v.body; quote.lang = v.lang;
    cite.textContent = v.reference;
  } else {
    quote.replaceWith(usual[0].cloneNode(true)); cite.replaceWith(usual[1].cloneNode(true));
    band.querySelector("blockquote").textContent = t("v.gal");
    band.querySelector("cite").textContent = t("v.gal.ref");
  }
}
async function loadVerse() {
  if (!sb) return;
  const { data, error } = await sb.from("daily_verses")
    .select("verse_date, lang, body, reference")
    .order("verse_date", { ascending: false }).limit(20);
  if (error) return;   // migration 013 pas encore faite : on garde le verset habituel
  verses = data || [];
  renderVerse();
}
loadVerse();

setupInstall($("installBtn"), $("installHint"));

// ---------- Témoignages publiés ----------
let testimonies = [];
function renderTestimonies() {
  const section = $("temoignages");
  section.hidden = testimonies.length === 0;
  $("tstList").replaceChildren(...testimonies.map((x) => h("figure", { class: "tst", lang: x.lang || "fr" },
    h("blockquote", {}, x.body),
    h("figcaption", {}, (x.display_name || t("tst.anon")) + " · " + relDate(x.published_at)))));
}
async function loadTestimonies() {
  if (!sb) return;
  const { data, error } = await sb.from("testimonies")
    .select("id, body, display_name, lang, published_at")
    .order("published_at", { ascending: false })
    .limit(6);
  if (error) return;   // table absente (migration pas faite) : on n'affiche rien
  testimonies = data || [];
  renderTestimonies();
}
loadTestimonies();

onLangChange(() => { thanksText(); renderOfficer(); renderTestimonies(); renderCount(); if (!langTouched) langSel.value = lang(); });
onLangChange(() => { thanksText(); renderOfficer(); renderTestimonies(); if (verses.length) renderVerse(); if (!langTouched) langSel.value = lang(); });
