# Anti-robots : Cloudflare Turnstile

Turnstile protège trois formulaires contre les robots : la demande de prière
(migration 016), « Nous contacter » et l'inscription des intercesseurs (migration 017). C'est gratuit et, le plus
souvent, invisible : une case n'apparaît que si Cloudflare a un doute.

## Comment ça marche

```
Navigateur ──(test invisible)──> Cloudflare : « voici un jeton »
Navigateur ──(jeton)──> fonction verifier-humain ──(jeton + clé secrète)──> Cloudflare : « vrai humain ? »
fonction ──> base : empreinte d'un laissez-passer (10 minutes, usage unique)
fonction ──> navigateur : laissez-passer
Navigateur ──(demande + laissez-passer)──> base : le déclencheur le consomme
```

- **Clé de site** (publique) : dans `js/config.js`, `TURNSTILE_SITE_KEY`.
- **Clé secrète** (privée) : seulement dans Supabase, secret `TURNSTILE_SECRET`.
  Jamais dans le code, jamais sur GitHub.
- **Interrupteur** : `app_settings.require_human`. Éteint, une demande sans
  laissez-passer passe encore. Allumé, elle est refusée.

## Installation (dans cet ordre)

1. **Cloudflare** : Protéger & connecter > Turnstile > Ajouter un widget.
   Nom `yachad-ezer`, nom d'hôte `yachadezer.com`, mode **Géré**.
   Ranger la clé secrète dans Bitwarden (« Yachad Ezer – TURNSTILE_SECRET »).
2. **Supabase** : exécuter `supabase/migrations/016_anti_robots.sql` dans le SQL Editor.
3. **Supabase** : Edge Functions > Secrets > ajouter `TURNSTILE_SECRET`
   (coller la clé dans le champ du tableau de bord, pas dans un terminal).
4. **Déployer la fonction** (PowerShell, dans `L:\yachad-ezer`) :
   ```
   git pull
   npx supabase functions deploy verifier-humain --no-verify-jwt
   ```
5. **Clé de site** dans `js/config.js` (fusion d'une PR).
6. **Tester** : envoyer une demande de test depuis yachadezer.com.
   Dans Supabase > Edge Functions > verifier-humain > Logs, une ligne 200 doit apparaître.
7. **Allumer l'interrupteur** seulement quand le test marche (SQL Editor) :
   ```sql
   update public.app_settings set require_human = true where id = 1;
   ```

## En cas de problème

- **Le formulaire dit « vérification pas terminée »** : Cloudflare n'a pas encore
  donné de jeton (connexion lente, bloqueur de publicité). La personne réessaie.
- **Logs de la fonction : 503 `not_configured`** : le secret `TURNSTILE_SECRET` manque.
- **Logs : 403 `not_human`** avec `invalid-input-secret` : la clé secrète est mal collée.
  Avec un nom d'hôte inattendu : le widget n'a pas `yachadezer.com` dans Cloudflare.
- **Tout bloquer d'urgence est inutile** : pour revenir en arrière, éteindre l'interrupteur
  (`require_human = false`) ; le site fonctionne alors comme avant.

## Formulaires « Nous contacter » et « Devenir intercesseur » (migration 017)

Même fonction, même laissez-passer, même interrupteur.

- **Nous contacter** : `send_contact` reçoit le laissez-passer (7e paramètre `p_pass`).
- **Inscription** : le laissez-passer voyage dans les métadonnées de `signUp`.
  Le déclencheur de création de compte le vérifie, puis l'efface des données du compte.
  Si la vérification échoue, Supabase répond seulement « Database error saving new user » :
  le site affiche alors le message « vérification anti-robots pas terminée ».
- **Comptes créés par l'admin** dans Supabase (Authentication > Add user, case
  « Auto Confirm User ») : pas besoin de laissez-passer.
- Condition : la confirmation par courriel doit rester **activée** dans Supabase
  (Authentication > Sign In / Providers > Email > Confirm email). C'est le réglage actuel.

Installation : exécuter `supabase/migrations/017_anti_robots_formulaires.sql` dans le SQL Editor.
Rien d'autre : la fonction et la clé secrète sont déjà en place.
