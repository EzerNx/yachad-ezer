-- =====================================================================
--  Yachad Ezer — migration 019 : pièces jointes + petit nettoyage sécurité
--
--  À exécuter UNE FOIS dans Supabase > SQL Editor. Relançable sans danger.
--
--  1. Les courriels écrits par l'admin (nouveau courriel, réponse) peuvent
--     porter des pièces jointes. Les fichiers ne sont pas gardés : on garde
--     seulement leurs noms, pour savoir ce qui a été envoyé.
--  2. Le conseiller sécurité de Supabase signalait que public.rls_auto_enable()
--     (fonction créée par Supabase pour activer RLS sur les nouvelles tables)
--     pouvait être appelée par le public. On retire ce droit ; elle continue
--     de fonctionner comme déclencheur.
-- =====================================================================

alter table public.outbound_emails add column if not exists attachment_names text[] not null default '{}';
alter table public.inbound_replies add column if not exists attachment_names text[] not null default '{}';

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;
