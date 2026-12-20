// =====================================================================
//  Cloudflare Email Worker « courriel-entrant »
//
//  Cloudflare Email Routing envoie ici chaque courriel reçu sur
//  contact@yachadezer.com et equipe@yachadezer.com. Pour chacun :
//    1. une copie part vers la boîte Gmail du projet (filet de sécurité :
//       même si Supabase est en panne, rien n'est perdu) ;
//    2. le texte est déposé dans Supabase (fonction « courriel-entrant »),
//       pour que l'admin le lise et y réponde depuis le portail.
//
//  On ne garde que du texte : le HTML est réduit en texte simple, les pièces
//  jointes restent dans Gmail (on signale seulement qu'il y en a).
//
//  Réglages (jamais dans le code) :
//    FORWARD_TO     secret : l'adresse Gmail du projet (vérifiée dans Email Routing)
//    INBOUND_SECRET secret : le même que dans Supabase
//    SUPABASE_FUNCTION_URL : dans wrangler.toml
// =====================================================================
import PostalMime from "postal-mime";

const MAX_RAW = 5 * 1024 * 1024;   // au-delà de 5 Mo, on ne lit pas le contenu (voir Gmail)

export function mailboxOf(address) {
  const local = String(address || "").split("@")[0].toLowerCase().split("+")[0];
  return local === "contact" || local === "equipe" ? local : null;
}

// Réduit du HTML en texte lisible (le portail n'affiche jamais de HTML).
export function htmlToText(html) {
  return String(html || "")
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// Transforme le courriel brut en ce que la base attend.
export async function toPayload(raw, to, envelopeFrom) {
  const email = await PostalMime.parse(raw);
  // Si l'expéditeur demande qu'on réponde à une autre adresse (Reply-To), on la respecte.
  const replyTo = Array.isArray(email.replyTo) && email.replyTo[0]?.address;
  return {
    mailbox: mailboxOf(to),
    from_email: replyTo || email.from?.address || envelopeFrom,
    from_name: email.from?.name || null,
    subject: email.subject || "",
    body: (email.text && email.text.trim()) || htmlToText(email.html),
    message_id: email.messageId || null,
    refs: [email.references, email.inReplyTo].filter(Boolean).join(" ") || null,
    has_attachments: (email.attachments || []).length > 0,
  };
}

export default {
  async email(message, env) {
    const mailbox = mailboxOf(message.to);
    // Ce Worker ne sert que pour contact@ et equipe@ : toute autre adresse est refusée.
    if (!mailbox) { message.setReject("Adresse inconnue"); return; }

    const raw = message.rawSize <= MAX_RAW ? await new Response(message.raw).arrayBuffer() : null;

    // 1. La copie Gmail d'abord : c'est la garantie de ne rien perdre.
    //    Si elle échoue (ex. FORWARD_TO mal réglé), on continue : le dépôt dans le portail
    //    garde le courriel. On ne refuse le courriel que si les DEUX échouent.
    let copied = false, stored = false;
    try {
      await message.forward(env.FORWARD_TO);
      copied = true;
    } catch (e) {
      console.error("Copie vers Gmail impossible (vérifier le secret FORWARD_TO) :", e && e.message);
    }

    // 2. Le dépôt dans Supabase. Une erreur ici n'empêche pas la copie Gmail.
    try {
      const payload = raw
        ? await toPayload(raw, message.to, message.from)
        : { mailbox, from_email: message.from, subject: message.headers.get("subject") || "", body: "(Courriel trop volumineux : lisez-le dans Gmail.)", message_id: message.headers.get("message-id"), has_attachments: true };
      const res = await fetch(env.SUPABASE_FUNCTION_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "x-inbound-secret": String(env.INBOUND_SECRET || "").trim() },
        body: JSON.stringify(payload),
      });
      if (res.ok) stored = true;
      else console.error("Supabase a refusé le dépôt :", res.status, await res.text());
    } catch (e) {
      console.error("Dépôt impossible :", e && e.message);
    }

    // Ni copie ni dépôt : on refuse, pour que l'expéditeur reçoive un avis d'échec
    // au lieu de croire son courriel arrivé.
    if (!copied && !stored) message.setReject("Message non distribué, réessayez plus tard.");
  },
};
