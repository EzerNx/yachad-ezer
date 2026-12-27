// Anti-robots du formulaire de demande (Cloudflare Turnstile)
// ---------------------------------------------------------------------
// 1. Le petit programme de Cloudflare se charge seulement sur la page d'accueil.
//    Le plus souvent il reste invisible ; en cas de doute, il montre une case.
// 2. À l'envoi, on échange son jeton contre un « laissez-passer » auprès de
//    notre fonction « verifier-humain » (qui seule connaît la clé secrète).
// 3. La demande part avec ce laissez-passer ; la base le consomme (migration 016).
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, TURNSTILE_SITE_KEY } from "./config.js?v=23";

export const humanCheckEnabled = !!TURNSTILE_SITE_KEY;
let widgetId = null;
let token = "";
let waiters = [];

export function setupHumanCheck(container) {
  if (!humanCheckEnabled || !container) return;
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  s.async = true;
  s.onload = () => {
    widgetId = window.turnstile.render(container, {
      sitekey: TURNSTILE_SITE_KEY,
      appearance: "interaction-only",   // invisible sauf si Cloudflare a un doute
      language: "auto",
      "refresh-expired": "auto",
      callback: (tk) => { token = tk; waiters.splice(0).forEach((w) => w(tk)); },
      "expired-callback": () => { token = ""; },
      "error-callback": () => { token = ""; },
    });
  };
  document.head.append(s);
}

// Attend le jeton quelques secondes (le test invisible prend 1 à 3 secondes)
function waitToken(ms) {
  if (token) return Promise.resolve(token);
  return new Promise((resolve) => {
    waiters.push(resolve);
    setTimeout(() => resolve(token), ms);
  });
}

// Rend : { pass } si tout va bien, { missing: true } si le test n'est pas fini,
// ou {} si la vérification est absente ou indisponible (la base décide alors).
export async function getHumanPass() {
  if (!humanCheckEnabled || !window.turnstile || widgetId === null) return {};
  const tk = await waitToken(8000);
  if (!tk) return { missing: true };
  try {
    const res = await fetch(SUPABASE_URL + "/functions/v1/verifier-humain", {
      method: "POST",
      headers: { "content-type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ token: tk }),
    });
    const data = await res.json().catch(() => ({}));
    return data.ok && data.pass ? { pass: data.pass } : {};
  } catch {
    return {};
  } finally {
    // Un jeton ne sert qu'une fois : on en prépare un nouveau pour un prochain envoi
    token = "";
    try { window.turnstile.reset(widgetId); } catch { /* rien */ }
  }
}

export const isHumanCheckError = (error) => /human_check/i.test((error && (error.message || "")) || "");
