-- =====================================================================
--  Yachad Ezer — migration 014 : courriels reçus sur contact@ et equipe@
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  Un courriel écrit à contact@yachadezer.com ou equipe@yachadezer.com passe
--  par un petit programme Cloudflare (Email Worker). Il en garde une copie
--  dans Gmail, puis dépose le texte ici, par la fonction « courriel-entrant ».
--  L'admin le lit dans l'onglet Messages et répond depuis la même adresse
--  (fonction « repondre-courriel », envoi par Brevo).
--
--  Qui voit quoi :
--   · personne d'anonyme, aucun intercesseur ;
--   · l'admin, connecté avec son code à 6 chiffres (private.is_admin, aal2) ;
--   · le rôle de service (les deux fonctions serveur) écrit.
--  Loi 25 : chaque courriel et ses réponses sont effacés 12 mois après réception.
-- =====================================================================

create table if not exists public.inbound_emails (
  id              uuid primary key default gen_random_uuid(),
  mailbox         text not null check (mailbox in ('contact', 'equipe')),
  from_email      text not null check (char_length(from_email) between 3 and 254 and from_email ~ '^[^@\s]+@[^@\s]+$'),
  from_name       text check (from_name is null or char_length(from_name) <= 120),
  subject         text not null default '' check (char_length(subject) <= 300),
  body            text not null default '' check (char_length(body) <= 20000),
  message_id      text check (message_id is null or char_length(message_id) <= 500),
  refs            text check (refs is null or char_length(refs) <= 4000),
  has_attachments boolean not null default false,
  status          text not null default 'nouveau' check (status in ('nouveau', 'lu', 'repondu', 'archive', 'pourriel')),
  received_at     timestamptz not null default now()
);
-- Un même courriel livré deux fois (nouvelle tentative de Cloudflare) n'est gardé qu'une fois.
create unique index if not exists inbound_emails_message_id_key on public.inbound_emails (message_id) where message_id is not null;
create index if not exists inbound_emails_received_idx on public.inbound_emails (received_at desc);

create table if not exists public.inbound_replies (
  id        uuid primary key default gen_random_uuid(),
  email_id  uuid not null references public.inbound_emails (id) on delete cascade,
  body      text not null check (char_length(body) between 1 and 8000),
  sent_by   uuid references public.profiles (id) on delete set null,
  sent_at   timestamptz not null default now()
);
create index if not exists inbound_replies_email_idx on public.inbound_replies (email_id);

alter table public.inbound_emails enable row level security;
alter table public.inbound_replies enable row level security;

revoke all on public.inbound_emails, public.inbound_replies from public, anon, authenticated;
-- L'admin lit tout et ne peut changer que le statut (lu, archivé, pourriel…).
grant select on public.inbound_emails, public.inbound_replies to authenticated;
grant update (status) on public.inbound_emails to authenticated;
-- Les fonctions serveur écrivent.
grant select, insert, update, delete on public.inbound_emails, public.inbound_replies to service_role;

drop policy if exists "courriels reçus : admin seulement" on public.inbound_emails;
create policy "courriels reçus : admin seulement" on public.inbound_emails
  for select to authenticated using (private.is_admin());

drop policy if exists "courriels reçus : statut par l'admin" on public.inbound_emails;
create policy "courriels reçus : statut par l'admin" on public.inbound_emails
  for update to authenticated using (private.is_admin()) with check (private.is_admin());

drop policy if exists "réponses : admin seulement" on public.inbound_replies;
create policy "réponses : admin seulement" on public.inbound_replies
  for select to authenticated using (private.is_admin());

-- Effacement après 12 mois : à chaque nouveau courriel, on retire les plus vieux.
-- (Les réponses partent avec : on delete cascade.)
create or replace function private.purge_old_inbound_emails()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.inbound_emails where received_at < now() - interval '12 months';
  return null;
end;
$$;
revoke all on function private.purge_old_inbound_emails() from public, anon, authenticated;
drop trigger if exists inbound_emails_purge on public.inbound_emails;
create trigger inbound_emails_purge after insert on public.inbound_emails
  for each statement execute function private.purge_old_inbound_emails();
