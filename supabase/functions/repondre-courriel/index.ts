// =====================================================================
//  Fonction « repondre-courriel » : l'admin répond, depuis le portail,
//  à un courriel reçu sur contact@ ou equipe@yachadezer.com.
//
//  · La réponse part DE la même adresse (contact@ ou equipe@), par Brevo.
//  · Elle porte les en-têtes In-Reply-To et References : la personne la
//    voit à la suite de son courriel, dans la même conversation.
//  · Sécurité : admin actif, connecté avec son code à 6 chiffres (aal2) ;
//    l'adresse de destination vient de la base, jamais du navigateur.
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { corsHeaders, json, sendEmail } from "../_shared/email.ts";
import { niveauAal } from "../_shared/aal.ts";
import { checkPieces } from "../_shared/pieces.ts";

const DOMAIN = "yachadezer.com";

export function replySubject(subject: string): string {
  const s = (subject || "").trim();
  return /^(re|ré|tr|aw)\s*:/i.test(s) ? s : ("Re: " + (s || "Yachad Ezer"));
}

export function threadHeaders(messageId: string | null, refs: string | null): Record<string, string> | undefined {
  if (!messageId) return undefined;
  const all = ((refs ?? "") + " " + messageId).trim().split(/\s+/).slice(-20).join(" ");
  return { "In-Reply-To": messageId, "References": all };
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

  // 2. Quoi ?
  let b: { email_id?: string; message?: string; attachments?: unknown };
  try { b = await req.json(); } catch { return json({ ok: false, error: "bad json" }, 400); }
  const message = (b.message ?? "").trim();
  if (!b.email_id || message.length < 2 || message.length > 8000) return json({ ok: false, error: "message invalide" }, 400);
  const pj = checkPieces(b.attachments);
  if (pj.error !== undefined) return json({ ok: false, error: pj.error }, 400);
  const pieces = pj.pieces;

  // 3. À qui ? (lu dans la base)
  const { data: mail } = await svc.from("inbound_emails")
    .select("id, mailbox, from_email, subject, message_id, refs, status").eq("id", b.email_id).maybeSingle();
  if (!mail) return json({ ok: false, error: "courriel introuvable" }, 404);
  if (mail.status === "pourriel") return json({ ok: false, error: "ce courriel est marqué comme pourriel" }, 400);

  // 4. Envoi depuis la même adresse, dans la même conversation
  try {
    await sendEmail(mail.from_email, replySubject(mail.subject), message, {
      fromEmail: `${mail.mailbox}@${DOMAIN}`,
      headers: threadHeaders(mail.message_id, mail.refs),
      maxLength: 8000,
      attachments: pieces,
    });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: e instanceof Error ? e.message : "envoi impossible" }, 502);
  }
  const names = pieces.map((x) => x.name);
  const { error: rErr } = await svc.from("inbound_replies").insert({ email_id: mail.id, body: message, sent_by: uid, attachment_names: names });
  // Migration 019 pas encore faite : trace sans les noms des pièces jointes
  if (rErr) await svc.from("inbound_replies").insert({ email_id: mail.id, body: message, sent_by: uid });
  await svc.from("inbound_emails").update({ status: "repondu" }).eq("id", mail.id);
  return json({ ok: true, from: `${mail.mailbox}@${DOMAIN}` });
});
