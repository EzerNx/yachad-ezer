#!/usr/bin/env bash
# =====================================================================
#  Sauvegarde chiffrée de la base Supabase de Yachad Ezer.
#
#  Utilisé chaque dimanche par GitHub Actions (.github/workflows/sauvegarde.yml),
#  et possible à la main. Variables obligatoires :
#    SUPABASE_DB_URL     adresse de connexion Postgres (avec le mot de passe)
#    BACKUP_PASSPHRASE   phrase de chiffrement (40 caractères, gardée dans Bitwarden)
#  Argument facultatif : le dossier de sortie (par défaut « sauvegarde »).
#
#  Ce que contient la sauvegarde :
#    app.dump        les schémas public et private (tables, données, fonctions, règles RLS)
#    auth-data.sql   les comptes de l'équipe (auth.users, identities, mfa_factors) : données seules
#  Le tout est mis dans une archive, puis chiffré (AES-256). Aucun fichier en clair ne reste.
# =====================================================================
set -euo pipefail
: "${SUPABASE_DB_URL:?SUPABASE_DB_URL manquant}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE manquant}"
if [ "${#BACKUP_PASSPHRASE}" -lt 20 ]; then echo "La phrase de chiffrement doit faire au moins 20 caractères." >&2; exit 1; fi

OUT="${1:-sauvegarde}"
STAMP=$(date -u +%Y-%m-%d)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT     # le dossier en clair disparaît toujours, même en cas d'erreur
mkdir -p "$OUT"

echo "1/4 Schémas public et private…"
pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --no-privileges \
  --schema=public --schema=private --file="$WORK/app.dump"

echo "2/4 Comptes de l'équipe (données d'auth)…"
pg_dump "$SUPABASE_DB_URL" --data-only --no-owner --no-privileges --inserts \
  --table=auth.users --table=auth.identities --table=auth.mfa_factors --file="$WORK/auth-data.sql"

echo "3/4 Vérification…"
TABLES=$(pg_restore --list "$WORK/app.dump" | grep -c " TABLE DATA " || true)
if [ "$TABLES" -lt 5 ]; then echo "Sauvegarde suspecte : seulement $TABLES tables avec données." >&2; exit 1; fi
date -u +"Sauvegarde du %Y-%m-%d %H:%M UTC" > "$WORK/LISEZMOI.txt"
echo "Tables avec données : $TABLES" >> "$WORK/LISEZMOI.txt"
echo "Restauration : docs/sauvegarde.md" >> "$WORK/LISEZMOI.txt"

echo "4/4 Chiffrement…"
FILE="$OUT/yachad-ezer-$STAMP.tar.gpg"
tar -C "$WORK" -cf - app.dump auth-data.sql LISEZMOI.txt \
  | gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 \
        --symmetric --cipher-algo AES256 --output "$FILE" 3<<<"$BACKUP_PASSPHRASE"
sha256sum "$FILE" | sed "s|$OUT/||" > "$FILE.sha256"
echo "✔ $FILE ($(du -h "$FILE" | cut -f1), $TABLES tables avec données)"
