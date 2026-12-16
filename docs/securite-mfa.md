# Double authentification (MFA) du compte administrateur

## Le principe

- **Facteur 1 — ce que vous savez** : le mot de passe.
- **Facteur 2 — ce que vous avez** : votre téléphone, avec une application qui affiche
  un code à 6 chiffres qui change toutes les 30 secondes (TOTP).

Un pirate qui vole votre mot de passe ne peut rien faire sans votre téléphone.

Supabase parle de **niveau d'assurance** (AAL) :
- `aal1` : connecté avec le mot de passe seulement ;
- `aal2` : mot de passe **et** code à 6 chiffres.

## Étape 1 — Activer (dans le site)

1. Connectez-vous sur https://yachadezer.com comme admin → **Réglages** → **Double authentification**.
2. Installez Google Authenticator, Microsoft Authenticator ou Bitwarden sur votre téléphone.
3. Scannez le code QR, entrez le code à 6 chiffres → « Activée ✓ ».
4. **Ajoutez une application de secours** (par exemple Bitwarden sur l'ordinateur) avec le bouton
   « Ajouter une application de secours ».

Désormais, après le mot de passe, la connexion demande le code à 6 chiffres.

## Étape 2 — Exiger le code dans la base (après l'étape 1)

L'étape 1 protège le **site**. Mais quelqu'un qui aurait seulement le mot de passe pourrait
encore parler directement à la base avec un jeton `aal1`. L'étape 2 ferme cette porte :
la fonction `private.is_admin()` n'accepte l'admin que si son jeton est au niveau `aal2`.

> ⚠️ À faire **seulement après** avoir activé la double authentification (étape 1),
> sinon l'admin perd ses droits jusqu'à l'activation.

C'est la migration `supabase/migrations/008_mfa_admin.sql` (condition écrite pendant la séance
du 15 décembre). Les fonctions `send-reply` et `annonce` exigent aussi `aal2`.

À faire, dans cet ordre :
1. Vérifier que la connexion admin demande bien le code à 6 chiffres.
2. Exécuter `008_mfa_admin.sql` dans le SQL Editor.
3. Redéployer les deux fonctions :
   `npx supabase functions deploy send-reply --no-verify-jwt`
   `npx supabase functions deploy annonce --no-verify-jwt`

## Si vous perdez votre téléphone

1. Connectez-vous au tableau de bord **Supabase** (son propre mot de passe et sa propre double
   authentification — activez-la aussi !).
2. **Authentication → Users** → votre compte → supprimez le facteur MFA.
3. Reconnectez-vous au site avec le mot de passe, puis réactivez la double authentification.

C'est pour éviter d'en arriver là qu'on ajoute une **application de secours**.
