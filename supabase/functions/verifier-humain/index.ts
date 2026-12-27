// =====================================================================
//  Fonction « verifier-humain » : anti-robots du formulaire de demande.
//
//  Le navigateur envoie le jeton Turnstile qu'il vient d'obtenir.
//  On le fait vérifier par Cloudflare avec la clé secrète TURNSTILE_SECRET
//  (jamais dans le navigateur). Si Cloudflare confirme, on rend un
//  « laissez-passer » à usage unique, valable 10 minutes. La base n'en garde
//  que l'empreinte (migration 016) et le consomme à l'envoi de la demande.
//
//  Appelée par le site, sans connexion : déployée avec --no-verify-jwt.
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { corsHeaders, json } from "../_shared/email.ts";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
// Les sites qui ont le droit de demander un laissez-passer
export const ALLOWED_HOSTS = ["yachadezer.com", "www.yachadezer.com"];

type Verdict = { success?: boolean; hostname?: string; "error-codes"?: string[] };

// La réponse de Cloudflare suffit-elle ? (séparée pour pouvoir la tester)
export function acceptVerdict(v: Verdict, allowed: string[] = ALLOWED_HOSTS): boolean {
  if (v.success !== true) return false;
  // Clés de test de Cloudflare : le nom d'hôte vaut « example.com »
  return allowed.includes(String(v.hostname ?? ""));
}

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomPass(): string {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);

  const secret = (Deno.env.get("TURNSTILE_SECRET") ?? "").trim();
  if (!secret) return json({ ok: false, error: "not_configured" }, 503);

  let token = "";
  try { token = String((await req.json()).token ?? ""); } catch { /* corps illisible */ }
  if (token.length < 10 || token.length > 2048) return json({ ok: false, error: "bad_token" }, 400);

  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (ip) form.append("remoteip", ip);

  let verdict: Verdict;
  try {
    const res = await fetch(SITEVERIFY, { method: "POST", body: form });
    verdict = await res.json();
  } catch (e) {
    console.error("Cloudflare injoignable :", e);
    return json({ ok: false, error: "verify_unavailable" }, 502);
  }
  const extra = (Deno.env.get("TURNSTILE_EXTRA_HOSTS") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!acceptVerdict(verdict, [...ALLOWED_HOSTS, ...extra])) {
    console.warn("Turnstile refusé :", verdict["error-codes"] ?? [], verdict.hostname ?? "");
    return json({ ok: false, error: "not_human" }, 403);
  }

  const pass = randomPass();
  const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { error } = await svc.rpc("issue_human_pass", { p_hash: await sha256Hex(pass) });
  if (error) {
    console.error(error);
    return json({ ok: false, error: "db" }, 500);
  }
  return json({ ok: true, pass });
});
