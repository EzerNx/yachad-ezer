-- =====================================================================
--  Yachad Ezer — migration 015 : consentement « réseaux sociaux »
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  Accepter qu'un témoignage paraisse sur le site n'est pas accepter qu'il
--  paraisse sur Instagram, TikTok ou dans une vidéo (Loi 25 : un consentement
--  par usage). On garde donc une deuxième date de consentement, séparée :
--   · social_consent_at vide  → réseaux sociaux interdits ;
--   · social_consent_at daté  → la personne a coché la case, à ce moment-là.
--  Seule la personne (avec son lien de suivi) peut la remplir. L'admin ne peut
--  ni l'inventer ni la modifier : le déclencheur la remet à sa valeur d'avant.
-- =====================================================================

alter table public.testimonies add column if not exists social_consent_at timestamptz;

-- ---------------------------------------------------------------------
-- 1. add_testimony reçoit un 5e paramètre : p_social (faux par défaut)
--    On supprime l'ancienne version à 4 paramètres pour qu'il n'en reste
--    qu'une. Les appels à 2, 3 ou 4 paramètres fonctionnent toujours.
-- ---------------------------------------------------------------------
drop function if exists public.add_testimony(text, text, text, text);
drop function if exists private.add_testimony(text, text, text, text);

create or replace function private.add_testimony(p_token text, p_body text, p_name text, p_lang text, p_social boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_request uuid;
  v_id      uuid;
begin
  select id into v_request from public.prayer_requests where follow_hash = private.token_hash(p_token);
  if v_request is null then
    raise exception 'invalid_token' using errcode = 'P0001';
  end if;
  if (select count(*) from public.testimonies where request_id = v_request) >= 3 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  perform private.check_rate('temoignage', 3, 30);
  insert into public.testimonies (request_id, body, display_name, lang, social_consent_at)
  values (v_request, trim(p_body), left(trim(coalesce(p_name, '')), 40),
          case when p_lang = any (private.site_langs()) then p_lang else 'fr' end,
          case when p_social is true then now() end)   -- vide si non coché ou absent
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.add_testimony(p_token text, p_body text, p_name text default '',
                                                p_lang text default 'fr', p_social boolean default false)
returns uuid language sql volatile security invoker set search_path = '' as $$
  select private.add_testimony(p_token, p_body, p_name, p_lang, p_social);
$$;

revoke execute on function private.add_testimony(text, text, text, text, boolean) from public, anon, authenticated;
grant  execute on function private.add_testimony(text, text, text, text, boolean) to anon, authenticated;
revoke execute on function public.add_testimony(text, text, text, text, boolean) from public;
grant  execute on function public.add_testimony(text, text, text, text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. L'admin peut publier, refuser… mais pas toucher aux consentements
-- ---------------------------------------------------------------------
create or replace function private.on_testimony_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'publie' and old.status is distinct from 'publie' then
    new.published_at := now();
  elsif new.status <> 'publie' then
    new.published_at := null;
  end if;
  new.body := old.body;                 -- le texte de la personne ne peut pas être réécrit
  new.request_id := old.request_id;
  new.created_at := old.created_at;
  new.publish_consent_at := old.publish_consent_at;
  new.social_consent_at := old.social_consent_at;   -- nouveau : consentement réseaux intouchable
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. « Télécharger mes données » montre aussi ce consentement (droit d'accès)
-- ---------------------------------------------------------------------
create or replace function private.request_export(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r public.prayer_requests;
begin
  select * into r from public.prayer_requests where follow_hash = private.token_hash(p_token);
  if r.id is null then
    raise exception 'invalid_token' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'generated_at', now(),
    'request', jsonb_build_object(
       'code', r.code, 'body', r.body, 'needs', r.needs, 'lang', r.lang,
       'wants_contact', r.wants_contact, 'status', r.status,
       'created_at', r.created_at, 'consent_at', r.consent_at, 'expires_at', r.expires_at),
    'identity', (select jsonb_build_object(
       'first_name', p.first_name, 'contact_method', p.contact_method,
       'contact_value', p.contact_value, 'contact_consent_at', p.contact_consent_at)
       from public.request_private p where p.request_id = r.id),
    'prayed_count', (select count(*) from public.assignments a where a.request_id = r.id and a.prayed_at is not null),
    'testimonies', coalesce((select jsonb_agg(jsonb_build_object(
       'body', t.body, 'display_name', t.display_name, 'status', t.status, 'created_at', t.created_at,
       'social_consent_at', t.social_consent_at))
       from public.testimonies t where t.request_id = r.id), '[]')
  );
end;
$$;
