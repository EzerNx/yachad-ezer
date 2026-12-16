-- =====================================================================
--  Yachad Ezer — migration 013 : « Verset du jour »
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  L'administrateur prépare des versets à l'avance (une date, une langue,
--  le texte et sa référence). La page d'accueil montre le plus récent dont
--  la date est arrivée, dans la langue du visiteur si elle existe.
--
--  Lecture : tout le monde, mais seulement les versets dont la date est passée
--  (pas de fuite des versets programmés). Écriture : l'admin seulement,
--  avec son code à 6 chiffres (private.is_admin exige aal2, migration 008).
-- =====================================================================

create table if not exists public.daily_verses (
  id          uuid primary key default gen_random_uuid(),
  verse_date  date not null default current_date,
  lang        text not null default 'fr',
  body        text not null check (char_length(body) between 3 and 600),
  reference   text not null check (char_length(reference) between 2 and 120),
  created_at  timestamptz not null default now(),
  unique (verse_date, lang)
);
alter table public.daily_verses drop constraint if exists daily_verses_lang_check;
alter table public.daily_verses add constraint daily_verses_lang_check
  check (lang in ('fr', 'en', 'es', 'pt', 'sw', 'ht', 'de', 'ru', 'zh', 'ko'));
alter table public.daily_verses enable row level security;

revoke all on public.daily_verses from public, anon, authenticated;
grant select (verse_date, lang, body, reference) on public.daily_verses to anon;
grant select, insert, update, delete on public.daily_verses to authenticated;

drop policy if exists "verset : visible le jour venu" on public.daily_verses;
create policy "verset : visible le jour venu" on public.daily_verses
  for select to anon, authenticated
  using (verse_date <= current_date or private.is_admin());
drop policy if exists "verset : l'admin ajoute" on public.daily_verses;
create policy "verset : l'admin ajoute" on public.daily_verses
  for insert to authenticated with check (private.is_admin());
drop policy if exists "verset : l'admin modifie" on public.daily_verses;
create policy "verset : l'admin modifie" on public.daily_verses
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy if exists "verset : l'admin supprime" on public.daily_verses;
create policy "verset : l'admin supprime" on public.daily_verses
  for delete to authenticated using (private.is_admin());

create index if not exists daily_verses_date_idx on public.daily_verses (verse_date desc);
