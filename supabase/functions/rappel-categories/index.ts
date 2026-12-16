// =====================================================================
//  Fonction « rappel-categories » : le rappel de prière du jour
//  Appelée chaque heure par GitHub Actions (.github/workflows/rappels.yml).
//
//  Chaque intercesseur qui a des catégories personnelles avec des jours de
//  prière reçoit, dès 7 h chez lui, UN courriel par jour :
//    « Aujourd'hui : Famille (3 demandes), Malades (1 demande) »
//  La base choisit qui prévenir et le note (private.claim_due_reminders) :
//  le courriel ne part jamais deux fois le même jour.
//
//  Loi 25 : le courriel ne contient que les noms des catégories de la personne
//  et des nombres. Jamais le texte ni le code d'une demande.
//
//  Sécurité : l'appel doit porter l'en-tête « x-cron-secret » = secret CRON_SECRET.
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2.117.3";
import { json, safeEqual, sendEmail, SITE_URL } from "../_shared/email.ts";

type Cat = { name: string; count: number };

export function reminderText(lang: string, cats: Cat[]): { subject: string; text: string } {
  const en = lang === "en";
  const total = cats.reduce((s, c) => s + c.count, 0);
  const lines = cats.map((c) => `  · ${c.name} : ${c.count} ${en ? (c.count === 1 ? "request" : "requests") : (c.count === 1 ? "demande" : "demandes")}`);
  if (en) {
    return {
      subject: `Today's prayer: ${cats.map((c) => c.name).join(", ")}`.slice(0, 200),
      text: `Hello,\n\nToday you planned to pray for:\n${lines.join("\n")}\n\n${total} ${total === 1 ? "request is" : "requests are"} waiting for you here: ${SITE_URL}membre.html\n\n"Pray for one another." (James 5:16)\n\nTo stop these reminders, untick "Email reminder" on your category.\n— Yachad Ezer`,
    };
  }
  return {
    subject: `Prière du jour : ${cats.map((c) => c.name).join(", ")}`.slice(0, 200),
    text: `Bonjour,\n\nAujourd'hui, vous avez prévu de prier pour :\n${lines.join("\n")}\n\n${total} ${total === 1 ? "demande vous attend" : "demandes vous attendent"} ici : ${SITE_URL}membre.html\n\n« Priez les uns pour les autres. » (Jacques 5.16)\n\nPour ne plus recevoir ces rappels, décochez « Rappel par courriel » sur votre catégorie.\n— Yachad Ezer`,
  };
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET") ?? "";
  const given = req.headers.get("x-cron-secret") ?? "";
  if (!secret || !safeEqual(given, secret)) return json({ ok: false, error: "forbidden" }, 403);
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data, error } = await admin.rpc("claim_due_reminders");
  if (error) return json({ ok: false, error: error.message }, 500);

  let sent = 0, failed = 0;
  for (const row of (data ?? []) as { member: string; lang_code: string; cats: Cat[] }[]) {
    try {
      const { data: u } = await admin.auth.admin.getUserById(row.member);
      const to = u?.user?.email;
      if (!to) { failed++; continue; }
      const { subject, text } = reminderText(row.lang_code, row.cats);
      await sendEmail(to, subject, text);
      sent++;
    } catch (e) {
      console.error("rappel non envoyé :", (e as Error).message);
      failed++;
    }
  }
  return json({ ok: true, sent, failed });
});
