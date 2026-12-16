-- =====================================================================
--  Yachad Ezer — migration 008 : l'admin doit avoir saisi son code (aal2)
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor, SEULEMENT APRÈS avoir
--  activé la double authentification du compte admin (Réglages du site).
--  Sinon l'admin perd ses droits jusqu'à l'activation.
--
--  Pourquoi ? La partie 1 protège le site. Mais un jeton obtenu avec le
--  mot de passe seul (niveau « aal1 ») pouvait encore parler directement
--  à la base. Désormais, toutes les règles qui demandent « est-ce l'admin ? »
--  exigent aussi le niveau « aal2 » : mot de passe ET code à 6 chiffres.
--
--  Si le champ aal manque, ->> donne null, et null = 'aal2' n'est jamais
--  vrai : un jeton incomplet est refusé (refus par défaut).
-- =====================================================================

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())                  -- c'est bien ce compte
      and role = 'admin' and active                 -- il est admin actif
      and (select auth.jwt()) ->> 'aal' = 'aal2'    -- et il a saisi son code à 6 chiffres
  );
$$;
