#!/usr/bin/env bash
# =====================================================================
#  Lance les tests de sécurité de la base sur un Postgres de test.
#  Utilisé par GitHub Actions à chaque envoi, et possible en local.
#
#  Variables (facultatives) : PGHOST, PGPORT, PGUSER, PGPASSWORD
#  Le script crée une base jetable « yachad_test » et la supprime à la fin.
# =====================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

DB=yachad_test
psql -q -d postgres -c "drop database if exists $DB" >/dev/null
psql -q -d postgres -c "create database $DB" >/dev/null

OUT=$(mktemp)
{
  psql -q -v ON_ERROR_STOP=1 -d $DB -f tests/supabase_stubs.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/schema.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/002_ameliorations.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/002_ameliorations.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/003_service_role.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/004_multilingue_profil.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/004_multilingue_profil.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/005_contact.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/005_contact.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/006_suivi_observations.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/006_suivi_observations.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/007_annonces.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/007_annonces.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/008_mfa_admin.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/008_mfa_admin.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/009_whatsapp.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/009_whatsapp.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/010_categories.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/010_categories.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/011_categories_personnelles.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/011_categories_personnelles.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/012_compteur_prieres.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/012_compteur_prieres.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/013_verset_du_jour.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/013_verset_du_jour.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/014_courriels_entrants.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/014_courriels_entrants.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/015_consentement_reseaux.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/015_consentement_reseaux.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/016_anti_robots.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/016_anti_robots.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/017_anti_robots_formulaires.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/017_anti_robots_formulaires.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/018_courriels_envoyes.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/018_courriels_envoyes.sql   # relancée : doit rester sans erreur
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/019_pieces_jointes.sql
  psql -q -v ON_ERROR_STOP=1 -d $DB -f supabase/migrations/019_pieces_jointes.sql   # relancée : doit rester sans erreur
  psql -v ON_ERROR_STOP=1 -d $DB -f tests/securite.sql
} >"$OUT" 2>&1 || { cat "$OUT"; echo "Le chargement du schéma ou des tests a échoué."; exit 1; }

grep -E "(NOTICE|WARNING):  (PASS|FAIL)|^== " "$OUT" | sed -E 's/^.*(NOTICE|WARNING):  //' || true

PASS=$(grep -c "PASS |" "$OUT" || true)
FAIL=$(grep -c "FAIL |" "$OUT" || true)
psql -q -d postgres -c "drop database if exists $DB" >/dev/null
echo
echo "Résultat : $PASS réussis, $FAIL échoués"
[ "$FAIL" -eq 0 ] && [ "$PASS" -gt 0 ]
