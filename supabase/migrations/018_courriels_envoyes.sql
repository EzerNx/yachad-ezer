-- =====================================================================
--  Yachad Ezer — migration 018 : écrire un nouveau courriel depuis l'admin
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  L'admin peut écrire à une adresse qu'il tape lui-même (par exemple une
--  personne dont le message est arrivé avant que les courriels reçus
--  s'affichent dans l'admin). Le courriel part de contact@ ou equipe@ par la
--  fonction « envoyer-courriel ». On en garde une trace ici, 12 mois.
--  La réponse de la personne revient dans « Courriels reçus ».
-- =====================================================================

create table if not exists public.outbound_emails (
  id        uuid primary key default gen_random_uuid(),
  mailbox   text not null check (mailbox in ('contact', 'equipe')),
  to_email  text not null check (char_length(to_email) between 6 and 254 and to_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  subject   text not null check (char_length(subject) between 1 and 300),
  body      text not null check (char_length(body) between 2 and 8000),
  sent_by   uuid references public.profiles (id) on delete set null,
  sent_at   timestamptz not null default now()
);
create index if not exists outbound_emails_sent_idx on public.outbound_emails (sent_at desc);

alter table public.outbound_emails enable row level security;
revoke all on public.outbound_emails from public, anon, authenticated;
grant select on public.outbound_emails to authenticated;              -- l'admin lit (règle ci-dessous)
grant select, insert, delete on public.outbound_emails to service_role;  -- seule la fonction serveur écrit

drop policy if exists "courriels envoyés : admin seulement" on public.outbound_emails;
create policy "courriels envoyés : admin seulement" on public.outbound_emails
  for select to authenticated using (private.is_admin());

-- Effacement après 12 mois, comme les courriels reçus
create or replace function private.purge_old_outbound_emails()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.outbound_emails where sent_at < now() - interval '12 months';
  return null;
end;
$$;
revoke all on function private.purge_old_outbound_emails() from public, anon, authenticated;
drop trigger if exists outbound_emails_purge on public.outbound_emails;
create trigger outbound_emails_purge after insert on public.outbound_emails
  for each statement execute function private.purge_old_outbound_emails();
