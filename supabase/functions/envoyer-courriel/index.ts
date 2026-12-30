// =====================================================================
//  Fonction « envoyer-courriel » : l'admin écrit un NOUVEAU courriel,
//  à une adresse qu'il tape, depuis contact@ ou equipe@yachadezer.com.
//
//  · Pour joindre une personne dont le message n'est pas dans l'admin
//    (arrivé avant les « Courriels reçus », ou seulement dans Gmail).
//  · Sécurité : admin actif, connecté avec son code à 6 chiffres (aal2).
//  · Une trace est gardée 12 mois (migration 018). La réponse de la
//    personne revient dans « Courriels reçus ».
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { corsHeaders, json, sendEmail } from "../_shared/email.ts";
import { niveauAal } from "../_shared/aal.ts";
import { checkPieces } from "../_shared/pieces.ts";

const DOMAIN = "yachadezer.com";

// Une seule adresse, sans espace, sans virgule (pas d'envoi groupé)
export function cleanAddress(s: string): string | null {
  const a = (s ?? "").trim().toLowerCase();
  if (a.length < 6 || a.length > 254 || /[\s,;<>"]/.test(a)) return null;
  return /^[^@]+@[^@]+\.[^@.]{2,}$/.test(a) ? a : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
  const URL_ = Deno.env.get("SUPABASE_URL") ?? "", SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!URL_ || !SERVICE) return json({ ok: false, error: "configuration de la fonction incomplète" }, 500);

  // 1. Qui appelle ?
  const svc = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: userData, error: authErr } = token ? await svc.auth.getUser(token) : { data: null, error: true };
  const uid = userData?.user?.id;
  if (authErr || !uid) return json({ ok: false, error: "non connecté : reconnectez-vous" }, 401);
  const { data: me } = await svc.from("profiles").select("role, active").eq("id", uid).maybeSingle();
  if (!me || me.role !== "admin" || !me.active) return json({ ok: false, error: "réservé à l'admin" }, 403);
  if (niveauAal(token) !== "aal2") return json({ ok: false, error: "double authentification requise : reconnectez-vous avec votre code à 6 chiffres" }, 403);

  // 2. Quoi, à qui, depuis quelle adresse ?
  let b: { mailbox?: string; to?: string; subject?: string; message?: string; attachments?: unknown };
  try { b = await req.json(); } catch { return json({ ok: false, error: "bad json" }, 400); }
  const mailbox = b.mailbox === "equipe" ? "equipe" : b.mailbox === "contact" ? "contact" : null;
  const to = cleanAddress(b.to ?? "");
  const subject = (b.subject ?? "").trim().slice(0, 300);
  const message = (b.message ?? "").trim();
  if (!mailbox) return json({ ok: false, error: "adresse d'envoi inconnue" }, 400);
  if (!to) return json({ ok: false, error: "adresse du destinataire invalide" }, 400);
  if (to.endsWith("@" + DOMAIN)) return json({ ok: false, error: "écrivez à une adresse extérieure au site" }, 400);
  if (!subject) return json({ ok: false, error: "écrivez un sujet" }, 400);
  if (message.length < 2 || message.length > 8000) return json({ ok: false, error: "message invalide" }, 400);
  const pj = checkPieces(b.attachments);
  if (pj.error !== undefined) return json({ ok: false, error: pj.error }, 400);
  const pieces = pj.pieces;

  // 3. Envoi par Brevo depuis contact@ ou equipe@
  const from = `${mailbox}@${DOMAIN}`;
  try {
    await sendEmail(to, subject, message, { fromEmail: from, maxLength: 8000, attachments: pieces });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: e instanceof Error ? e.message : "envoi impossible" }, 502);
  }
  // 4. Trace (si la migration 018 manque, le courriel est quand même parti)
  const names = pieces.map((x) => x.name);
  let { error: dbErr } = await svc.from("outbound_emails").insert({ mailbox, to_email: to, subject, body: message, sent_by: uid, attachment_names: names });
  // Migration 019 pas encore faite (pas de colonne attachment_names) : trace sans les noms
  if (dbErr) ({ error: dbErr } = await svc.from("outbound_emails").insert({ mailbox, to_email: to, subject, body: message, sent_by: uid }));
  if (dbErr) console.error("trace non gardée :", dbErr.message);
  return json({ ok: true, from, logged: !dbErr });
});
