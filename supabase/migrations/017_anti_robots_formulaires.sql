-- =====================================================================
--  Yachad Ezer — migration 017 : anti-robots sur « Nous contacter »
--  et sur l'inscription des intercesseurs
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor, APRÈS la migration 016.
--  Relançable sans danger.
--
--  Même laissez-passer que pour les demandes (fonction verifier-humain,
--  10 minutes, usage unique) et même interrupteur app_settings.require_human.
--   · send_contact reçoit un 7e paramètre p_pass ;
--   · l'inscription (signUp) envoie le laissez-passer dans ses métadonnées :
--     le déclencheur de création de compte le vérifie, puis l'efface.
--  Un compte créé par l'admin dans le tableau de bord de Supabase (case
--  « Auto Confirm User ») n'est pas concerné.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Une seule fonction pour vérifier un laissez-passer
-- ---------------------------------------------------------------------
create or replace function private.check_human(p_pass text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ok boolean := false;
begin
  if p_pass is not null and p_pass <> '' then
    delete from private.human_passes
     where hash = encode(sha256(convert_to(p_pass, 'UTF8')), 'hex')
       and created_at > now() - interval '10 minutes';
    v_ok := found;   -- supprimé en le lisant : il ne sert qu'une fois
  end if;
  if not v_ok and coalesce((select require_human from public.app_settings where id = 1), false) then
    raise exception 'human_check' using errcode = 'P0001', hint = 'Vérification anti-robots manquante ou expirée.';
  end if;
end;
$$;
revoke execute on function private.check_human(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Les demandes de prière utilisent cette fonction (même comportement qu'en 016)
-- ---------------------------------------------------------------------
create or replace function private.prepare_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- sans 0/O ni 1/I/L
  v_code     text;
begin
  perform private.check_human(new.human_pass);   -- anti-robots (migration 017)
  new.human_pass := null;                        -- jamais enregistré avec la demande

  perform private.check_rate('demande', 5, 120);   -- 5 par personne / heure, 120 au total / heure

  loop
    v_code := 'YE-';
    for i in 1..4 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.prayer_requests where code = v_code);
  end loop;

  new.code       := v_code;
  new.status     := 'nouvelle';
  new.created_at := now();
  new.consent_at := now();
  new.expires_at := now() + interval '6 months';
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. « Nous contacter » : 7e paramètre p_pass
-- ---------------------------------------------------------------------
drop function if exists public.send_contact(text, text, text, text, text, text);
drop function if exists private.send_contact(text, text, text, text, text, text);

create or replace function private.send_contact(p_kind text, p_body text, p_email text, p_page text, p_tech text, p_lang text, p_pass text)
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
  perform private.check_human(p_pass);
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
                                               p_page text default null, p_tech text default null,
                                               p_lang text default 'fr', p_pass text default null)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select private.send_contact(p_kind, p_body, p_email, p_page, p_tech, p_lang, p_pass);
$$;

revoke execute on function private.send_contact(text, text, text, text, text, text, text) from public, anon, authenticated;
grant  execute on function private.send_contact(text, text, text, text, text, text, text) to anon, authenticated;
revoke execute on function public.send_contact(text, text, text, text, text, text, text) from public;
grant  execute on function public.send_contact(text, text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Création de compte (inscription des intercesseurs)
--    (même contenu qu'en 004 + le laissez-passer, vérifié puis effacé)
-- ---------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  m        jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_langs  text[];
  v_cc     text  := upper(coalesce(m ->> 'country', ''));
  v_tz     text  := coalesce(m ->> 'timezone', '');
begin
  -- Anti-robots : une inscription faite depuis le site porte un laissez-passer.
  -- Un compte créé par l'admin dans le tableau de bord (déjà confirmé) n'en a pas besoin.
  if new.email_confirmed_at is null then
    perform private.check_human(m ->> 'human_pass');
  end if;

  if jsonb_typeof(m -> 'languages') = 'array' then
    select coalesce(array_agg(x order by n), '{}') into v_langs
    from (select lower(e) as x, min(n) as n
          from jsonb_array_elements_text(m -> 'languages') with ordinality j(e, n)
          where lower(e) ~ '^[a-z]{2,3}$'
          group by lower(e) order by min(n) limit 8) s;
  end if;
  if v_langs is null or cardinality(v_langs) = 0 then v_langs := array['fr']; end if;
  if v_cc !~ '^[A-Z]{2}$' then v_cc := ''; end if;
  if not private.valid_timezone(v_tz) then v_tz := 'America/Toronto'; end if;

  insert into public.profiles (id, display_name, church, motivation, engagement_at, languages, country, timezone)
  values (
    new.id,
    left(coalesce(m ->> 'display_name', ''), 80),
    left(coalesce(m ->> 'church', ''), 120),
    left(coalesce(m ->> 'motivation', ''), 1000),
    case when (m ->> 'engagement') = 'true' then now() end,
    v_langs, v_cc, v_tz
  );

  -- Disponibilités données dans le formulaire : [{"d":1,"s":360,"e":420}, …]
  -- Seules les lignes valides sont gardées (au plus 28), les autres sont ignorées.
  if jsonb_typeof(m -> 'availability') = 'array' then
    insert into public.availability (member_id, weekday, start_min, end_min)
    select new.id, (x ->> 'd')::smallint, (x ->> 's')::smallint, (x ->> 'e')::smallint
    from (select x from jsonb_array_elements(m -> 'availability') x limit 28) a
    where jsonb_typeof(x) = 'object'
      and coalesce(x ->> 'd', '') ~ '^[1-7]$'
      and coalesce(x ->> 's', '') ~ '^[0-9]{1,4}$'
      and coalesce(x ->> 'e', '') ~ '^[0-9]{1,4}$'
      and (x ->> 's')::int between 0 and 1439
      and (x ->> 'e')::int between 1 and 1440
      and (x ->> 'e')::int > (x ->> 's')::int
    on conflict do nothing;
  end if;

  -- Minimisation : ces informations sont maintenant dans le profil.
  -- On les retire des métadonnées du compte (sinon elles resteraient en double,
  -- et voyageraient dans chaque jeton de connexion). On garde seulement le nom.
  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
      - 'church' - 'motivation' - 'languages' - 'country' - 'timezone' - 'availability' - 'engagement' - 'human_pass'
  where id = new.id;
  return new;
end;
$$;
