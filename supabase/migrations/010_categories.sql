-- =====================================================================
--  Yachad Ezer — migration 010 : catégories des demandes
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  Chaque demande reçoit une catégorie commune à tout le site, choisie par
--  la personne dans le formulaire (sinon « autre ») :
--    famille · sante · finances · mariage · vie_spirituelle · travail · autre
--
--  Un intercesseur peut corriger la catégorie d'une demande qui LUI est
--  confiée (et l'admin, de n'importe quelle demande), avec la fonction
--  set_request_category. Chaque changement est noté dans un journal privé.
-- =====================================================================

alter table public.prayer_requests add column if not exists category text not null default 'autre';
alter table public.prayer_requests drop constraint if exists prayer_requests_category_check;
alter table public.prayer_requests add constraint prayer_requests_category_check
  check (category in ('famille', 'sante', 'finances', 'mariage', 'vie_spirituelle', 'travail', 'autre'));

-- Journal des changements de catégorie : qui, quand, de quoi vers quoi.
-- Dans le schéma private : personne ne le lit par l'API, seulement l'admin dans Supabase.
create table if not exists private.category_changes (
  id          bigint generated always as identity primary key,
  request_id  uuid not null references public.prayer_requests (id) on delete cascade,
  member_id   uuid references public.profiles (id) on delete set null,
  old_value   text not null,
  new_value   text not null,
  changed_at  timestamptz not null default now()
);
alter table private.category_changes enable row level security;
revoke all on private.category_changes from public, anon, authenticated;

-- Corriger la catégorie : l'admin pour toutes, l'intercesseur pour les siennes.
create or replace function private.set_request_category(p_request_id uuid, p_category text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  if not (private.is_admin() or (private.is_intercessor() and private.is_assigned(p_request_id))) then
    raise exception 'Cette demande ne vous est pas confiée.' using errcode = '42501';
  end if;
  select category into v_old from public.prayer_requests where id = p_request_id for update;
  if v_old is null then
    raise exception 'Demande introuvable.' using errcode = 'P0002';
  end if;
  if v_old = p_category then
    return v_old;
  end if;
  update public.prayer_requests set category = p_category where id = p_request_id;   -- la contrainte refuse une catégorie inconnue
  insert into private.category_changes (request_id, member_id, old_value, new_value)
  values (p_request_id, (select auth.uid()), v_old, p_category);
  return p_category;
end;
$$;

create or replace function public.set_request_category(p_request_id uuid, p_category text)
returns text language sql security invoker set search_path = '' as $$
  select private.set_request_category(p_request_id, p_category);
$$;

-- Personne d'anonyme ne peut l'appeler (par défaut, Postgres donne EXECUTE à tout le monde).
revoke all on function private.set_request_category(uuid, text) from public, anon;
revoke all on function public.set_request_category(uuid, text) from public, anon;
grant execute on function private.set_request_category(uuid, text) to authenticated;
grant execute on function public.set_request_category(uuid, text) to authenticated;

create index if not exists prayer_requests_category_idx on public.prayer_requests (category);
