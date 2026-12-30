-- =====================================================================
--  Yachad Ezer — tests de sécurité de la base de données
--
--  On joue tour à tour le rôle d'un visiteur, d'un candidat, d'un
--  intercesseur, d'un intercesseur en pause et de l'admin, et on vérifie
--  que chacun ne peut faire QUE ce qui est prévu.
--
--  Chaque test affiche « PASS | ... » ou « FAIL | ... ».
--  Lancement : bash tests/run.sh
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\o /dev/null

-- ---------------------------------------------------------------------
-- Outils de test
-- ---------------------------------------------------------------------
create schema t;
grant usage on schema t to anon, authenticated;

-- Afficher le résultat d'un test
create function t.ok(cond boolean, name text) returns void language plpgsql as $$
begin
  if coalesce(cond, false) then raise notice 'PASS | %', name;
  else raise warning 'FAIL | %', name; end if;
end $$;

-- Nombre de lignes visibles (-1 = accès refusé)
create function t.n(q text) returns int language plpgsql as $$
declare c int;
begin
  execute 'select count(*) from (' || q || ') s' into c;
  return c;
exception when insufficient_privilege then return -1;
end $$;

-- Nombre de lignes modifiées par une écriture (-1 = refusée ou en erreur)
create function t.w(q text) returns int language plpgsql as $$
declare c int;
begin
  execute q;
  get diagnostics c = row_count;
  return c;
exception when others then return -1;
end $$;

-- Vrai si la commande échoue
create function t.fails(q text) returns boolean language plpgsql as $$
begin
  execute q;
  return false;
exception when others then return true;
end $$;

-- Changer d'identité : rôle, utilisateur connecté, adresse IP
create function t.as(p_role text, p_uid text default '', p_ip text default '10.0.0.1', p_aal text default 'aal2') returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', coalesce(p_uid, ''), false);
  perform set_config('request.jwt.claims', json_build_object('sub', coalesce(p_uid, ''), 'role', p_role, 'aal', p_aal)::text, false);
  perform set_config('request.headers', json_build_object('x-forwarded-for', p_ip)::text, false);
  if p_role <> 'postgres' then execute format('set role %I', p_role); end if;
end $$;

grant execute on all functions in schema t to anon, authenticated;

-- ---------------------------------------------------------------------
-- Données de départ (en tant que propriétaire de la base)
-- ---------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test',  '{"display_name":"Admin","engagement":"true"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'int1@test',   '{"display_name":"Ruth","engagement":"true"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'int2@test',   '{"display_name":"Paul","engagement":"true"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'pause@test',  '{"display_name":"Silas","engagement":"true"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'cand@test',   '{"display_name":"Candidat","role":"admin"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'refuse@test', '{"display_name":"Refusé"}');

update public.profiles set role = 'admin',        active = true  where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'intercesseur', active = true  where id in ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2');
update public.profiles set role = 'intercesseur', active = true  where id = '00000000-0000-0000-0000-0000000000b3';
update public.profiles set role = 'refuse',       active = false where id = '00000000-0000-0000-0000-0000000000c2';
update public.app_settings set auto_assign = false, per_request = 1;

\echo
\echo '== Inscription =='
select t.ok((select role from public.profiles where id = '00000000-0000-0000-0000-0000000000c1') = 'candidat',
  'Un nouvel inscrit est « candidat », même s''il essaie de se déclarer admin dans ses métadonnées');

-- ---------------------------------------------------------------------
\echo
\echo '== Visiteur anonyme : envoi d''une demande =='
-- ---------------------------------------------------------------------
select t.as('anon', '', '10.0.0.1');
insert into public.prayer_requests (id, body, needs, wants_contact, age_confirmed, lang, follow_hash, code, status, expires_at)
values ('11111111-1111-1111-1111-111111111111', 'Priez pour mon travail', '{priere,suivi}', true, true, 'fr',
        encode(sha256(convert_to('jeton-secret-de-test-0123456789abcdef', 'UTF8')), 'hex'),
        'HACK', 'fermee', '2099-01-01');
insert into public.request_private (request_id, first_name, contact_method, contact_value, contact_consent_at)
values ('11111111-1111-1111-1111-111111111111', 'Jean', 'courriel', 'jean@test', now());
select t.as('anon', '', '10.0.0.2');
insert into public.prayer_requests (id, body, age_confirmed) values ('22222222-2222-2222-2222-222222222222', 'Pour ma famille', true);
select t.as('anon', '', '10.0.0.3');
insert into public.prayer_requests (id, body, age_confirmed) values ('33333333-3333-3333-3333-333333333333', 'Pour ma santé', true);
select t.as('anon', '', '10.0.0.4');
insert into public.prayer_requests (id, body, age_confirmed) values ('44444444-4444-4444-4444-444444444444', 'Pour mes études', true);

select t.as('postgres');
select t.ok((select code ~ '^YE-[A-Z2-9]{4}$' from public.prayer_requests where id = '11111111-1111-1111-1111-111111111111'),
  'Le visiteur ne choisit pas le code : la base l''impose (YE-XXXX)');
select t.ok((select status = 'nouvelle' from public.prayer_requests where id = '11111111-1111-1111-1111-111111111111'),
  'Le visiteur ne choisit pas le statut');
select t.ok((select expires_at < now() + interval '7 months' from public.prayer_requests where id = '11111111-1111-1111-1111-111111111111'),
  'Le visiteur ne peut pas prolonger la conservation au-delà de 6 mois');

-- Attributions de départ (posées à la main pour des tests prévisibles)
insert into public.assignments (request_id, member_id) values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000b1'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-0000000000b2'),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-0000000000b3');
update public.prayer_requests set status = 'assignee' where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333');
update public.profiles set active = false where id = '00000000-0000-0000-0000-0000000000b3';   -- Silas est mis en pause
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b2');
insert into public.observations (request_id, member_id, body) values ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-0000000000b2', 'Observation de Paul');

-- ---------------------------------------------------------------------
\echo
\echo '== Visiteur anonyme : ce qu''il ne doit PAS pouvoir faire =='
-- ---------------------------------------------------------------------
select t.as('anon', '', '10.0.0.9');
select t.ok(t.n('select * from public.prayer_requests') <= 0, 'Le visiteur ne lit aucune demande');
select t.ok(t.n('select * from public.request_private') <= 0, 'Le visiteur ne lit aucune identité ni coordonnée');
select t.ok(t.n('select * from public.profiles') <= 0, 'Le visiteur ne lit aucun profil');
select t.ok(t.n('select * from public.assignments') <= 0, 'Le visiteur ne lit aucune attribution');
select t.ok(t.n('select * from public.observations') <= 0, 'Le visiteur ne lit aucune observation');
select t.ok(t.n('select * from public.app_settings') <= 0, 'Le visiteur ne lit pas les réglages');
select t.ok(t.n('select * from private.secrets') <= 0, 'Le visiteur ne lit pas le sel secret de l''anti-spam');
select t.ok(t.n('select * from private.rate_events') <= 0, 'Le visiteur ne lit pas le journal anti-spam');
select t.ok(t.w('update public.prayer_requests set body = ''piraté''') <= 0, 'Le visiteur ne modifie aucune demande');
select t.ok(t.w('delete from public.prayer_requests') <= 0, 'Le visiteur ne supprime aucune demande');
select t.ok(t.fails('select public.distribute_new_requests()'), 'Le visiteur ne peut pas lancer la répartition');
select t.ok(t.fails('select public.delete_member(''00000000-0000-0000-0000-0000000000b1'')'), 'Le visiteur ne peut supprimer aucun compte');
select t.ok(t.fails('select private.assign_request(''44444444-4444-4444-4444-444444444444'', 5)'), 'Le visiteur ne peut pas appeler les fonctions internes');
select t.ok(t.fails('select private.purge_loi25()'), 'Le visiteur ne peut pas lancer le nettoyage');
select t.ok(t.fails('insert into public.request_private (request_id, first_name) values (''11111111-1111-1111-1111-111111111111'', ''Pirate'')'),
  'Le visiteur ne peut pas remplacer l''identité d''une demande existante');
select t.ok(t.fails('insert into public.prayer_requests (body, needs, age_confirmed) values (''Bonjour test'', ''{argent}'', true)'),
  'Un besoin inconnu est refusé');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed) values (repeat(''x'', 1501), true)'),
  'Un texte de plus de 1500 caractères est refusé');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed, lang) values (''Bonjour test'', true, ''xx'')'),
  'Une langue inconnue est refusée');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed, follow_hash) values (''Bonjour test'', true, ''<script>'')'),
  'Une empreinte de suivi mal formée est refusée');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed) values (''Bonjour test'', false)'),
  'Sans confirmation d''âge, la demande est refusée');

select t.as('postgres');
update public.prayer_requests set created_at = now() - interval '1 hour' where id = '44444444-4444-4444-4444-444444444444';
select t.as('anon', '', '10.0.0.9');
select t.ok(t.fails('insert into public.request_private (request_id, first_name) values (''44444444-4444-4444-4444-444444444444'', ''Tard'')'),
  'On ne peut plus rattacher une identité à une demande de plus de 15 minutes');

-- ---------------------------------------------------------------------
\echo
\echo '== Anti-spam =='
-- ---------------------------------------------------------------------
select t.as('anon', '', '172.16.5.5');
select t.ok(t.w('insert into public.prayer_requests (body, age_confirmed) values (''spam 1'', true)') = 1, 'Envoi 1 sur 5 accepté');
select t.w('insert into public.prayer_requests (body, age_confirmed) values (''spam 2'', true)');
select t.w('insert into public.prayer_requests (body, age_confirmed) values (''spam 3'', true)');
select t.w('insert into public.prayer_requests (body, age_confirmed) values (''spam 4'', true)');
select t.ok(t.w('insert into public.prayer_requests (body, age_confirmed) values (''spam 5'', true)') = 1, 'Envoi 5 sur 5 accepté');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed) values (''spam 6'', true)'),
  'Le 6e envoi dans l''heure depuis la même adresse est bloqué');
select t.as('anon', '', '172.16.5.6');
select t.ok(t.w('insert into public.prayer_requests (body, age_confirmed) values (''autre personne'', true)') = 1,
  'Une autre adresse peut toujours envoyer');
select t.as('postgres');
select t.ok(not exists (select 1 from private.rate_events where bucket like '%172.16%'),
  'L''adresse IP n''est jamais enregistrée en clair (seulement une empreinte)');
delete from public.prayer_requests where body like 'spam%' or body = 'autre personne';

-- ---------------------------------------------------------------------
\echo
\echo '== Lien de suivi privé =='
-- ---------------------------------------------------------------------
select t.as('anon', '', '10.0.0.20');
select t.ok(t.n('select * from public.request_status(''jeton-secret-de-test-0123456789abcdef'')') = 1, 'Le bon lien montre l''état de la demande');
select t.ok((select prayed_count = 0 and intercessor_count = 1 from public.request_status('jeton-secret-de-test-0123456789abcdef')),
  'Le suivi montre le nombre d''intercesseurs');
select t.ok((select count(*) from json_object_keys((select row_to_json(s) from public.request_status('jeton-secret-de-test-0123456789abcdef') s))
       where json_object_keys in ('body', 'first_name', 'contact_value')) = 0,
  'Le suivi ne révèle ni le texte, ni le prénom, ni les coordonnées');
select t.ok(t.n('select * from public.request_status(''mauvais-jeton-0123456789abcdef'')') = 0, 'Un mauvais lien ne montre rien');
select t.ok(t.n('select * from public.request_status(''court'')') = 0, 'Un lien trop court ne montre rien');
select t.ok(t.n('select * from public.request_status(null)') = 0, 'Un lien vide ne montre rien');

\echo
\echo '== Témoignages =='
select t.ok(t.fails('select public.add_testimony(''mauvais-jeton-0123456789abcdef'', ''Dieu a répondu à ma prière'')'),
  'Impossible d''envoyer un témoignage sans un vrai lien de suivi');
select t.ok((select public.add_testimony('jeton-secret-de-test-0123456789abcdef', 'Dieu a répondu à ma prière, merci !', 'Jean', 'fr')) is not null,
  'Avec son lien, la personne peut envoyer un témoignage');
select t.ok(t.n('select id, body from public.testimonies') = 0, 'Un témoignage non validé reste invisible au public');
select t.ok(t.w('update public.testimonies set status = ''publie''') <= 0, 'Le visiteur ne peut pas publier un témoignage');

select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.n('select * from public.testimonies') = 0, 'Un intercesseur ne voit pas les témoignages en attente');
select t.ok(t.w('update public.testimonies set status = ''publie''') <= 0, 'Un intercesseur ne peut pas publier un témoignage');

select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
update public.testimonies set status = 'publie', body = 'Texte réécrit par l''admin', published_at = '2000-01-01';
select t.ok((select body = 'Dieu a répondu à ma prière, merci !' from public.testimonies limit 1),
  'Même l''admin ne peut pas réécrire les mots d''un témoignage');
select t.ok((select published_at > now() - interval '1 minute' from public.testimonies limit 1),
  'La date de publication est fixée par la base, pas par le navigateur');

select t.as('anon', '', '10.0.0.21');
select t.ok(t.n('select body, display_name from public.testimonies') = 1, 'Un témoignage publié est visible par tous');
select t.ok(t.n('select status from public.testimonies') = -1, 'Le public ne voit pas les colonnes internes (statut)');
select t.ok(t.n('select request_id from public.testimonies') = -1, 'Le public ne peut pas relier un témoignage à une demande');

-- ---------------------------------------------------------------------
\echo
\echo '== Candidat (inscrit, pas encore accepté) =='
-- ---------------------------------------------------------------------
select t.as('authenticated', '00000000-0000-0000-0000-0000000000c1');
select t.ok(t.n('select * from public.prayer_requests') = 0, 'Le candidat ne voit aucune demande');
select t.ok(t.n('select * from public.profiles') = 1, 'Le candidat ne voit que son propre profil');
select t.ok(t.fails('update public.profiles set role = ''admin'' where id = ''00000000-0000-0000-0000-0000000000c1'''), 'Le candidat ne peut pas se nommer admin');
select t.ok(t.fails('update public.profiles set active = true where id = ''00000000-0000-0000-0000-0000000000c1'''), 'Le candidat ne peut pas s''activer lui-même');
select t.ok(t.w('update public.profiles set display_name = ''X'' where id = ''00000000-0000-0000-0000-0000000000a1''') <= 0, 'Le candidat ne peut pas modifier le profil de l''admin');
select t.ok(t.fails('insert into public.observations (request_id, member_id, body) values (''11111111-1111-1111-1111-111111111111'', ''00000000-0000-0000-0000-0000000000c1'', ''test'')'),
  'Le candidat ne peut pas écrire d''observation');

-- ---------------------------------------------------------------------
\echo
\echo '== Intercesseur =='
-- ---------------------------------------------------------------------
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.n('select * from public.prayer_requests') = 1, 'Ruth ne voit QUE la demande qui lui est confiée');
select t.ok(t.n('select * from public.request_private') = 0, 'Ruth ne voit jamais l''identité ni les coordonnées');
select t.ok(t.n('select * from public.profiles') = 1, 'Ruth ne voit pas les profils des autres');
select t.ok(t.n('select * from public.observations') = 0, 'Ruth ne lit pas les observations de Paul');
select t.ok(t.n('select * from public.assignments') = 1, 'Ruth ne voit que ses propres attributions');
select t.ok(t.n('select * from public.app_settings') = 0, 'Ruth ne voit pas les réglages');
select t.ok(t.w('insert into public.observations (request_id, member_id, body) values (''11111111-1111-1111-1111-111111111111'', ''00000000-0000-0000-0000-0000000000b1'', ''J''''ai prié'')') = 1,
  'Ruth peut écrire une observation sur SA demande');
select t.ok(t.fails('insert into public.observations (request_id, member_id, body) values (''22222222-2222-2222-2222-222222222222'', ''00000000-0000-0000-0000-0000000000b1'', ''test'')'),
  'Ruth ne peut pas écrire sur une demande qui ne lui est pas confiée');
select t.ok(t.fails('insert into public.observations (request_id, member_id, body) values (''11111111-1111-1111-1111-111111111111'', ''00000000-0000-0000-0000-0000000000b2'', ''usurpation'')'),
  'Ruth ne peut pas écrire au nom de Paul');
select t.ok(t.fails('insert into public.observations (request_id, member_id, body, status) values (''11111111-1111-1111-1111-111111111111'', ''00000000-0000-0000-0000-0000000000b1'', ''test'', ''transmise'')'),
  'Ruth ne peut pas marquer sa propre observation comme transmise');
select t.ok(t.w('update public.observations set status = ''transmise''') <= 0, 'Ruth ne peut pas changer le statut des observations');
select t.ok(t.fails('insert into public.assignments (request_id, member_id) values (''22222222-2222-2222-2222-222222222222'', ''00000000-0000-0000-0000-0000000000b1'')'),
  'Ruth ne peut pas s''attribuer une demande');
select t.ok(t.w('update public.assignments set prayed_at = now() where member_id = ''00000000-0000-0000-0000-0000000000b1''') = 1,
  'Ruth peut cocher « J''ai prié » sur sa demande');
select t.ok(t.w('update public.assignments set prayed_at = now() where member_id = ''00000000-0000-0000-0000-0000000000b2''') <= 0,
  'Ruth ne peut pas cocher la demande de Paul');
select t.ok(t.fails('update public.assignments set request_id = ''22222222-2222-2222-2222-222222222222'' where member_id = ''00000000-0000-0000-0000-0000000000b1'''),
  'Ruth ne peut pas échanger sa demande contre une autre');
select t.ok(t.fails('update public.profiles set role = ''admin'' where id = ''00000000-0000-0000-0000-0000000000b1'''), 'Ruth ne peut pas se nommer admin');
select t.ok(t.w('update public.profiles set notify = false where id = ''00000000-0000-0000-0000-0000000000b1''') = 1, 'Ruth peut couper ses notifications');
select t.ok(t.fails('select public.distribute_new_requests()'), 'Ruth ne peut pas lancer la répartition');
select t.ok(t.fails('select public.delete_member(''00000000-0000-0000-0000-0000000000b2'')'), 'Ruth ne peut pas supprimer le compte de Paul');
select t.ok(t.w('update public.app_settings set per_request = 10') <= 0, 'Ruth ne peut pas changer les réglages');
select t.ok(t.w('update public.prayer_requests set status = ''fermee''') <= 0, 'Ruth ne peut pas fermer une demande');
select t.ok(t.w('delete from public.prayer_requests') <= 0, 'Ruth ne peut supprimer aucune demande');

-- ---------------------------------------------------------------------
\echo
\echo '== Intercesseur en pause =='
-- ---------------------------------------------------------------------
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b3');
select t.ok(t.n('select * from public.prayer_requests') = 0, 'Un intercesseur en pause ne voit plus ses demandes');
select t.ok(t.fails('insert into public.observations (request_id, member_id, body) values (''33333333-3333-3333-3333-333333333333'', ''00000000-0000-0000-0000-0000000000b3'', ''test'')'),
  'Un intercesseur en pause ne peut plus écrire d''observation');

-- ---------------------------------------------------------------------
\echo
\echo '== Administrateur =='
-- ---------------------------------------------------------------------
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok(t.n('select * from public.prayer_requests') = 4, 'L''admin voit toutes les demandes');
select t.ok(t.n('select * from public.request_private') = 1, 'L''admin voit les identités');
select t.ok(t.n('select * from public.observations') = 2, 'L''admin voit toutes les observations');
-- Suivi des observations (migration 006) : les dates sont posées par le serveur
select t.ok(t.w('update public.observations set status = ''lue'' where body = ''Observation de Paul''') = 1, 'L''admin prend en charge une observation');
select t.ok((select read_at is not null and transmitted_at is null from public.observations where body = 'Observation de Paul'),
  'Prise en charge : la date est posée par le serveur, pas encore de transmission');
select t.ok(t.w('update public.observations set status = ''transmise'', read_at = ''2000-01-01'' where body = ''Observation de Paul''') = 1, 'L''admin marque l''observation comme transmise');
select t.ok((select transmitted_at is not null and read_at > '2001-01-01' from public.observations where body = 'Observation de Paul'),
  'Transmission datée ; la date de prise en charge ne peut pas être falsifiée');
select t.ok(t.fails('update public.observations set status = ''lue'' where body = ''Observation de Paul'''),
  'Une observation transmise ne peut pas revenir en arrière');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b2');
select t.ok((select read_at is not null and transmitted_at is not null from public.observations where body = 'Observation de Paul'),
  'Paul voit quand son observation a été prise en charge et transmise');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.w('insert into public.observations (request_id, member_id, body, read_at, transmitted_at) values (''11111111-1111-1111-1111-111111111111'', ''00000000-0000-0000-0000-0000000000b1'', ''Dates inventées'', now(), now())') = 1,
  'Ruth écrit une observation en essayant d''y mettre des dates de suivi');
select t.ok((select read_at is null and transmitted_at is null from public.observations where body = 'Dates inventées'),
  'Un intercesseur ne peut pas inventer les dates de suivi');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok((select public.distribute_new_requests()) >= 1, 'L''admin peut répartir les demandes sans intercesseur');
select t.ok(t.fails('select public.delete_member(''00000000-0000-0000-0000-0000000000a1'')'), 'Le dernier admin ne peut pas supprimer son propre compte');
select t.ok(t.w('select public.delete_member(''00000000-0000-0000-0000-0000000000c2'')') >= 0, 'L''admin peut supprimer un candidat refusé');
select t.as('postgres');
select t.ok(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000c2')
        and not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c2'),
  'Le compte supprimé disparaît vraiment (compte + profil)');

-- ---------------------------------------------------------------------
\echo
\echo '== Droits Loi 25 : effacement =='
-- ---------------------------------------------------------------------
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b2');
select public.delete_my_account();
select t.as('postgres');
select t.ok(not exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000b2')
        and not exists (select 1 from public.observations where member_id = '00000000-0000-0000-0000-0000000000b2'),
  'Un intercesseur peut supprimer son compte, et ses observations partent avec');

select t.as('anon', '', '10.0.0.30');
select t.ok((select public.delete_my_request('mauvais-jeton-0123456789abcdef')) = false, 'Un mauvais lien ne supprime rien');
select t.ok((select public.delete_my_request('jeton-secret-de-test-0123456789abcdef')) = true, 'La personne peut supprimer sa demande avec son lien');
select t.as('postgres');
select t.ok(not exists (select 1 from public.prayer_requests where id = '11111111-1111-1111-1111-111111111111')
        and not exists (select 1 from public.request_private where request_id = '11111111-1111-1111-1111-111111111111')
        and not exists (select 1 from public.observations where request_id = '11111111-1111-1111-1111-111111111111'),
  'La suppression efface aussi l''identité, les coordonnées et les observations');

\echo
\echo '== Nettoyage automatique =='
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'vieux@test');
update public.profiles set role = 'refuse', created_at = now() - interval '40 days' where id = '00000000-0000-0000-0000-0000000000c3';
update public.prayer_requests set expires_at = now() - interval '1 day' where id = '33333333-3333-3333-3333-333333333333';
select private.purge_loi25();
select t.ok(not exists (select 1 from public.prayer_requests where id = '33333333-3333-3333-3333-333333333333'), 'Une demande de plus de 6 mois est supprimée');
select t.ok(not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000000c3'), 'Un candidat refusé depuis plus de 30 jours est supprimé');
select t.ok(exists (select 1 from public.prayer_requests where id = '44444444-4444-4444-4444-444444444444'), 'Une demande récente est conservée');

\echo
\echo '== Maintien en vie =='
select t.as('anon');
select t.ok((select public.keepalive()) = 'ok', 'La fonction keepalive répond au visiteur');
select t.as('postgres');

\echo
\echo '== Profil multilingue (migration 004) =='
select t.as('postgres');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'multi@test',
   '{"display_name":"Ana","languages":["ES","es","pt","<b>","x1"],"country":"ht","timezone":"Europe/Paris",
     "availability":[{"d":1,"s":360,"e":420},{"d":9,"s":0,"e":60},{"d":2,"s":500,"e":400},{"d":"3; drop table x","s":1,"e":2},"x",{"d":7,"s":1200,"e":1440}]}'),
  ('00000000-0000-0000-0000-0000000000d2', 'bad@test',
   '{"display_name":"Bad","languages":"es","country":"Canada","timezone":"Mars/Olympus"}');
select t.ok((select languages = array['es','pt'] and country = 'HT' and timezone = 'Europe/Paris'
             from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'),
  'Inscription : langues nettoyées (sans doublon ni code invalide), pays et fuseau enregistrés');
select t.ok((select count(*) from public.availability where member_id = '00000000-0000-0000-0000-0000000000d1') = 2,
  'Inscription : seules les disponibilités valides sont gardées (2 sur 6)');
select t.ok((select raw_user_meta_data = '{"display_name":"Ana"}'::jsonb from auth.users where id = '00000000-0000-0000-0000-0000000000d1'),
  'Inscription : les détails sont retirés des métadonnées du compte (pas de copie en double)');
select t.ok((select languages = array['fr'] and country = '' and timezone = 'America/Toronto'
             from public.profiles where id = '00000000-0000-0000-0000-0000000000d2'),
  'Inscription : des métadonnées mal formées ne bloquent pas, on prend des valeurs sûres');
update public.profiles set role = 'intercesseur', active = true where id = '00000000-0000-0000-0000-0000000000d1';

select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.w('update public.profiles set languages = ''{fr,ht,fr}'', country = ''HT'', timezone = ''America/Port-au-Prince'', display_name = ''Ruth M.'', church = ''Église test'' where id = ''00000000-0000-0000-0000-0000000000b1''') = 1,
  'L''intercesseur modifie son nom, son Église, ses langues, son pays et son fuseau');
select t.ok((select languages = array['fr','ht'] from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'),
  'Les langues en double sont retirées, l''ordre est gardé');
select t.ok(t.fails('update public.profiles set timezone = ''Mars/Olympus'' where id = ''00000000-0000-0000-0000-0000000000b1'''),
  'Un fuseau horaire inconnu est refusé');
select t.ok(t.fails('update public.profiles set languages = ''{}'' where id = ''00000000-0000-0000-0000-0000000000b1'''),
  'Il faut au moins une langue');
select t.ok(t.fails('update public.profiles set languages = ''{a,b,c,d,e,f,g,h,i}'' where id = ''00000000-0000-0000-0000-0000000000b1'''),
  'Pas plus de 8 langues, et seulement des codes valides');
select t.ok(t.fails('update public.profiles set country = ''<script>'' where id = ''00000000-0000-0000-0000-0000000000b1'''),
  'Un pays invalide est refusé');
select t.ok(t.w('update public.profiles set languages = ''{ko}'' where id = ''00000000-0000-0000-0000-0000000000d1''') <= 0,
  'L''intercesseur ne modifie pas le profil d''un autre');
select t.ok(t.fails('update public.profiles set role = ''admin'' where id = ''00000000-0000-0000-0000-0000000000b1'''),
  'L''intercesseur ne se donne toujours pas le rôle admin depuis Mon compte');

\echo
\echo '== Disponibilités =='
select t.ok(t.w('insert into public.availability (member_id, weekday, start_min, end_min) values (''00000000-0000-0000-0000-0000000000b1'', 1, 360, 420)') = 1,
  'L''intercesseur ajoute un créneau (lundi 6 h - 7 h)');
select t.ok(t.fails('insert into public.availability (member_id, weekday, start_min, end_min) values (''00000000-0000-0000-0000-0000000000d1'', 1, 360, 420)'),
  'Il ne peut pas ajouter un créneau au nom d''un autre');
select t.ok(t.fails('insert into public.availability (member_id, weekday, start_min, end_min) values (''00000000-0000-0000-0000-0000000000b1'', 2, 600, 540)'),
  'Un créneau qui finit avant de commencer est refusé');
select t.ok(t.fails('insert into public.availability (member_id, weekday, start_min, end_min) values (''00000000-0000-0000-0000-0000000000b1'', 8, 60, 120)'),
  'Un jour de semaine invalide est refusé');
select t.ok(t.w('update public.availability set member_id = ''00000000-0000-0000-0000-0000000000d1'' where member_id = ''00000000-0000-0000-0000-0000000000b1''') <= 0,
  'Il ne peut pas donner son créneau à quelqu''un d''autre');
select t.as('postgres');
insert into public.availability (member_id, weekday, start_min, end_min)
select '00000000-0000-0000-0000-0000000000b1', d, h * 60, h * 60 + 30 from generate_series(1, 7) d, generate_series(10, 13) h
limit 27;   -- avec le créneau du lundi : 28 au total
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.fails('insert into public.availability (member_id, weekday, start_min, end_min) values (''00000000-0000-0000-0000-0000000000b1'', 3, 1200, 1230)'),
  'Pas plus de 28 créneaux par personne');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000d1');
select t.ok(t.n('select * from public.availability where member_id <> ''00000000-0000-0000-0000-0000000000d1''') = 0, 'Un intercesseur ne voit pas les disponibilités des autres');
select t.ok(t.w('delete from public.availability where member_id = ''00000000-0000-0000-0000-0000000000b1''') <= 0, 'Ni ne les supprime');
select t.as('anon');
select t.ok(t.n('select * from public.availability') <= 0, 'Le visiteur ne voit aucune disponibilité');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok(t.n('select * from public.availability') >= 28, 'L''admin voit les disponibilités (tableau de couverture)');

select t.as('authenticated', '00000000-0000-0000-0000-0000000000d1');
select t.ok((select public.set_my_availability('[{"weekday":2,"start_min":300,"end_min":360},{"weekday":4,"start_min":1200,"end_min":1260}]')) = 2
            and (select count(*) from public.availability where member_id = '00000000-0000-0000-0000-0000000000d1') = 2,
  'Mon compte : je remplace mes créneaux en une seule opération');
select t.ok(t.fails('select public.set_my_availability(''[{"weekday":2,"start_min":300,"end_min":200}]'')')
            and (select count(*) from public.availability where member_id = '00000000-0000-0000-0000-0000000000d1') = 2,
  'Un créneau invalide annule tout : mes anciens créneaux restent intacts');
select t.as('postgres');
select t.ok((select count(*) from public.availability where member_id = '00000000-0000-0000-0000-0000000000b1') >= 28,
  'Remplacer mes créneaux ne touche pas ceux des autres');
select t.as('anon');
select t.ok(t.fails('select public.set_my_availability(''[]'')'), 'Le visiteur ne peut pas écrire de disponibilités');
select t.as('postgres');

\echo
\echo '== Répartition selon la langue =='
select t.as('postgres');
update public.profiles set languages = '{fr}' where id in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');
update public.profiles set languages = '{es,pt}' where id = '00000000-0000-0000-0000-0000000000d1';
-- Ana a plus de demandes en cours que les autres : la langue passe quand même avant
insert into public.prayer_requests (id, body, age_confirmed) values
  ('55555555-5555-5555-5555-555555555551', 'Charge 1', true),
  ('55555555-5555-5555-5555-555555555552', 'Charge 2', true);
insert into public.assignments (request_id, member_id) values
  ('55555555-5555-5555-5555-555555555551', '00000000-0000-0000-0000-0000000000d1'),
  ('55555555-5555-5555-5555-555555555552', '00000000-0000-0000-0000-0000000000d1');
insert into public.prayer_requests (id, body, age_confirmed, lang) values ('66666666-6666-6666-6666-666666666666', 'Oren por mi familia', true, 'es');
select private.assign_request('66666666-6666-6666-6666-666666666666', 1);
select t.ok((select member_id from public.assignments where request_id = '66666666-6666-6666-6666-666666666666') = '00000000-0000-0000-0000-0000000000d1',
  'Une demande en espagnol va d''abord à un intercesseur qui parle espagnol');
insert into public.prayer_requests (id, body, age_confirmed, lang) values ('77777777-7777-7777-7777-777777777777', '기도해 주세요', true, 'ko');
select private.assign_request('77777777-7777-7777-7777-777777777777', 1);
select t.ok((select count(*) from public.assignments where request_id = '77777777-7777-7777-7777-777777777777') = 1,
  'Si personne ne parle la langue, la demande est quand même confiée (bouton Traduire)');

\echo
\echo '== Télécharger mes données (RGPD art. 15 et 20) =='
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok((select public.export_my_data() #>> '{account,email}') = 'int1@test', 'L''intercesseur télécharge ses propres données');
select t.ok((select public.export_my_data()::text not like '%int2@test%' and public.export_my_data()::text not like '%Jean%'),
  'L''export ne contient ni les données d''un autre, ni l''identité des personnes');
select t.as('anon');
select t.ok(t.fails('select public.export_my_data()'), 'Le visiteur ne peut rien exporter sans être connecté');
select t.as('anon', '', '10.0.0.77');
insert into public.prayer_requests (body, age_confirmed, lang, follow_hash)
values ('Merci de prier pour mon examen', true, 'pt', encode(sha256(convert_to('jeton-export-0123456789abcdefghij', 'UTF8')), 'hex'));
select t.ok((select public.request_export('jeton-export-0123456789abcdefghij') #>> '{request,body}') = 'Merci de prier pour mon examen',
  'La personne retrouve sa demande avec son lien privé');
select t.ok(t.fails('select public.request_export(''mauvais-jeton-0123456789abcdefghij'')'), 'Un mauvais lien ne donne rien');
select t.ok((select public.request_export('jeton-export-0123456789abcdefghij')::text not like '%Ruth%'
             and public.request_export('jeton-export-0123456789abcdefghij')::text not like '%Paul%'),
  'L''export de la personne ne révèle aucun intercesseur');
select public.add_testimony('jeton-export-0123456789abcdefghij', 'Deus respondeu a minha oração!', 'Ana', 'pt');
select t.as('postgres');
select t.ok((select lang from public.testimonies where body like 'Deus respondeu%') = 'pt', 'Le témoignage garde sa langue (portugais)');
select t.as('anon', '', '10.0.0.78');
select t.ok(t.w('insert into public.prayer_requests (body, age_confirmed, lang) values (''기도 부탁드립니다'', true, ''ko'')') = 1,
  'Une demande en coréen est acceptée');
select t.as('postgres');

\echo
\echo '== Nous contacter (migration 005) =='
select t.as('anon', '', '10.0.0.90');
select t.ok((select public.send_contact('bug', 'Le bouton Envoyer ne marche pas sur mon iPhone.', 'Visiteur@Exemple.com', 'index.html', 'Safari 18, iOS', 'fr')),
  'Un visiteur envoie un message (problème)');
select t.ok(t.n('select * from public.contact_messages') <= 0, 'Le visiteur ne peut relire aucun message');
select t.ok(t.fails('insert into public.contact_messages (kind, body) values (''idee'', ''Message direct sans contrôle'')'),
  'Le visiteur ne peut pas écrire directement dans la table');
select t.ok(t.fails('select public.send_contact(''bug'', ''court'')'), 'Un message trop court est refusé');
select t.ok(t.fails('select public.send_contact(''pub'', ''Achetez mes produits miracles maintenant'')'), 'Un type inconnu est refusé');
select t.ok(t.fails('select public.send_contact(''question'', ''Bonjour, une question sur le site'', ''pas-un-courriel'')'), 'Un courriel invalide est refusé');
select public.send_contact('idee', 'Ajouter le lingala aux langues du site', null, null, null, 'en');
select public.send_contact('question', 'Comment devenir intercesseur ?');
select t.ok(t.fails('select public.send_contact(''autre'', ''Quatrième message de la même personne'')'),
  'Anti-spam : pas plus de 3 messages par heure par personne');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1', '10.0.0.91');
select t.ok((select public.send_contact('bug', 'Le compteur de prières ne bouge pas dans mon portail.')), 'Un intercesseur connecté envoie un message');
select t.ok(t.n('select * from public.contact_messages') <= 0, 'Un intercesseur ne lit pas les messages (même le sien)');
select t.ok(t.w('delete from public.contact_messages') <= 0, 'Un intercesseur ne supprime aucun message');
select t.ok((select jsonb_array_length(public.export_my_data() -> 'contact_messages')) = 1
            and (select public.export_my_data()::text like '%Le compteur de prières%'),
  'Télécharger mes données inclut les messages « Nous contacter » de l''intercesseur');
select t.ok((select public.export_my_data()::text not like '%visiteur@exemple.com%'),
  'L''export ne contient pas les messages des autres');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok(t.n('select * from public.contact_messages') = 4, 'L''admin lit tous les messages');
select t.ok((select email = 'visiteur@exemple.com' from public.contact_messages where kind = 'bug' and member_id is null),
  'Le courriel est enregistré en minuscules');
select t.ok((select member_id = '00000000-0000-0000-0000-0000000000b1' from public.contact_messages where body like 'Le compteur%'),
  'Le message d''un intercesseur connecté indique qui l''a écrit');
select t.ok((select lang from public.contact_messages where kind = 'idee') = 'en', 'La langue du message est gardée');
select t.ok(t.w('update public.contact_messages set status = ''traite'' where kind = ''question''') = 1, 'L''admin marque un message comme traité');
select t.ok(t.fails('update public.contact_messages set body = ''texte modifié par l admin'' where kind = ''question'''),
  'L''admin ne peut pas réécrire le message d''une personne');
select t.ok(t.w('delete from public.contact_messages where kind = ''question''') = 1, 'L''admin supprime un message');
select t.as('postgres');
update public.contact_messages set expires_at = now() - interval '1 day' where kind = 'idee';
select private.purge_loi25();
select t.ok((select count(*) from public.contact_messages where kind = 'idee') = 0, 'Purge : un message de plus de 6 mois est effacé');
select t.ok((select count(*) from public.contact_messages) = 2, 'Purge : les messages récents restent');

\echo
\echo '== Fonctions serveur (rôle de service) =='
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;
select t.as('service_role');
select t.ok(t.n('select role from public.profiles') > 0, 'Les fonctions de courriel peuvent lire les profils (vérifier l''admin)');
select t.ok(t.n('select contact_value from public.request_private') >= 0, 'Les fonctions de courriel peuvent lire l''adresse de réponse');
select t.ok(t.w('update public.observations set status = status') >= 0, 'Les fonctions de courriel peuvent marquer une observation comme transmise');
select t.as('postgres');

\echo '== Journal des annonces (migration 007) =='
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok(t.n('select * from public.announcement_sends') = -1, 'Même l''admin ne peut pas lire le journal des annonces (seule la fonction le peut)');
select t.ok(t.w('insert into public.announcement_sends (announcement, email_hash, audience) values (''test'', repeat(''a'', 64), ''equipe'')') = -1, 'Personne ne peut écrire dans le journal depuis le navigateur');
select t.as('anon', '', '10.0.0.9');
select t.ok(t.n('select * from public.announcement_sends') = -1, 'Un visiteur ne peut pas lire le journal des annonces');
select t.as('service_role');
select t.ok(t.w('insert into public.announcement_sends (announcement, email_hash, audience) values (''test-annonce'', repeat(''b'', 64), ''demandeur'')') = 1, 'La fonction (rôle de service) note un envoi');
select t.ok(t.fails('insert into public.announcement_sends (announcement, email_hash, audience) values (''test-annonce'', repeat(''b'', 64), ''demandeur'')'), 'Une même personne ne peut pas être notée deux fois pour la même annonce');
select t.ok(t.fails('insert into public.announcement_sends (announcement, email_hash, audience) values (''test-annonce'', ''pas-une-empreinte'', ''equipe'')'), 'Le journal refuse tout ce qui n''est pas une empreinte (jamais une adresse en clair)');
select t.as('postgres');
-- =====================================================================
-- FILET DE SÉCURITÉ : vérifie la base ENTIÈRE, pas seulement ce qu'on a
-- pensé à tester. Si quelqu'un ajoute une table sans RLS, ouvre un accès
-- au visiteur anonyme ou écrit une règle « ouverte à tous », ces tests
-- échouent et la fusion est bloquée. Pour ouvrir un accès volontairement,
-- il faut modifier la liste ci-dessous : c'est un choix visible et relu.
-- =====================================================================
\echo '== Filet de sécurité : toute la base =='
reset role;

select t.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  'Filet : TOUTES les tables publiques ont la sécurité par ligne (RLS) activée');

select t.ok(
  not exists (select 1 from information_schema.views where table_schema = 'public')
  and not exists (select 1 from pg_matviews where schemaname = 'public'),
  'Filet : aucune vue publique (une vue peut contourner les règles RLS)');

-- Ce que le visiteur anonyme peut faire sur des tables entières : seulement déposer une demande.
select t.ok(
  (select coalesce(string_agg(table_name || ':' || privilege_type, ' ' order by table_name, privilege_type), '')
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC'))
  = 'prayer_requests:INSERT request_private:INSERT',
  'Filet : le visiteur anonyme peut seulement AJOUTER une demande (aucune lecture de table)');

-- Les seules lectures permises à l'anonyme : 5 colonnes des témoignages (la règle RLS ne montre que les publiés)
-- et 4 colonnes du verset du jour (la règle RLS ne montre que les versets dont la date est arrivée).
select t.ok(
  (select coalesce(string_agg(table_name || '.' || column_name, ' ' order by table_name, column_name), '')
     from information_schema.column_privileges
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC') and privilege_type in ('SELECT', 'UPDATE', 'DELETE'))
  = 'daily_verses.body daily_verses.lang daily_verses.reference daily_verses.verse_date testimonies.body testimonies.display_name testimonies.id testimonies.lang testimonies.published_at',
  'Filet : l''anonyme lit seulement le texte, le prénom, la langue et la date des témoignages, et le verset du jour');

-- Les seules fonctions qu'un visiteur anonyme peut appeler.
select t.ok(
  (select coalesce(string_agg(p.proname, ' ' order by p.proname), '')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute'))
  = 'add_testimony delete_my_request keepalive prayers_this_week request_export request_status send_contact',
  'Filet : l''anonyme appelle seulement les 7 fonctions prévues');

-- Le schéma « private » doit rester ouvert en « usage » : les fonctions publiques et les règles RLS
-- y appellent des fonctions de contrôle (is_admin…). Mais aucune de ses TABLES (secrets, compteurs
-- anti-abus) n'est accessible, et il n'est pas exposé par l'API de Supabase (seul « public » l'est).
select t.ok(
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'private' and c.relkind in ('r', 'p', 'v', 'm')
                and has_table_privilege('anon', c.oid, 'select,insert,update,delete')),
  'Filet : aucune table du schéma « private » (secrets, compteurs) n''est accessible aux visiteurs');
select t.ok(
  (select coalesce(string_agg(p.proname, ' ' order by p.proname), '')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and has_function_privilege('anon', p.oid, 'execute'))
  = 'add_testimony can_attach_private delete_request_by_token is_admin is_assigned is_intercessor observation_dates prayers_this_week request_export request_status send_contact site_langs',
  'Filet : les fonctions internes appelables par un visiteur sont exactement celles prévues');

select t.ok(
  not exists (select 1 from pg_policies where schemaname = 'public'
              and (coalesce(qual, '') ~* '^\(*true\)*$' or coalesce(with_check, '') ~* '^\(*true\)*$')),
  'Filet : aucune règle RLS « ouverte à tous » (using true)');

select t.ok(
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname in ('public', 'private') and p.prosecdef
                and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  'Filet : chaque fonction à privilèges fixe son search_path (pas de détournement possible)');

\echo '== Double authentification de l''admin (migration 008) =='
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1', '10.0.0.1', 'aal1');
select t.ok(not private.is_admin(), 'Admin connecté avec le mot de passe seul (aal1) : PAS admin pour la base');
select t.ok(t.n('select * from public.contact_messages') = 0 and t.n('select * from public.observations') = 0,
  'Admin en aal1 : ne voit ni les messages ni les observations de tout le monde');
select t.ok(t.w('update public.app_settings set per_request = 9') <= 0, 'Admin en aal1 : ne peut pas changer les réglages');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1', '10.0.0.1', 'aal2');
select t.ok(private.is_admin(), 'Admin qui a saisi son code (aal2) : reconnu comme admin');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1', '10.0.0.1', '');
select t.ok(not private.is_admin(), 'Jeton sans niveau d''assurance : refusé (refus par défaut)');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1', '10.0.0.1', 'aal1');
select t.ok(not private.is_admin() and private.is_intercessor(), 'Intercesseur en aal1 : toujours intercesseur, jamais admin (rien ne change pour lui)');
select t.as('postgres');

\echo '== WhatsApp comme moyen de contact (migration 009) =='
select t.as('anon', '', '10.0.0.77');
insert into public.prayer_requests (id, body, wants_contact, age_confirmed) values ('77777777-7777-7777-7777-777777777771', 'Priez pour ma sœur', true, true);
insert into public.prayer_requests (id, body, wants_contact, age_confirmed) values ('77777777-7777-7777-7777-777777777772', 'Priez pour mon fils', true, true);
select t.ok(t.w('insert into public.request_private (request_id, first_name, contact_method, contact_value, contact_consent_at) values (''77777777-7777-7777-7777-777777777771'', ''Ana'', ''whatsapp'', ''+1 450 555 0123'', now())') = 1,
  'Un visiteur peut choisir WhatsApp avec un numéro international');
select t.ok(t.fails('insert into public.request_private (request_id, first_name, contact_method, contact_value, contact_consent_at) values (''77777777-7777-7777-7777-777777777772'', ''Bo'', ''whatsapp'', ''450 555 0123'', now())'),
  'WhatsApp sans le + et l''indicatif du pays : refusé par la base');
select t.ok(t.fails('insert into public.request_private (request_id, first_name, contact_method, contact_value, contact_consent_at) values (''77777777-7777-7777-7777-777777777772'', ''Bo'', ''whatsapp'', ''+1 450 555 0123'', null)'),
  'WhatsApp sans consentement : refusé par la base');
select t.ok(t.fails('insert into public.request_private (request_id, first_name, contact_method, contact_value, contact_consent_at) values (''77777777-7777-7777-7777-777777777772'', ''Bo'', ''pigeon'', ''x'', now())'),
  'Un moyen de contact inconnu : refusé par la base');
select t.as('postgres');
delete from public.prayer_requests where id::text like '77777777-%';

\echo '== Catégories des demandes (migration 010) =='
select t.as('anon', '', '10.0.0.78');
select t.ok(t.w('insert into public.prayer_requests (id, body, age_confirmed, category) values (''78787878-7878-7878-7878-787878787871'', ''Priez pour ma famille'', true, ''famille'')') = 1,
  'Un visiteur choisit la catégorie de sa demande');
select t.ok(t.fails('insert into public.prayer_requests (id, body, age_confirmed, category) values (''78787878-7878-7878-7878-787878787872'', ''Priez pour moi svp'', true, ''loterie'')'),
  'Une catégorie inconnue : refusée par la base');
select t.ok(t.w('insert into public.prayer_requests (id, body, age_confirmed) values (''78787878-7878-7878-7878-787878787873'', ''Priez pour moi svp'', true)') = 1,
  'Sans catégorie choisie : la demande est acceptée');
select t.ok(t.fails('select public.set_request_category(''78787878-7878-7878-7878-787878787871'', ''sante'')'),
  'Un visiteur ne peut pas changer la catégorie d''une demande');
select t.as('postgres');
select t.ok((select category from public.prayer_requests where id = '78787878-7878-7878-7878-787878787873') = 'autre',
  'Sans catégorie choisie : rangée dans « autre »');
insert into public.assignments (request_id, member_id) values ('78787878-7878-7878-7878-787878787871', '00000000-0000-0000-0000-0000000000b1');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(public.set_request_category('78787878-7878-7878-7878-787878787871', 'sante') = 'sante',
  'L''intercesseur corrige la catégorie d''une demande qui lui est confiée');
select t.ok(t.fails('select public.set_request_category(''78787878-7878-7878-7878-787878787871'', ''loterie'')'),
  'L''intercesseur ne peut pas inventer une catégorie');
select t.ok(t.w('update public.prayer_requests set category = ''travail'' where id = ''78787878-7878-7878-7878-787878787871''') <= 0,
  'L''intercesseur ne peut pas modifier la demande directement (seulement par la fonction)');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b2');
select t.ok(t.fails('select public.set_request_category(''78787878-7878-7878-7878-787878787871'', ''travail'')'),
  'Un autre intercesseur ne peut pas changer la catégorie d''une demande qui ne lui est pas confiée');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok(public.set_request_category('78787878-7878-7878-7878-787878787873', 'travail') = 'travail',
  'L''admin change la catégorie de n''importe quelle demande');
select t.ok(t.n('select * from private.category_changes') < 0,
  'Le journal des changements n''est pas lisible par l''API, même pour l''admin');
select t.as('postgres');
select t.ok((select count(*) from private.category_changes where request_id::text like '78787878-%') = 2
  and exists (select 1 from private.category_changes where member_id = '00000000-0000-0000-0000-0000000000b1' and old_value = 'famille' and new_value = 'sante'),
  'Chaque changement est noté : qui, avant, après');
delete from public.prayer_requests where id::text like '78787878-%';

\echo '== Catégories personnelles et rappel du jour (migration 011) =='
select t.as('postgres', '', '10.0.0.80');
-- Paul a supprimé son compte plus haut : un second intercesseur, Tite, pour ces tests.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b4', 'int4@test', '{"display_name":"Tite","engagement":"true"}');
update public.profiles set role = 'intercesseur', active = true where id = '00000000-0000-0000-0000-0000000000b4';
insert into public.prayer_requests (id, body, age_confirmed, status) values
  ('79797979-7979-7979-7979-797979797971', 'Priez pour ma famille', true, 'assignee'),
  ('79797979-7979-7979-7979-797979797972', 'Priez pour mon travail', true, 'assignee');
insert into public.assignments (id, request_id, member_id) values
  ('7a7a7a7a-7a7a-7a7a-7a7a-7a7a7a7a7a71', '79797979-7979-7979-7979-797979797971', '00000000-0000-0000-0000-0000000000b1'),
  ('7a7a7a7a-7a7a-7a7a-7a7a-7a7a7a7a7a72', '79797979-7979-7979-7979-797979797972', '00000000-0000-0000-0000-0000000000b4');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.w('insert into public.member_categories (id, name, weekdays) values (''7b7b7b7b-7b7b-7b7b-7b7b-7b7b7b7b7b71'', ''Famille'', ''{1,2}'')') = 1,
  'L''intercesseur crée sa catégorie « Famille » priée le lundi et le mardi');
select t.ok((select member_id from public.member_categories where id = '7b7b7b7b-7b7b-7b7b-7b7b-7b7b7b7b7b71') = '00000000-0000-0000-0000-0000000000b1',
  'La catégorie lui appartient automatiquement');
select t.ok(t.fails('insert into public.member_categories (name, weekdays) values (''Dimanche +1'', ''{8}'')'), 'Un jour qui n''existe pas (8) : refusé');
select t.ok(t.fails('insert into public.member_categories (name) values (''   '')'), 'Une catégorie sans nom : refusée');
select t.ok(t.w('insert into public.member_category_items (category_id, assignment_id) values (''7b7b7b7b-7b7b-7b7b-7b7b-7b7b7b7b7b71'', ''7a7a7a7a-7a7a-7a7a-7a7a-7a7a7a7a7a71'')') = 1,
  'Il range dans sa catégorie une demande qui lui est confiée');
select t.ok(t.fails('insert into public.member_category_items (category_id, assignment_id) values (''7b7b7b7b-7b7b-7b7b-7b7b-7b7b7b7b7b71'', ''7a7a7a7a-7a7a-7a7a-7a7a-7a7a7a7a7a72'')'),
  'Il ne peut pas ranger une demande confiée à quelqu''un d''autre');
select t.ok(t.w('insert into public.member_categories (name) select ''c'' || g from generate_series(1, 29) g') = 29
  and t.fails('insert into public.member_categories (name) values (''trente-et-une'')'),
  'Pas plus de 30 catégories par personne');
delete from public.member_categories where name like 'c%';
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b4');
select t.ok(t.n('select * from public.member_categories') = 0 and t.n('select * from public.member_category_items') = 0,
  'Un autre intercesseur (Tite) ne voit pas les catégories de Ruth');
select t.ok(t.fails('insert into public.member_categories (member_id, name) values (''00000000-0000-0000-0000-0000000000b1'', ''Piège'')'),
  'Un autre intercesseur ne peut pas créer une catégorie au nom de Ruth');
select t.ok(t.w('update public.member_categories set name = ''Piratée''') <= 0 and t.w('delete from public.member_categories') <= 0,
  'Un autre intercesseur ne peut ni renommer ni supprimer les catégories de Ruth');
select t.ok(t.fails('insert into public.member_category_items (category_id, assignment_id) values (''7b7b7b7b-7b7b-7b7b-7b7b-7b7b7b7b7b71'', ''7a7a7a7a-7a7a-7a7a-7a7a-7a7a7a7a7a72'')'),
  'Un autre intercesseur ne peut pas glisser sa demande dans la catégorie de Ruth');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok(t.n('select * from public.member_categories') = 0, 'Même l''admin ne voit pas les catégories personnelles');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b3');
select t.ok(t.fails('insert into public.member_categories (name) values (''En pause'')'), 'Un intercesseur en pause ne peut pas créer de catégorie');
select t.as('anon', '', '10.0.0.79');
select t.ok(t.n('select * from public.member_categories') = -1 and t.n('select * from public.member_category_items') = -1,
  'Un visiteur n''a aucun accès aux catégories personnelles');
select t.ok(t.fails('select * from public.claim_due_reminders()'), 'Un visiteur ne peut pas déclencher les rappels');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.fails('select * from public.claim_due_reminders()'), 'Un intercesseur ne peut pas déclencher les rappels');
select t.as('service_role');
-- 4 janvier 2027 = un lundi. 11 h UTC = 6 h à Toronto (trop tôt) ; 13 h UTC = 8 h.
select t.ok(t.n('select * from public.claim_due_reminders(''2027-01-04 11:00+00'')') = 0, 'Rappel : rien avant 7 h, heure de l''intercesseur');
select t.ok((select cats from public.claim_due_reminders('2027-01-04 13:00+00') where member = '00000000-0000-0000-0000-0000000000b1')
  = '[{"name": "Famille", "count": 1}]'::jsonb,
  'Rappel du lundi matin : « Famille, 1 demande » (le nom et le nombre, jamais le texte)');
select t.ok(t.n('select * from public.claim_due_reminders(''2027-01-04 20:00+00'')') = 0, 'Le rappel ne part qu''une fois par jour');
select t.ok(t.n('select * from public.claim_due_reminders(''2027-01-06 13:00+00'')') = 0, 'Pas de rappel le mercredi (jour non choisi)');
select t.as('postgres');
update public.prayer_requests set status = 'fermee' where id = '79797979-7979-7979-7979-797979797971';
select t.as('service_role');
select t.ok(t.n('select * from public.claim_due_reminders(''2027-01-05 13:00+00'')') = 0, 'Une demande fermée ne compte plus : pas de rappel vide');
select t.as('postgres');
delete from public.prayer_requests where id::text like '79797979-%';
select t.ok(not exists (select 1 from public.member_category_items where assignment_id::text like '7a7a7a7a-%'),
  'Quand la demande disparaît, elle sort des catégories personnelles');
delete from public.member_categories where id = '7b7b7b7b-7b7b-7b7b-7b7b-7b7b7b7b7b71';
delete from private.reminder_sends;
\echo '== Compteur de prières de la semaine (migration 012) =='
select t.as('anon', '', '10.0.0.121');
insert into public.prayer_requests (id, body, age_confirmed) values ('12121212-1212-1212-1212-121212121211', 'Priez pour mon travail', true);
insert into public.prayer_requests (id, body, age_confirmed) values ('12121212-1212-1212-1212-121212121212', 'Priez pour ma santé', true);
select t.as('postgres');
insert into public.assignments (request_id, member_id, prayed_at) values ('12121212-1212-1212-1212-121212121211', '00000000-0000-0000-0000-0000000000b1', now() - interval '1 day');
insert into public.assignments (request_id, member_id, prayed_at) values ('12121212-1212-1212-1212-121212121212', '00000000-0000-0000-0000-0000000000b1', now() - interval '10 days');
select set_config('t.expected', (select count(*) from public.assignments where prayed_at >= now() - interval '7 days')::text, false);
select t.as('anon', '', '10.0.0.12');
select t.ok(public.prayers_this_week() = current_setting('t.expected')::int and public.prayers_this_week() >= 1,
  'Un visiteur lit le nombre de prières des 7 derniers jours (celles d''il y a 10 jours ne comptent pas)');
select t.ok((select pg_typeof(public.prayers_this_week()))::text = 'integer',
  'Le compteur ne renvoie qu''un nombre : aucune demande, aucun nom');
select t.ok(t.n('select * from public.assignments') <= 0,
  'Le visiteur ne peut toujours pas lire les attributions elles-mêmes');
select t.as('postgres');
delete from public.prayer_requests where id::text like '12121212-%';
\echo '== Verset du jour (migration 013) =='
select t.as('postgres');
insert into public.daily_verses (verse_date, lang, body, reference) values
  (current_date, 'fr', 'L''Éternel est mon berger : je ne manquerai de rien.', 'Psaume 23.1'),
  (current_date + 3, 'fr', 'Verset programmé pour plus tard', 'Jean 3.16');
select t.as('anon', '', '10.0.0.13');
select t.ok(t.n('select verse_date, lang, body, reference from public.daily_verses') = 1,
  'Un visiteur voit le verset du jour, mais pas les versets programmés pour plus tard');
select t.ok(t.n('select id from public.daily_verses') < 0, 'Le visiteur ne lit que les 4 colonnes utiles');
select t.ok(t.w('insert into public.daily_verses (lang, body, reference) values (''fr'', ''Faux verset'', ''Rien 1.1'')') <= 0,
  'Un visiteur ne peut pas publier de verset');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.w('insert into public.daily_verses (verse_date, lang, body, reference) values (current_date + 1, ''fr'', ''Faux verset'', ''Rien 1.1'')') <= 0,
  'Un intercesseur ne peut pas publier de verset');
select t.ok(t.w('delete from public.daily_verses') <= 0, 'Un intercesseur ne peut pas supprimer de verset');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1', '10.0.0.1', 'aal1');
select t.ok(t.w('insert into public.daily_verses (verse_date, lang, body, reference) values (current_date + 1, ''fr'', ''Verset'', ''Rien 1.1'')') <= 0,
  'L''admin sans son code (aal1) ne peut pas publier de verset');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1', '10.0.0.1', 'aal2');
select t.ok(t.w('insert into public.daily_verses (verse_date, lang, body, reference) values (current_date + 1, ''en'', ''The Lord is my shepherd'', ''Psalm 23:1'')') = 1,
  'L''admin avec son code publie un verset');
select t.ok(t.n('select * from public.daily_verses') = 3, 'L''admin voit aussi les versets programmés');
select t.ok(t.fails('insert into public.daily_verses (verse_date, lang, body, reference) values (current_date + 1, ''xx'', ''Verset'', ''Rien 1.1'')'),
  'Une langue inconnue : refusée par la base');
select t.as('postgres');
delete from public.daily_verses;

\echo '== Courriels reçus sur contact@ et equipe@ (migration 014) =='
select t.as('service_role');
select t.ok(t.w('insert into public.inbound_emails (id, mailbox, from_email, from_name, subject, body, message_id) values (''7c7c7c7c-7c7c-7c7c-7c7c-7c7c7c7c7c71'', ''contact'', ''marie@example.com'', ''Marie'', ''Question'', ''Bonjour, comment devenir intercesseur ?'', ''<abc@example.com>'')') = 1,
  'La fonction serveur dépose un courriel reçu');
select t.ok(t.fails('insert into public.inbound_emails (mailbox, from_email, message_id) values (''contact'', ''marie@example.com'', ''<abc@example.com>'')'),
  'Le même courriel livré deux fois n''est gardé qu''une fois');
select t.ok(t.fails('insert into public.inbound_emails (mailbox, from_email) values (''admin'', ''x@example.com'')'),
  'Seules les boîtes contact et equipe existent');
select t.ok(t.w('insert into public.inbound_replies (email_id, body) values (''7c7c7c7c-7c7c-7c7c-7c7c-7c7c7c7c7c71'', ''Merci Marie, voici comment faire.'')') = 1,
  'La fonction serveur enregistre la réponse envoyée');
select t.as('anon', '', '10.0.0.81');
select t.ok(t.n('select * from public.inbound_emails') = -1 and t.n('select * from public.inbound_replies') = -1,
  'Un visiteur n''a aucun accès aux courriels reçus');
select t.ok(t.fails('insert into public.inbound_emails (mailbox, from_email) values (''contact'', ''pirate@example.com'')'),
  'Un visiteur ne peut pas déposer de faux courriel');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000b1');
select t.ok(t.n('select * from public.inbound_emails') = 0 and t.n('select * from public.inbound_replies') = 0,
  'Un intercesseur ne voit pas les courriels reçus');
select t.ok(t.w('update public.inbound_emails set status = ''archive''') <= 0, 'Un intercesseur ne peut pas les classer');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1', '10.0.0.1', 'aal1');
select t.ok(t.n('select * from public.inbound_emails') = 0, 'L''admin sans son code à 6 chiffres ne voit rien');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok(t.n('select * from public.inbound_emails') = 1 and t.n('select * from public.inbound_replies') = 1,
  'L''admin avec son code voit le courriel et la réponse');
select t.ok(t.w('update public.inbound_emails set status = ''lu'' where id = ''7c7c7c7c-7c7c-7c7c-7c7c-7c7c7c7c7c71''') = 1,
  'L''admin marque le courriel comme lu');
select t.ok(t.fails('update public.inbound_emails set body = ''modifié'' where id = ''7c7c7c7c-7c7c-7c7c-7c7c-7c7c7c7c7c71'''),
  'L''admin ne peut pas réécrire un courriel reçu (seulement son statut)');
select t.ok(t.fails('insert into public.inbound_emails (mailbox, from_email) values (''contact'', ''faux@example.com'')')
  and t.fails('insert into public.inbound_replies (email_id, body) values (''7c7c7c7c-7c7c-7c7c-7c7c-7c7c7c7c7c71'', ''faux'')'),
  'L''admin ne crée ni courriel ni réponse à la main (seulement par les fonctions)');
select t.as('postgres');
insert into public.inbound_emails (id, mailbox, from_email, received_at)
  values ('7c7c7c7c-7c7c-7c7c-7c7c-7c7c7c7c7c72', 'equipe', 'ancien@example.com', now() - interval '13 months');
insert into public.inbound_emails (mailbox, from_email, body) values ('equipe', 'nouveau@example.com', 'Bonjour');
select t.ok(not exists (select 1 from public.inbound_emails where id = '7c7c7c7c-7c7c-7c7c-7c7c-7c7c7c7c7c72')
  and exists (select 1 from public.inbound_emails where id = '7c7c7c7c-7c7c-7c7c-7c7c-7c7c7c7c7c71'),
  'Loi 25 : un courriel de plus de 12 mois est effacé, les récents restent');
delete from public.inbound_emails;

\echo
\echo '== Consentement réseaux sociaux (migration 015) =='
select t.as('postgres');
delete from private.rate_events;
select t.as('anon', '', '10.0.0.88');
insert into public.prayer_requests (body, age_confirmed, lang, follow_hash)
values ('Merci de prier pour ma famille', true, 'fr', encode(sha256(convert_to('jeton-reseaux-0123456789abcdefghij', 'UTF8')), 'hex'));
select public.add_testimony('jeton-reseaux-0123456789abcdefghij', 'Témoignage sans la case cochée', 'Marc', 'fr');
select public.add_testimony('jeton-reseaux-0123456789abcdefghij', 'Témoignage avec la case cochée', 'Marc', 'fr', true);
select public.add_testimony('jeton-reseaux-0123456789abcdefghij', 'Témoignage ancien appel', 'Marc');
select t.ok(t.fails('select social_consent_at from public.testimonies'),
  'Le public ne voit pas la colonne de consentement réseaux');
select t.as('postgres');
select t.ok((select social_consent_at is null from public.testimonies where body = 'Témoignage sans la case cochée'),
  'Case non cochée : aucun consentement réseaux');
select t.ok((select social_consent_at is null from public.testimonies where body = 'Témoignage ancien appel'),
  'Appel sans le 5e paramètre (ancien site) : aucun consentement réseaux');
select t.ok((select social_consent_at is not null from public.testimonies where body = 'Témoignage avec la case cochée'),
  'Case cochée : la date du consentement est gardée');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
update public.testimonies set social_consent_at = now() where body = 'Témoignage sans la case cochée';
update public.testimonies set social_consent_at = null where body = 'Témoignage avec la case cochée';
select t.as('postgres');
select t.ok((select social_consent_at is null from public.testimonies where body = 'Témoignage sans la case cochée')
  and (select social_consent_at is not null from public.testimonies where body = 'Témoignage avec la case cochée'),
  'Même l''admin ne peut ni inventer ni effacer un consentement réseaux');
select t.ok((select public.request_export('jeton-reseaux-0123456789abcdefghij')::text like '%social_consent_at%'),
  'Le fichier « mes données » montre le consentement réseaux');
select t.ok((select count(*) = 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'add_testimony'),
  'Une seule version de add_testimony reste (l''ancienne est supprimée)');

\echo
\echo '== Anti-robots Turnstile (migration 016) =='
select t.as('postgres');
delete from private.rate_events;
-- Interrupteur éteint (par défaut) : une demande sans laissez-passer passe encore
select t.as('anon', '', '10.0.0.91');
select t.ok(t.w('insert into public.prayer_requests (body, age_confirmed) values (''Demande sans laissez-passer'', true)') = 1,
  'Interrupteur éteint : une demande sans laissez-passer passe (rien ne casse pendant l''installation)');
select t.ok(t.fails('select public.issue_human_pass(''' || repeat('a', 64) || ''')'),
  'Un visiteur ne peut pas fabriquer un laissez-passer');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok(t.fails('select public.issue_human_pass(''' || repeat('a', 64) || ''')'),
  'Même l''admin ne peut pas fabriquer un laissez-passer');
select t.as('service_role');
select public.issue_human_pass(encode(sha256(convert_to('laissez-passer-valide-0123456789', 'UTF8')), 'hex'));
select public.issue_human_pass(encode(sha256(convert_to('laissez-passer-perime-0123456789', 'UTF8')), 'hex'));
select t.as('postgres');
update private.human_passes set created_at = now() - interval '11 minutes'
 where hash = encode(sha256(convert_to('laissez-passer-perime-0123456789', 'UTF8')), 'hex');
update public.app_settings set require_human = true where id = 1;
select t.as('anon', '', '10.0.0.92');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed) values (''Robot sans laissez-passer'', true)'),
  'Interrupteur allumé : sans laissez-passer, la demande est refusée');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed, human_pass) values (''Robot inventé'', true, ''faux-laissez-passer-0123456789'')'),
  'Un laissez-passer inventé est refusé');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed, human_pass) values (''Trop tard'', true, ''laissez-passer-perime-0123456789'')'),
  'Un laissez-passer de plus de 10 minutes est refusé');
select t.ok(t.w('insert into public.prayer_requests (body, age_confirmed, human_pass) values (''Vraie personne'', true, ''laissez-passer-valide-0123456789'')') = 1,
  'Avec un laissez-passer valide, la demande passe');
select t.ok(t.fails('insert into public.prayer_requests (body, age_confirmed, human_pass) values (''Deuxième fois'', true, ''laissez-passer-valide-0123456789'')'),
  'Un laissez-passer ne sert qu''une seule fois');
select t.as('postgres');
select t.ok(not exists (select 1 from public.prayer_requests where human_pass is not null),
  'Le laissez-passer n''est jamais enregistré avec la demande');
update public.app_settings set require_human = false where id = 1;

\echo
\echo '== Anti-robots sur « Nous contacter » et l''inscription (migration 017) =='
select t.as('postgres');
delete from private.rate_events;
select t.as('anon', '', '10.0.0.93');
select t.ok((select public.send_contact('question', 'Interrupteur éteint : message sans laissez-passer', null, null, null, 'fr')),
  'Contact, interrupteur éteint : un message sans laissez-passer passe');
select t.as('service_role');
select public.issue_human_pass(encode(sha256(convert_to('passe-contact-0123456789abcdef', 'UTF8')), 'hex'));
select public.issue_human_pass(encode(sha256(convert_to('passe-inscription-0123456789ab', 'UTF8')), 'hex'));
select public.issue_human_pass(encode(sha256(convert_to('passe-demande-0123456789abcdef', 'UTF8')), 'hex'));
select t.as('postgres');
update public.app_settings set require_human = true where id = 1;
select t.as('anon', '', '10.0.0.94');
select t.ok(t.fails('select public.send_contact(''question'', ''Robot sans laissez-passer ici'')'),
  'Contact, interrupteur allumé : sans laissez-passer, le message est refusé');
select t.ok((select public.send_contact('question', 'Vraie personne avec laissez-passer', null, null, null, 'fr', 'passe-contact-0123456789abcdef')),
  'Contact : avec un laissez-passer valide, le message passe');
select t.ok(t.fails('select public.send_contact(''question'', ''Même laissez-passer une 2e fois'', null, null, null, ''fr'', ''passe-contact-0123456789abcdef'')'),
  'Contact : le même laissez-passer ne sert pas deux fois');
select t.ok(t.w('insert into public.prayer_requests (body, age_confirmed, human_pass) values (''Demande après 017'', true, ''passe-demande-0123456789abcdef'')') = 1
  and t.fails('insert into public.prayer_requests (body, age_confirmed) values (''Demande robot après 017'', true)'),
  'Demandes : toujours protégées après la migration 017');
select t.as('postgres');
select t.ok(t.fails($q$insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000e1', 'robot@test', '{"display_name":"Robot"}')$q$),
  'Inscription sans laissez-passer : le compte n''est pas créé');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e2', 'humain@test', '{"display_name":"Lydie","human_pass":"passe-inscription-0123456789ab"}');
select t.ok(exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000e2'),
  'Inscription avec un laissez-passer valide : le compte et le profil sont créés');
select t.ok((select not (raw_user_meta_data ? 'human_pass') from auth.users where id = '00000000-0000-0000-0000-0000000000e2'),
  'Le laissez-passer est effacé des données du compte');
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000e3', 'cree-par-admin@test', now());
select t.ok(exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000e3'),
  'Un compte créé et confirmé par l''admin dans le tableau de bord n''a pas besoin de laissez-passer');
update public.app_settings set require_human = false where id = 1;

\echo
\echo '== Courriels envoyés depuis l''admin (migration 018) =='
select t.as('postgres');
insert into public.outbound_emails (mailbox, to_email, subject, body) values ('contact', 'marie@example.com', 'Suite à votre demande', 'Bonjour Marie');
select t.as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select t.ok((select count(*) from public.outbound_emails) = 1, 'L''admin voit les courriels envoyés');
select t.ok(t.fails($q$insert into public.outbound_emails (mailbox, to_email, subject, body) values ('contact', 'x@example.com', 'Faux', 'Faux envoi')$q$),
  'Même l''admin ne peut pas écrire une fausse trace (seule la fonction serveur écrit)');
select t.as('anon');
select t.ok(t.fails('select count(*) from public.outbound_emails'), 'Le public ne voit pas les courriels envoyés');
select t.as('postgres');
select t.ok(t.fails($q$insert into public.outbound_emails (mailbox, to_email, subject, body) values ('admin', 'x@example.com', 'Sujet', 'Message')$q$),
  'Une boîte d''envoi inconnue est refusée par la base');
select t.ok(t.fails($q$insert into public.outbound_emails (mailbox, to_email, subject, body) values ('contact', 'pas une adresse', 'Sujet', 'Message')$q$),
  'Une adresse invalide est refusée par la base');

\echo
\echo '== Pièces jointes (migration 019) =='
select t.as('postgres');
select t.ok((select attachment_names = '{}' from public.outbound_emails limit 1), 'Les anciens courriels envoyés ont une liste de pièces jointes vide');
select t.ok(exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'inbound_replies' and column_name = 'attachment_names'),
  'Les réponses gardent aussi le nom des pièces jointes');
