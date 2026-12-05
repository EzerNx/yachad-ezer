-- =====================================================================
-- Migration 006 : l'intercesseur voit où en est son observation
-- ---------------------------------------------------------------------
-- Avant : l'intercesseur voyait seulement « Lue » ou « Transmise », sans date.
-- Maintenant : la base note elle-même QUAND l'observation a été prise en charge
-- (read_at) et QUAND elle a été transmise (transmitted_at). Le site affiche
-- ces étapes avec leur date dans l'espace de l'intercesseur.
--
-- Pourquoi un déclencheur (trigger) plutôt que le navigateur de l'admin ?
-- La date vient de l'horloge du serveur : personne ne peut l'inventer, et
-- elle est posée même quand c'est la fonction de courriel qui transmet.
--
-- À exécuter une fois dans Supabase (SQL Editor). Relançable sans risque.
-- =====================================================================

alter table public.observations add column if not exists read_at timestamptz;

-- Les observations déjà lues ou transmises avant cette migration :
-- on prend la meilleure date connue (transmise, sinon écrite).
update public.observations
   set read_at = coalesce(transmitted_at, created_at)
 where status in ('lue', 'transmise') and read_at is null;

create or replace function private.observation_dates()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- À l'écriture : aucune date de suivi ne peut être fournie par l'intercesseur.
  if tg_op = 'INSERT' then
    new.read_at := null;
    new.transmitted_at := null;
    return new;
  end if;

  -- Un statut ne recule jamais : une observation transmise reste transmise.
  if old.status = 'transmise' and new.status <> 'transmise' then
    raise exception 'status_cannot_go_back' using errcode = '22023';
  end if;
  if old.status = 'lue' and new.status = 'nouvelle' then
    raise exception 'status_cannot_go_back' using errcode = '22023';
  end if;

  -- Les dates sont posées par le serveur, une seule fois.
  if new.status in ('lue', 'transmise') then
    new.read_at := coalesce(old.read_at, now());
  else
    new.read_at := old.read_at;
  end if;
  if new.status = 'transmise' then
    new.transmitted_at := coalesce(old.transmitted_at, now());
  else
    new.transmitted_at := old.transmitted_at;
  end if;
  return new;
end;
$$;

drop trigger if exists observation_dates on public.observations;
create trigger observation_dates
  before insert or update on public.observations
  for each row execute function private.observation_dates();
