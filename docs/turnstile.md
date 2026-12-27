# Anti-robots : Cloudflare Turnstile

Turnstile protège le formulaire de demande de prière contre les robots qui
enverraient des centaines de fausses demandes. C'est gratuit et, le plus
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
