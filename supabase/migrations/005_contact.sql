-- =====================================================================
--  Yachad Ezer — migration 005 : « Nous contacter »
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor, APRÈS 004.
--  Elle peut être relancée sans danger.
--
--  Un visiteur (ou un intercesseur connecté) envoie un message :
--  un problème, une idée d'amélioration, une question.
--  · Il écrit seulement par la fonction send_contact (contrôles + anti-spam).
--  · Personne ne peut relire les messages, sauf l'admin.
--  · Les messages sont effacés automatiquement après 6 mois (Loi 25, RGPD).
-- =====================================================================

create table if not exists public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('bug', 'idee', 'question', 'autre')),
  body       text not null check (char_length(body) between 10 and 2000),
  email      text check (email is null or (char_length(email) <= 120 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$')),
  page       text check (page is null or char_length(page) <= 200),
  tech       text check (tech is null or char_length(tech) <= 300),  -- navigateur et appareil, seulement si la personne l'accepte
  lang       text not null default 'fr' check (lang = any (array['fr','en','es','pt','sw','ht','de','ru','zh','ko'])),
  member_id  uuid references public.profiles (id) on delete set null,  -- rempli si un intercesseur connecté écrit
  status     text not null default 'nouveau' check (status in ('nouveau', 'en_cours', 'traite')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '6 months'
);
create index if not exists contact_messages_created_idx on public.contact_messages (created_at desc);

-- Accès : RIEN pour le public. L'admin lit, change le statut, supprime.
alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
grant select, delete on public.contact_messages to authenticated;
grant update (status) on public.contact_messages to authenticated;   -- l'admin ne peut changer QUE le statut
grant select, insert, update, delete on public.contact_messages to service_role;

drop policy if exists "contact : l'admin lit" on public.contact_messages;
create policy "contact : l'admin lit" on public.contact_messages
  for select to authenticated using (private.is_admin());
drop policy if exists "contact : l'admin change le statut" on public.contact_messages;
create policy "contact : l'admin change le statut" on public.contact_messages
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
drop policy if exists "contact : l'admin supprime" on public.contact_messages;
create policy "contact : l'admin supprime" on public.contact_messages
  for delete to authenticated using (private.is_admin());

-- ---------------------------------------------------------------------
-- La seule porte d'entrée : vérifie, limite (3 par heure par personne,
-- 60 par heure en tout), puis enregistre. Renvoie seulement « ok ».
-- ---------------------------------------------------------------------
create or replace function private.send_contact(p_kind text, p_body text, p_email text, p_page text, p_tech text, p_lang text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if p_kind is null or p_kind not in ('bug', 'idee', 'question', 'autre') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(p_body, ''))) < 10 then
    raise exception 'body_too_short' using errcode = '22023';
  end if;
  perform private.check_rate('contact', 3, 60);
  insert into public.contact_messages (kind, body, email, page, tech, lang, member_id)
  values (p_kind,
          left(trim(p_body), 2000),
          v_email,
          nullif(left(trim(coalesce(p_page, '')), 200), ''),
          nullif(left(trim(coalesce(p_tech, '')), 300), ''),
          case when p_lang = any (private.site_langs()) then p_lang else 'fr' end,
          (select id from public.profiles where id = (select auth.uid())));
  return true;
end;
$$;

create or replace function public.send_contact(p_kind text, p_body text, p_email text default null,
                                               p_page text default null, p_tech text default null, p_lang text default 'fr')
returns boolean language sql volatile security invoker set search_path = '' as $$
  select private.send_contact(p_kind, p_body, p_email, p_page, p_tech, p_lang);
$$;

revoke execute on function private.send_contact(text, text, text, text, text, text) from public;
grant execute on function private.send_contact(text, text, text, text, text, text) to anon, authenticated;
revoke execute on function public.send_contact(text, text, text, text, text, text) from public;
grant execute on function public.send_contact(text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Purge quotidienne : on ajoute les messages de plus de 6 mois
-- (le reste de la purge est identique à la migration 002).
-- ---------------------------------------------------------------------
create or replace function private.purge_loi25()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.prayer_requests where expires_at < now();
  delete from auth.users where id in (
    select id from public.profiles where role = 'refuse' and created_at < now() - interval '30 days');
  delete from public.testimonies where status = 'refuse' and created_at < now() - interval '30 days';
  delete from public.contact_messages where expires_at < now();
  delete from private.rate_events where at < now() - interval '1 day';
end;
$$;
revoke execute on function private.purge_loi25() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- « Télécharger mes données » (RGPD art. 15 et 20) : on ajoute les messages
-- qu'un intercesseur connecté a envoyés. Le reste est identique à la 004.
-- ---------------------------------------------------------------------
create or replace function private.export_my_data()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'generated_at', now(),
    'account', (select jsonb_build_object('email', u.email, 'created_at', u.created_at)
                from auth.users u where u.id = v_uid),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = v_uid),
    'availability', coalesce((select jsonb_agg(jsonb_build_object(
                        'weekday', a.weekday, 'start_min', a.start_min, 'end_min', a.end_min)
                        order by a.weekday, a.start_min)
                      from public.availability a where a.member_id = v_uid), '[]'),
    'assignments', coalesce((select jsonb_agg(jsonb_build_object(
                        'code', r.code, 'assigned_at', s.assigned_at, 'prayed_at', s.prayed_at)
                        order by s.assigned_at)
                      from public.assignments s join public.prayer_requests r on r.id = s.request_id
                      where s.member_id = v_uid), '[]'),
    'observations', coalesce((select jsonb_agg(jsonb_build_object(
                        'code', r.code, 'body', o.body, 'status', o.status, 'created_at', o.created_at)
                        order by o.created_at)
                      from public.observations o join public.prayer_requests r on r.id = o.request_id
                      where o.member_id = v_uid), '[]'),
    'contact_messages', coalesce((select jsonb_agg(jsonb_build_object(
                        'kind', c.kind, 'body', c.body, 'email', c.email, 'page', c.page, 'tech', c.tech,
                        'status', c.status, 'created_at', c.created_at, 'expires_at', c.expires_at)
                        order by c.created_at)
                      from public.contact_messages c where c.member_id = v_uid), '[]')
  );
end;
$$;
revoke execute on function private.export_my_data() from public, anon;
grant execute on function private.export_my_data() to authenticated;
