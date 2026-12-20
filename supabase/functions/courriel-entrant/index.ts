// =====================================================================
//  Fonction « courriel-entrant » : dépose dans la base un courriel reçu
//  sur contact@ ou equipe@yachadezer.com.
//
//  Appelée UNIQUEMENT par le programme Cloudflare « courriel-entrant »
//  (dossier cloudflare/courriel-entrant), qui a déjà fait suivre une copie
//  du courriel vers Gmail. L'appel doit porter l'en-tête
//  « x-inbound-secret » = secret INBOUND_SECRET (le même des deux côtés).
//
//  On ne garde que du texte : jamais de HTML, jamais de pièce jointe.
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { json, safeEqual } from "../_shared/email.ts";

const cut = (v: unknown, n: number): string => (typeof v === "string" ? v : "").slice(0, n);

// Ce que la base accepte, vérifié avant d'écrire.
export function cleanInbound(b: Record<string, unknown>) {
  const mailbox = b.mailbox === "equipe" ? "equipe" : b.mailbox === "contact" ? "contact" : null;
  const from = cut(b.from_email, 254).trim().toLowerCase();
  if (!mailbox || !/^[^@\s]+@[^@\s]+$/.test(from)) return null;
  return {
    mailbox,
    from_email: from,
    from_name: cut(b.from_name, 120).trim() || null,
    subject: cut(b.subject, 300).trim(),
    body: cut(b.body, 20000),
    message_id: cut(b.message_id, 500).trim() || null,
    refs: cut(b.refs, 4000).trim() || null,
    has_attachments: b.has_attachments === true,
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
  // .trim() : un espace ou un retour à la ligne collé avec le secret (tableau de bord, terminal)
  // ne doit pas tout bloquer. Les longueurs (jamais la valeur) aident à comprendre un refus.
  const secret = (Deno.env.get("INBOUND_SECRET") ?? "").trim();
  const given = (req.headers.get("x-inbound-secret") ?? "").trim();
  if (!secret) return json({ ok: false, error: "forbidden", detail: "INBOUND_SECRET absent côté Supabase" }, 403);
  if (!safeEqual(given, secret)) {
    return json({ ok: false, error: "forbidden", detail: `secret différent (reçu ${given.length} caractères, attendu ${secret.length})` }, 403);
  }

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ ok: false, error: "bad json" }, 400); }
  const row = cleanInbound(b);
  if (!row) return json({ ok: false, error: "courriel invalide" }, 400);

  const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { error } = await svc.from("inbound_emails").insert(row);
  // 23505 = déjà reçu (Cloudflare a réessayé) : ce n'est pas une erreur.
  if (error && error.code !== "23505") {
    console.error(error);
    return json({ ok: false, error: error.message }, 500);
  }
  return json({ ok: true, duplicate: error?.code === "23505" });
});
