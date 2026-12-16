// =====================================================================
//  Fonction « annonce » : l'admin envoie un avis de service par courriel
//  (ici : la nouvelle adresse yachadezer.com).
//
//  Trois modes, appelés depuis l'onglet Réglages de l'admin :
//   · « apercu » : combien de personnes, dans quelles langues. Aucun envoi,
//                  aucune adresse renvoyée au navigateur.
//   · « essai »  : envoie les deux versions à l'adresse de l'admin seulement.
//   · « envoi »  : envoie, par lots de 50, à ceux qui ne l'ont pas encore reçu.
//                  Exige la confirmation « ENVOYER ».
//
//  Sécurité et vie privée :
//   · réservé à l'admin actif (vérifié avec son jeton de connexion)
//   · les adresses sont lues dans la base, jamais envoyées par le navigateur
//   · un courriel par personne : personne ne voit les autres destinataires
//   · demandeurs : seulement si la demande est encore ouverte ET que la
//     personne a demandé une réponse par courriel
//   · le journal garde une empreinte, pas l'adresse (migration 007)
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { corsHeaders, json, sendEmail } from "../_shared/email.ts";
import { niveauAal } from "../_shared/aal.ts";
import { ANNONCE_ID, type Audience, type Langue, langueSite, texte } from "../_shared/annonce-textes.ts";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SEL = Deno.env.get("WEBHOOK_SECRET") ?? SERVICE;   // secret serveur pour les empreintes
const PAR_LOT = 50;
const COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Destinataire = { email: string; audience: Audience; lang: Langue };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
  if (!URL_ || !SERVICE) return json({ ok: false, error: "configuration de la fonction incomplète" }, 500);

  // 1. Qui appelle ? Seul l'admin actif peut utiliser cette fonction.
  const svc = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: userData, error: authErr } = token ? await svc.auth.getUser(token) : { data: null, error: true };
  const user = userData?.user;
  if (authErr || !user) return json({ ok: false, error: "non connecté : reconnectez-vous" }, 401);
  const { data: me } = await svc.from("profiles").select("role, active").eq("id", user.id).maybeSingle();
  if (!me || me.role !== "admin" || !me.active) return json({ ok: false, error: "réservé à l'admin" }, 403);
  // Double authentification : l'admin doit avoir saisi son code à 6 chiffres (migration 008).
  if (niveauAal(token) !== "aal2") return json({ ok: false, error: "double authentification requise : reconnectez-vous avec votre code à 6 chiffres" }, 403);

  let body: { mode?: string; confirmation?: string };
  try { body = await req.json(); } catch { return json({ ok: false, error: "bad json" }, 400); }

  try {
    // 2. Essai : les deux versions, à l'adresse de l'admin seulement
    if (body.mode === "essai") {
      if (!user.email) return json({ ok: false, error: "votre compte n'a pas d'adresse courriel" }, 400);
      for (const audience of ["equipe", "demandeur"] as const) {
        const { sujet, corps } = texte("fr", audience);
        await sendEmail(user.email, `[ESSAI ${audience}] ${sujet}`, corps);
      }
      return json({ ok: true, envoyes: 2 });
    }

    // 3. Qui doit recevoir l'annonce, et qui l'a déjà reçue ?
    const tous = await destinataires(svc);
    const { data: journal, error: jErr } = await svc.from("announcement_sends")
      .select("email_hash").eq("announcement", ANNONCE_ID);
    if (jErr) return json({ ok: false, error: "journal : " + jErr.message + " (migration 007 exécutée ?)" }, 500);
    const deja = new Set((journal ?? []).map((r) => r.email_hash));
    const avecEmpreinte = await Promise.all(tous.map(async (d) => ({ ...d, h: await empreinte(d.email) })));
    const restants = avecEmpreinte.filter((d) => !deja.has(d.h));

    if (body.mode === "apercu") {
      const compte = (a: Audience) => tous.filter((d) => d.audience === a).length;
      const langues: Record<string, number> = {};
      for (const d of tous) langues[d.lang] = (langues[d.lang] ?? 0) + 1;
      return json({ ok: true, equipe: compte("equipe"), demandeurs: compte("demandeur"), langues, deja: deja.size, restants: restants.length });
    }

    if (body.mode === "envoi") {
      if (body.confirmation !== "ENVOYER") return json({ ok: false, error: "confirmation manquante" }, 400);
      let envoyes = 0;
      for (const d of restants.slice(0, PAR_LOT)) {
        const { sujet, corps } = texte(d.lang, d.audience);
        await sendEmail(d.email, sujet, corps);   // une erreur Brevo arrête le lot (ex. limite du jour atteinte)
        const { error } = await svc.from("announcement_sends")
          .insert({ announcement: ANNONCE_ID, email_hash: d.h, audience: d.audience });
        if (error) throw new Error("journal : " + error.message);
        envoyes++;
      }
      return json({ ok: true, envoyes, restants: restants.length - envoyes });
    }

    return json({ ok: false, error: "mode inconnu" }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: e instanceof Error ? e.message : "erreur" }, 502);
  }
});

// Intercesseurs et candidats (adresse de leur compte, confirmée),
// puis demandeurs dont la demande est ouverte et qui ont demandé une réponse par courriel.
// Une même adresse ne reçoit qu'une version : celle de l'équipe a priorité.
// deno-lint-ignore no-explicit-any
async function destinataires(svc: any): Promise<Destinataire[]> {
  const parAdresse = new Map<string, Destinataire>();

  const { data: profils, error: pErr } = await svc.from("profiles")
    .select("id, languages").in("role", ["intercesseur", "candidat"]);
  if (pErr) throw new Error("profils : " + pErr.message);
  // deno-lint-ignore no-explicit-any
  const langueDe = new Map<string, Langue>((profils ?? []).map((p: any) => [p.id, langueSite(p.languages)]));

  for (let page = 1; page < 100; page++) {
    const { data, error } = await svc.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error("comptes : " + error.message);
    for (const u of data.users) {
      const lang = langueDe.get(u.id);
      if (!lang || !u.email || !u.email_confirmed_at || !COURRIEL.test(u.email)) continue;
      parAdresse.set(u.email.trim().toLowerCase(), { email: u.email.trim(), audience: "equipe", lang });
    }
    if (data.users.length < 200) break;
  }

  const { data: demandes, error: dErr } = await svc.from("prayer_requests")
    .select("lang, private:request_private(contact_method, contact_value)")
    .neq("status", "fermee").eq("wants_contact", true).gt("expires_at", new Date().toISOString());
  if (dErr) throw new Error("demandes : " + dErr.message);
  for (const r of demandes ?? []) {
    const p = Array.isArray(r.private) ? r.private[0] : r.private;
    const v = (p?.contact_value ?? "").trim();
    if (p?.contact_method !== "courriel" || !COURRIEL.test(v)) continue;
    const cle = v.toLowerCase();
    if (!parAdresse.has(cle)) parAdresse.set(cle, { email: v, audience: "demandeur", lang: langueSite([r.lang]) });
  }
  return [...parAdresse.values()];
}

// Empreinte de l'adresse (HMAC-SHA256) : on peut vérifier « déjà envoyé ? »
// sans jamais stocker l'adresse elle-même.
async function empreinte(email: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(SEL), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(email.trim().toLowerCase()));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
