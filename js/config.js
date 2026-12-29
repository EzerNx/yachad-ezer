// Configuration du site
// ---------------------------------------------------------------------
// 1. Supabase : trouve ces deux valeurs dans Supabase > Project Settings > API Keys.
//    La clé « publishable » (sb_publishable_...) PEUT être publique :
//    elle ne donne que les droits prévus par les règles RLS de la base.
//    Ne mets JAMAIS ici la clé « secret » ou « service_role ».
//    Si tu changes de projet Supabase, change aussi l'adresse dans la balise
//    « Content-Security-Policy » en haut de chaque page HTML.

export const SUPABASE_URL = "https://kklvokzhptyogutwakol.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_5WuoZdDwotXStsXW6WsMmw_rR89D_cM";

// 2. Loi 25 : la personne responsable de la protection des renseignements
//    personnels. Son nom et un courriel de contact s'affichent sur la page publique.
//    Nom vide = le titre « Administrateur de la plateforme Yachad Ezer » s'affiche
//    (traduit dans chaque langue). La loi permet d'afficher le titre plutôt que le nom.
export const PRIVACY_OFFICER = {
  name: "", // ex. : "Jean Dupont" (facultatif)
  email: "contact@yachadezer.com",
};

// 3. Courriels automatiques (voir docs/courriels.md).
//    Mets true seulement APRÈS avoir déployé la fonction « send-reply ».
export const EMAIL_REPLIES_ENABLED = true;

// 4. Anti-robots Cloudflare Turnstile (voir docs/turnstile.md).
//    La « clé de site » est PUBLIQUE : elle peut être ici.
//    La « clé secrète » va SEULEMENT dans Supabase (secret TURNSTILE_SECRET).
//    Vide = pas de vérification (le site fonctionne comme avant).
export const TURNSTILE_SITE_KEY = "0x4AAAAAAHDaNakd1EBVWOPt";

// 5. Bouton « Écrire sur WhatsApp » de la page « Nous contacter ».
//    Le numéro WhatsApp Business, en chiffres seulement, avec l'indicatif du pays
//    (ex. "15145551234" pour +1 514 555-1234). Vide = pas de bouton.
export const WHATSAPP_NUMBER = "";
