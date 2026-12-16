-- =====================================================================
--  Yachad Ezer — migration 011 : catégories personnelles des intercesseurs
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor, APRÈS la 010. Relançable sans danger.
--
--  Chaque intercesseur peut créer SES catégories (« Famille », « Malades
--  de mon Église »…), y ranger les demandes qui lui sont confiées, et choisir
--  les jours où il prie pour chacune (1 = lundi … 7 = dimanche, comme les
--  disponibilités). Ces catégories sont PRIVÉES : ni les autres intercesseurs
--  ni l'admin ne les voient.
--
--  Rappel du jour : chaque matin (dès 7 h, heure de l'intercesseur), un
--  courriel « Aujourd'hui : Famille (3 demandes) ». Le courriel ne contient
--  jamais le texte des demandes. Il part au plus une fois par jour.
-- =====================================================================

create table if not exists public.member_categories (
  id             uuid primary key default gen_random_uuid(),
  member_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 40),
  weekdays       smallint[] not null default '{}' check (weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  email_reminder boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (member_id, name)
);
create index if not exists member_categories_member_idx on public.member_categories (member_id);

-- Une demande rangée dans une catégorie : on passe par l'attribution (assignments),
-- donc si la demande n'est plus confiée à cette personne, elle sort de ses catégories.
create table if not exists public.member_category_items (
  category_id   uuid not null references public.member_categories (id) on delete cascade,
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  added_at      timestamptz not null default now(),
  primary key (category_id, assignment_id)
);
create index if not exists member_category_items_assignment_idx on public.member_category_items (assignment_id);

alter table public.member_categories enable row level security;
alter table public.member_category_items enable row level security;

revoke all on public.member_categories, public.member_category_items from public, anon, authenticated;
grant select, insert, update, delete on public.member_categories, public.member_category_items to authenticated;

-- Seulement les miennes, et seulement si je suis un intercesseur actif.
drop policy if exists "catégorie perso : les miennes seulement" on public.member_categories;
create policy "catégorie perso : les miennes seulement" on public.member_categories
  for all to authenticated
  using (member_id = (select auth.uid()) and private.is_intercessor())
  with check (member_id = (select auth.uid()) and private.is_intercessor());

-- Ranger : la catégorie est à moi ET la demande m'est confiée.
drop policy if exists "rangement : mes catégories et mes demandes" on public.member_category_items;
create policy "rangement : mes catégories et mes demandes" on public.member_category_items
  for all to authenticated
  using (
    exists (select 1 from public.member_categories c where c.id = category_id and c.member_id = (select auth.uid()))
    and exists (select 1 from public.assignments a where a.id = assignment_id and a.member_id = (select auth.uid()))
    and private.is_intercessor())
  with check (
    exists (select 1 from public.member_categories c where c.id = category_id and c.member_id = (select auth.uid()))
    and exists (select 1 from public.assignments a where a.id = assignment_id and a.member_id = (select auth.uid()))
    and private.is_intercessor());

-- Pas plus de 30 catégories par personne (évite les abus).
create or replace function private.limit_member_categories()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.member_categories where member_id = new.member_id) >= 30 then
    raise exception 'Vous avez déjà 30 catégories.' using errcode = '54000';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_member_categories() from public, anon, authenticated;
drop trigger if exists member_categories_limit on public.member_categories;
create trigger member_categories_limit before insert on public.member_categories
  for each row execute function private.limit_member_categories();

-- ---------------------------------------------------------------------
-- Rappel du jour par courriel
-- ---------------------------------------------------------------------
-- Une ligne par personne et par jour : le rappel ne part jamais deux fois.
create table if not exists private.reminder_sends (
  member_id uuid not null references public.profiles (id) on delete cascade,
  day       date not null,
  sent_at   timestamptz not null default now(),
  primary key (member_id, day)
);
alter table private.reminder_sends enable row level security;
revoke all on private.reminder_sends from public, anon, authenticated;

-- Appelée chaque heure par la fonction « rappel-categories » (rôle de service seulement).
-- Rend les personnes à prévenir maintenant, et les note comme prévenues pour aujourd'hui :
--   · intercesseur actif ;
--   · il est 7 h ou plus chez lui (fuseau de son profil) ;
--   · une de ses catégories avec rappel a aujourd'hui dans ses jours,
--     et contient au moins une demande encore ouverte.
-- cats = [{"name": "Famille", "count": 3}, …] : jamais le texte des demandes.
create or replace function private.claim_due_reminders(p_now timestamptz default now())
returns table (member uuid, lang_code text, cats jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with m as (
    select p.id,
           coalesce(p.languages[1], 'fr') as lang,
           p_now at time zone coalesce(
             (select z.name from pg_catalog.pg_timezone_names z where z.name = p.timezone),
             'America/Toronto') as local_ts
      from public.profiles p
     where p.role in ('intercesseur', 'admin') and p.active
  ), per_cat as (
    select m.id, m.lang, m.local_ts::date as day, c.name,
           (select count(*) from public.member_category_items i
              join public.assignments a on a.id = i.assignment_id
              join public.prayer_requests r on r.id = a.request_id
             where i.category_id = c.id and r.status <> 'fermee') as n
      from m join public.member_categories c on c.member_id = m.id
     where c.email_reminder
       and extract(isodow from m.local_ts)::smallint = any (c.weekdays)
       and extract(hour from m.local_ts) >= 7
  ), d as (
    select per_cat.id, per_cat.lang, per_cat.day,
           jsonb_agg(jsonb_build_object('name', per_cat.name, 'count', per_cat.n) order by per_cat.name) as list
      from per_cat
     where per_cat.n > 0
     group by per_cat.id, per_cat.lang, per_cat.day
  ), claimed as (
    insert into private.reminder_sends (member_id, day)
    select d.id, d.day from d
    on conflict do nothing
    returning reminder_sends.member_id, reminder_sends.day
  )
  select d.id, d.lang, d.list from d join claimed k on k.member_id = d.id and k.day = d.day;
end;
$$;
revoke all on function private.claim_due_reminders(timestamptz) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.claim_due_reminders(timestamptz) to service_role;

-- La fonction serveur passe par l'API, qui ne voit que le schéma « public » :
-- une porte publique réservée au rôle de service.
create or replace function public.claim_due_reminders(p_now timestamptz default now())
returns table (member uuid, lang_code text, cats jsonb)
language sql security invoker set search_path = '' as $$
  select * from private.claim_due_reminders(p_now);
$$;
revoke all on function public.claim_due_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(timestamptz) to service_role;
