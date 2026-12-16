-- =====================================================================
--  Yachad Ezer — migration 012 : compteur « prières offertes cette semaine »
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  La page d'accueil affiche un chiffre sobre : combien de fois des
--  intercesseurs ont coché « J'ai prié » ces 7 derniers jours.
--  La fonction ne renvoie QU'UN NOMBRE : aucune demande, aucun code,
--  aucun nom. Le site masque le chiffre tant qu'il est inférieur à 5.
-- =====================================================================

create or replace function private.prayers_this_week()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.assignments
  where prayed_at >= now() - interval '7 days';
$$;

create or replace function public.prayers_this_week()
returns integer language sql stable security invoker set search_path = '' as $$
  select private.prayers_this_week();
$$;

-- Par défaut, Postgres donne EXECUTE à tout le monde : on retire, puis on donne exprès.
revoke all on function private.prayers_this_week() from public;
revoke all on function public.prayers_this_week() from public;
grant execute on function private.prayers_this_week() to anon, authenticated;
grant execute on function public.prayers_this_week() to anon, authenticated;
