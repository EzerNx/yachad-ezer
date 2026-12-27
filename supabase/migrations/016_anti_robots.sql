-- =====================================================================
--  Yachad Ezer — migration 016 : anti-robots (Cloudflare Turnstile)
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  Le chemin d'une demande de prière :
--   1. Le navigateur résout le petit test Turnstile → un jeton Cloudflare.
--   2. La fonction « verifier-humain » vérifie ce jeton chez Cloudflare
--      (avec la clé secrète TURNSTILE_SECRET) et rend un « laissez-passer »
--      à usage unique, valable 10 minutes. La base n'en garde que l'empreinte.
--   3. Le navigateur envoie la demande avec ce laissez-passer (colonne
--      human_pass). Le déclencheur le consomme et vide la colonne : il n'est
--      jamais enregistré avec la demande.
--
--  Interrupteur : app_settings.require_human
--   · false (par défaut) : le laissez-passer est vérifié s'il est là, mais
--     une demande sans laissez-passer passe encore (rien ne casse pendant
--     l'installation) ;
--   · true : sans laissez-passer valide, la demande est refusée.
--  À mettre à true seulement quand tout fonctionne (voir docs/turnstile.md).
-- =====================================================================

create table if not exists private.human_passes (
  hash       text primary key check (char_length(hash) = 64),
  created_at timestamptz not null default now()
);
revoke all on private.human_passes from public, anon, authenticated;

alter table public.app_settings add column if not exists require_human boolean not null default false;

-- La colonne sert seulement à transporter le laissez-passer jusqu'au déclencheur.
alter table public.prayer_requests add column if not exists human_pass text;
alter table public.prayer_requests drop constraint if exists prayer_requests_human_pass_empty;
alter table public.prayer_requests add constraint prayer_requests_human_pass_empty check (human_pass is null);

-- ---------------------------------------------------------------------
-- 1. La fonction serveur dépose l'empreinte d'un laissez-passer
--    (rôle de service seulement : ni visiteur, ni intercesseur, ni admin)
-- ---------------------------------------------------------------------
create or replace function private.issue_human_pass(p_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'bad_hash' using errcode = 'P0001';
  end if;
  delete from private.human_passes where created_at < now() - interval '10 minutes';
  insert into private.human_passes (hash) values (p_hash) on conflict do nothing;
end;
$$;

create or replace function public.issue_human_pass(p_hash text)
returns void language sql volatile security invoker set search_path = '' as $$
  select private.issue_human_pass(p_hash);
$$;

revoke execute on function private.issue_human_pass(text) from public, anon, authenticated;
revoke execute on function public.issue_human_pass(text)  from public, anon, authenticated;
grant  execute on function private.issue_human_pass(text) to service_role;
grant  execute on function public.issue_human_pass(text)  to service_role;

-- ---------------------------------------------------------------------
-- 2. Le déclencheur d'une nouvelle demande consomme le laissez-passer
--    (même contenu qu'avant + le bloc « anti-robots »)
-- ---------------------------------------------------------------------
create or replace function private.prepare_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- sans 0/O ni 1/I/L
  v_code     text;
  v_ok       boolean := false;
begin
  -- Anti-robots : un laissez-passer ne sert qu'une fois (on le supprime en le lisant)
  if new.human_pass is not null then
    delete from private.human_passes
     where hash = encode(sha256(convert_to(new.human_pass, 'UTF8')), 'hex')
       and created_at > now() - interval '10 minutes';
    v_ok := found;
  end if;
  new.human_pass := null;   -- jamais enregistré avec la demande
  if not v_ok and coalesce((select require_human from public.app_settings where id = 1), false) then
    raise exception 'human_check' using errcode = 'P0001', hint = 'Vérification anti-robots manquante ou expirée.';
  end if;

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
