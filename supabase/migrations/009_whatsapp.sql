-- =====================================================================
--  Yachad Ezer — migration 009 : « WhatsApp » comme moyen de contact
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  Le demandeur peut choisir d'être recontacté par WhatsApp. L'admin répond
--  avec le bouton « Répondre sur WhatsApp » (lien wa.me) depuis le numéro
--  WhatsApp Business du projet : le site n'envoie rien lui-même à WhatsApp.
--
--  Le numéro doit être au format international (+ indicatif du pays) :
--  c'est le seul format qu'un lien WhatsApp comprend.
-- =====================================================================

alter table public.request_private drop constraint if exists request_private_contact_method_check;
alter table public.request_private add constraint request_private_contact_method_check
  check (contact_method in ('courriel', 'telephone', 'whatsapp'));

alter table public.request_private drop constraint if exists request_private_whatsapp_format;
alter table public.request_private add constraint request_private_whatsapp_format
  check (contact_method is distinct from 'whatsapp' or contact_value ~ '^\+[0-9][0-9 ().-]{6,20}$');
