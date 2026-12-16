// Script de la page connexion.html
import {
  sb,
  showConfigWarning,
  explain,
  getMyProfile,
  signOut,
  t,
  onLangChange,
} from "../app.js?v=18";
const $ = (id) => document.getElementById(id);
showConfigWarning($("loginForm"));

let waiting = null; // profil affiché dans l'écran d'attente
let lastError = null; // dernière erreur, pour la retraduire

function renderWait() {
  if (!waiting) return;
  if (waiting.role === "refuse") {
    $("waitTitle").textContent = t("wait.refused.title");
    $("waitText").textContent = t("wait.refused.text");
  } else if (waiting.role === "intercesseur") {
    $("waitTitle").textContent = t("wait.paused.title");
    $("waitText").textContent = t("wait.paused.text");
  } else {
    $("waitTitle").textContent = t("wait.title");
    $("waitText").textContent = t("wait.text", {
      name: waiting.display_name || "",
    });
  }
}

function showError() {
  if (!lastError) return;
  $("l-err").textContent =
    lastError === "notconfigured" ? t("f.notconfigured") : explain(lastError);
  $("l-err").hidden = false;
}

// Double authentification : si le compte a une application d'authentification,
// la connexion par mot de passe ne suffit pas (niveau « aal1 ») : il faut le code
// à 6 chiffres pour atteindre le niveau « aal2 ».
async function needsCode() {
  if (!sb) return false;
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  return !!data && data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

let mfaError = null;
function showMfaError() {
  if (!mfaError) return;
  $("mfa-err").textContent = t(mfaError);
  $("mfa-err").hidden = false;
}

$("mfaForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("mfa-err").hidden = true;
  mfaError = null;
  const code = $("mfa-code").value.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) {
    mfaError = "mfa.err.format";
    showMfaError();
    return;
  }
  $("mfa-btn").disabled = true;
  const { data } = await sb.auth.mfa.listFactors();
  const factor = data && data.totp && data.totp[0]; // listFactors ne renvoie ici que les facteurs vérifiés
  const { error } = factor
    ? await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
    : { error: new Error("no factor") };
  $("mfa-btn").disabled = false;
  if (error) {
    mfaError = "mfa.err.code";
    showMfaError();
    $("mfa-code").select();
    return;
  }
  route();
});
$("mfa-cancel").addEventListener("click", signOut);

// Envoie chaque personne vers le bon portail selon son rôle
async function route() {
  const me = await getMyProfile();
  if (!me) return;
  if (await needsCode()) {
    $("loginSection").hidden = true;
    $("mfaSection").hidden = false;
    $("mfa-code").focus();
    return;
  }
  $("mfaSection").hidden = true;
  if (me.active && me.role === "admin") return location.replace("admin.html");
  if (me.active && me.role === "intercesseur")
    return location.replace("membre.html");
  $("loginSection").hidden = true;
  $("waitSection").hidden = false;
  waiting = me;
  renderWait();
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("l-err").hidden = true;
  lastError = null;
  if (!sb) {
    lastError = "notconfigured";
    showError();
    return;
  }
  $("l-btn").disabled = true;
  const { error } = await sb.auth.signInWithPassword({
    email: $("l-email").value.trim(),
    password: $("l-pass").value,
  });
  $("l-btn").disabled = false;
  if (error) {
    lastError = error;
    showError();
    return;
  }
  route();
});

$("logoutBtn").addEventListener("click", signOut);
onLangChange(() => {
  renderWait();
  showError();
  showMfaError();
});
route();
