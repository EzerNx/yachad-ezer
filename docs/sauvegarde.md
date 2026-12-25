# Sauvegarde et restauration de la base

## Ce qui se passe chaque dimanche

La tâche GitHub « Sauvegarde de la base » (`.github/workflows/sauvegarde.yml`) lance
`outils/sauvegarde/sauvegarder.sh`, qui :

1. copie les schémas `public` et `private` (tables, données, fonctions, règles RLS) ;
2. copie les comptes de l'équipe (`auth.users`, `auth.identities`, `auth.mfa_factors`) ;
3. vérifie qu'il y a bien des tables avec des données ;
4. met tout dans une archive **chiffrée en AES-256** avec la phrase `BACKUP_PASSPHRASE`.

Le fichier `yachad-ezer-AAAA-MM-JJ.tar.gpg` est gardé **90 jours** dans GitHub : onglet **Actions**,
« Sauvegarde de la base », une exécution, section **Artifacts**. Sans la phrase de chiffrement,
le fichier est illisible, même pour quelqu'un qui le télécharge.

## Mise en place (une fois, 10 minutes)

1. **Phrase de chiffrement** : dans Bitwarden, générer 40 caractères (lettres et chiffres),
   élément « Yachad Ezer – BACKUP_PASSPHRASE ». **Sans elle, aucune sauvegarde ne peut être ouverte.**
2. **Adresse de la base** : Supabase > bouton **Connect** > onglet « Session pooler » > copier l'adresse
   `postgresql://postgres.kklvokzhptyogutwakol:[YOUR-PASSWORD]@…:5432/postgres` et remplacer
   `[YOUR-PASSWORD]` par le mot de passe de la base (Project Settings > Database ; le réinitialiser
   si vous ne l'avez plus, puis le garder dans Bitwarden).
3. **GitHub** : Settings > Secrets and variables > Actions > New repository secret :
   `SUPABASE_DB_URL` = l'adresse complète, `BACKUP_PASSPHRASE` = la phrase.
4. **Tester** : onglet Actions > « Sauvegarde de la base » > **Run workflow**. Après 1 à 2 minutes,
   l'exécution doit être verte et montrer un artefact `sauvegarde-N`.

## Restaurer (en cas de problème)

On restaure **dans un nouveau projet Supabase** (ou un Postgres local) pour vérifier avant de toucher
au vrai site. Il faut : le fichier de sauvegarde, la phrase de chiffrement, et `gpg`
(déjà fourni avec Git pour Windows : ouvrir **Git Bash**).

```
# 1. Déchiffrer et ouvrir l'archive (la phrase est demandée)
gpg --decrypt yachad-ezer-AAAA-MM-JJ.tar.gpg | tar -xf -
# -> app.dump, auth-data.sql, LISEZMOI.txt

# 2. Remettre d'abord les comptes de l'équipe (les profils en dépendent)
psql "ADRESSE_DE_LA_NOUVELLE_BASE" -f auth-data.sql

# 3. Remettre les tables, les données, les fonctions et les règles RLS
pg_restore --no-owner --no-privileges -d "ADRESSE_DE_LA_NOUVELLE_BASE" app.dump
#    (le message « schema public already exists » est normal)
```

4. Dans le SQL Editor du nouveau projet, recréer le déclencheur qui crée un profil à chaque
   nouveau compte (il vit sur `auth.users`, hors des schémas sauvegardés) :

```sql
create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();
```

5. Recréer les secrets des fonctions et les redéployer (voir `docs/courriels.md`), puis, si tout est
   bon, faire pointer `js/config.js` vers le nouveau projet par une demande de fusion.

## Testé

Le 24 décembre 2026, sur une base de test : sauvegarde, déchiffrement, refus d'une mauvaise phrase,
restauration dans une base vide. Résultat identique à la source : demandes, profils, comptes,
facteurs de double authentification, 40 règles RLS, 34 fonctions du schéma `private`.
