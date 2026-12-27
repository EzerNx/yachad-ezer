-- =====================================================================
--  Simulation minimale de Supabase pour tester la base en local / en CI.
--  Elle crée seulement ce dont notre schéma a besoin :
--   · les rôles anon (visiteur) et authenticated (connecté)
--   · le schéma auth avec la table users et la fonction auth.uid()
--  NE PAS exécuter dans le vrai Supabase.
-- =====================================================================
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  -- Le rôle des fonctions serveur : il contourne la RLS, mais a besoin des droits sur les tables
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  email_confirmed_at timestamptz,   -- vide tant que la personne n'a pas cliqué le lien de confirmation
  created_at         timestamptz not null default now()
);

-- Comme dans Supabase : l'identité vient du jeton (ici, d'un réglage de session)
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

-- Comme Supabase : auth.jwt() renvoie le contenu du jeton (ici, posé par t.as dans les tests)
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
grant execute on function auth.jwt() to anon, authenticated;
grant usage on schema public to anon, authenticated;
