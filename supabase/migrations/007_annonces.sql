-- =====================================================================
--  Yachad Ezer — migration 007 : journal des annonces par courriel
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  Sert à la fonction « annonce » (avis de service, par exemple le
--  changement d'adresse du site) : on note à qui elle a déjà été envoyée
--  pour ne JAMAIS l'envoyer deux fois à la même personne, même si l'envoi
--  est fait en plusieurs fois (limite Brevo : 300 courriels par jour).
--
--  Vie privée : on ne garde PAS l'adresse courriel, seulement une empreinte
--  (HMAC-SHA256 avec un secret du serveur). Impossible de retrouver
--  l'adresse à partir de l'empreinte.
--
--  Accès : personne, sauf la fonction (rôle de service). Pas de règle RLS
--  = tout est refusé aux visiteurs, aux intercesseurs et même à l'admin.
-- =====================================================================

create table if not exists public.announcement_sends (
  announcement text        not null check (announcement ~ '^[a-z0-9-]{3,60}$'),
  email_hash   text        not null check (email_hash ~ '^[0-9a-f]{64}$'),
  audience     text        not null check (audience in ('equipe', 'demandeur')),
  sent_at      timestamptz not null default now(),
  primary key (announcement, email_hash)
);

alter table public.announcement_sends enable row level security;
revoke all on public.announcement_sends from anon, authenticated;
grant select, insert on public.announcement_sends to service_role;
