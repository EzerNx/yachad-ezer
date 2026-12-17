# Courriels : configuration pas à pas

Sans cette étape, **les nouveaux intercesseurs ne reçoivent pas leur courriel de confirmation**.
Le service de courriel intégré à Supabase n'envoie qu'aux membres de ton équipe Supabase,
et seulement 2 courriels par heure.

Il y a deux niveaux. Fais au moins le niveau 1.

---

## Niveau 1 : débloquer les inscriptions (10 minutes, sans compte externe)

Comme tu approuves déjà chaque candidature à la main, la confirmation par courriel
n'est pas indispensable.

1. Supabase → **Authentication → Sign In / Providers → Email**
2. Décoche **Confirm email**, puis **Save**.

Effet : la personne s'inscrit, puis voit « Candidature en attente » en se connectant.
Le « mot de passe oublié » ne fonctionnera qu'avec le niveau 2.

---

## Niveau 2 : de vrais courriels (gratuit, environ 300 par jour)

### A. Créer un compte Brevo
1. Crée un compte gratuit sur brevo.com.
2. **Senders, Domains & Dedicated IPs → Senders** : ajoute l'adresse d'envoi
   (ex. : ton Gmail ou une adresse de ton futur domaine) et confirme-la.
3. **SMTP & API → SMTP** : note le serveur, le port, l'identifiant et génère une **clé SMTP**.
4. **SMTP & API → API Keys** : génère une **clé API** (pour les fonctions plus bas).

> Ces clés sont des **secrets** : ne les mets jamais dans le code ni sur GitHub.

### B. Brancher Brevo à Supabase (courriels de connexion)
Supabase → **Authentication → Emails → SMTP Settings** → **Enable custom SMTP** :
- Host : `smtp-relay.brevo.com` · Port : `587`
- Username : l'identifiant SMTP Brevo · Password : la clé SMTP
- Sender email : l'adresse confirmée à l'étape A2 · Sender name : `Yachad Ezer`

Réactive ensuite **Confirm email** si tu l'avais coupé.

### C. Traduire les courriels de Supabase
**Authentication → Emails → Templates**. Exemple pour **Confirm signup** :

```
Sujet : Confirmez votre adresse · Confirm your address

<p>Bonjour,</p>
<p>Merci de vouloir servir dans la prière avec Yachad Ezer.
Cliquez pour confirmer votre adresse :</p>
<p><a href="{{ .ConfirmationURL }}">Confirmer mon adresse</a></p>
<hr>
<p>Thank you for wanting to serve in prayer with Yachad Ezer.
<a href="{{ .ConfirmationURL }}">Confirm my address</a></p>
```

Fais de même pour **Reset password** (« Choisir un nouveau mot de passe »).

### D. Autoriser les pages de retour
**Authentication → URL Configuration → Redirect URLs**, ajoute :
- `https://yachadezer.com/connexion.html`
- `https://yachadezer.com/mot-de-passe.html`
- `https://www.yachadezer.com/connexion.html` et `https://www.yachadezer.com/mot-de-passe.html`

Pendant la transition, garde aussi les anciennes adresses `https://ezernx.github.io/yachad-ezer/…`, puis retire-les quand GitHub Pages est éteint.

---

## Niveau 3 : notifications et réponses en un clic (fonctions Edge)

Le code est déjà écrit dans `supabase/functions/`. Il faut le **déployer** une fois.

### Ce qu'il te faut sur ton PC Windows
1. Node.js (déjà installé si tu fais du JavaScript).
2. Dans un terminal, dans le dossier du projet :
   ```
   npx supabase login
   npx supabase link --project-ref kklvokzhptyogutwakol
   ```

### Les secrets (une seule fois)
Invente un long mot de passe pour `WEBHOOK_SECRET` (ex. : 40 caractères au hasard).
```
npx supabase secrets set BREVO_API_KEY=ta_cle_api_brevo SENDER_EMAIL=ton@adresse.com SENDER_NAME="Yachad Ezer" SITE_URL=https://yachadezer.com/ WEBHOOK_SECRET=ton_long_secret
```

### Déployer
```
npx supabase functions deploy send-reply --no-verify-jwt
npx supabase functions deploy notify --no-verify-jwt
npx supabase functions deploy annonce --no-verify-jwt
```
- `send-reply` vérifie elle-même, avec Supabase Auth, que la personne est connectée
  et qu'elle est admin. On coupe donc la vérification automatique, qui peut refuser
  les jetons des projets récents.
- `notify` est appelée par la base, pas par une personne connectée : elle se protège
  avec `WEBHOOK_SECRET`.

### Brevo : autoriser les envois depuis Supabase
Les fonctions partent de serveurs dont l'adresse IP change. Si Brevo bloque les IP
inconnues, l'envoi échoue avec « unrecognised IP address ».
Brevo → ton profil → **Security → Authorized IPs** : désactive le blocage des IP inconnues.

### En cas d'erreur
- L'admin affiche maintenant la raison exacte sous le bouton **Envoyer le courriel**.
- Les détails sont aussi dans Supabase → **Edge Functions → send-reply → Logs**.

### Brancher les notifications (Database Webhooks)
Supabase → **Integrations → Database Webhooks → Create a new hook**, six fois :

| Nom | Table | Événement |
|---|---|---|
| notif-demande | prayer_requests | Insert |
| notif-attribution | assignments | Insert |
| notif-observation | observations | Insert |
| notif-candidature | profiles | Insert |
| notif-temoignage | testimonies | Insert |
| notif-contact | contact_messages | Insert |

Pour chacun : **Type = Supabase Edge Functions**, fonction **notify**, méthode **POST**,
et ajoute l'en-tête **x-webhook-secret** = la même valeur que `WEBHOOK_SECRET`.

Le 6e (`notif-contact`) n'existe qu'après la migration 005. Après l'avoir créé,
redéploie la fonction : `supabase functions deploy notify --no-verify-jwt`.

### Activer l'envoi depuis l'admin
Dans `js/config.js`, mets `EMAIL_REPLIES_ENABLED = true`, puis envoie sur GitHub.
Le bouton **Envoyer le courriel** apparaît dans l'onglet Observations.

### Ce que contiennent les courriels (Loi 25)
- Aux intercesseurs et à l'admin : **jamais** le texte de la demande ni de nom,
  seulement le code (YE-XXXX) et un lien vers le portail, qui demande une connexion.
- À la personne qui a prié : le message que tu as relu et validé.


## Annonce par courriel (fonction « annonce »)

Pour prévenir tout le monde d'un changement (par exemple la nouvelle adresse yachadezer.com).

1. Exécuter `supabase/migrations/007_annonces.sql` dans le SQL Editor (journal des envois).
2. Déployer : `npx supabase functions deploy annonce --no-verify-jwt`
3. Admin → **Réglages** → **Annonce** :
   - **Aperçu** : combien de personnes, dans quelles langues (aucune adresse affichée) ;
   - **Essai à mon adresse** : les deux versions arrivent dans votre boîte ;
   - tapez `ENVOYER`, puis **Envoyer l'annonce** : envoi par lots de 50.
     Si Brevo atteint sa limite (300 par jour), l'envoi s'arrête proprement ;
     recliquez le lendemain : personne ne reçoit deux fois.

Qui reçoit : intercesseurs et candidats (adresse de compte confirmée), et demandeurs
dont la demande est ouverte et qui ont demandé une réponse par courriel. Jamais les
comptes refusés. Le texte est dans `supabase/functions/_shared/annonce-textes.ts`.

## Rappel de prière du jour (catégories personnelles)

Fonction `rappel-categories`, appelée chaque heure par GitHub Actions (`.github/workflows/rappels.yml`).
Un intercesseur qui a choisi des jours de prière pour ses catégories reçoit, dès 7 h dans son fuseau
horaire, **un seul** courriel par jour : « Aujourd'hui : Famille (3 demandes) ». Le courriel ne contient
jamais le texte ni le code d'une demande. La base note chaque envoi (`private.reminder_sends`).

Mise en place (une fois) :

1. Créer un secret aléatoire (par exemple avec Bitwarden, 40 caractères).
2. Supabase : `npx supabase secrets set CRON_SECRET=<le secret>`
3. GitHub : Settings > Secrets and variables > Actions > New repository secret, nom `CRON_SECRET`, même valeur.
4. Déployer : `npx supabase functions deploy rappel-categories --no-verify-jwt`
5. Tester : onglet Actions > « Rappels de prière » > Run workflow. La réponse doit contenir `"ok":true`.

## Courriels reçus sur contact@ et equipe@ dans le portail admin

Un courriel écrit à contact@yachadezer.com ou equipe@yachadezer.com :

1. arrive chez Cloudflare (Email Routing), qui le passe au programme **courriel-entrant**
   (dossier `cloudflare/courriel-entrant`, un *Email Worker*) ;
2. le programme en envoie **une copie vers Gmail** (filet de sécurité), puis dépose le texte dans
   Supabase par la fonction `courriel-entrant` (avec le secret `INBOUND_SECRET`) ;
3. l'admin le lit dans **Messages > Courriels reçus** et répond : la fonction `repondre-courriel`
   envoie la réponse par Brevo **depuis la même adresse**, dans la même conversation.

Seul le texte est gardé (pas de HTML, pas de pièce jointe : elles restent dans Gmail).
Les courriels et leurs réponses sont effacés 12 mois après réception (Loi 25).

### Mise en place (une fois, environ 30 minutes)

1. **Base** : exécuter `supabase/migrations/014_courriels_entrants.sql` dans SQL Editor.
2. **Secret** : créer dans Bitwarden un secret de 40 lettres et chiffres, « Yachad Ezer – INBOUND_SECRET ».
3. **Supabase** : Edge Functions > Secrets > `INBOUND_SECRET` = ce secret. Puis déployer :
   ```
   npx supabase functions deploy courriel-entrant --no-verify-jwt
   npx supabase functions deploy repondre-courriel --no-verify-jwt
   ```
4. **Cloudflare, le programme** (depuis le dossier du projet) :
   ```
   cd cloudflare/courriel-entrant
   npm ci
   npx wrangler login
   npx wrangler secret put INBOUND_SECRET     (coller le même secret)
   npx wrangler secret put FORWARD_TO         (l'adresse Gmail du projet, déjà vérifiée dans Email Routing)
   npx wrangler deploy
   ```
   La première commande `wrangler secret put` peut proposer de créer le Worker : répondre oui.
5. **Cloudflare, les règles** : Email > Email Routing > Routing rules. Pour contact@ puis equipe@ :
   **Edit**, action **Send to a Worker**, Worker **courriel-entrant**, **Save**.
6. **Test** : depuis une adresse personnelle, écrire à contact@yachadezer.com. Le courriel doit
   arriver dans Gmail **et** dans Messages > Courriels reçus. Répondre depuis le portail : la réponse
   doit arriver de « Yachad Ezer <contact@yachadezer.com> », à la suite du courriel envoyé.

### En cas de problème

- Rien dans le portail mais bien dans Gmail : Cloudflare > Workers & Pages > courriel-entrant > Logs
  (« Supabase a refusé le dépôt : 403 » = les deux `INBOUND_SECRET` diffèrent).
- Rien nulle part : vérifier que la règle de Email Routing pointe vers le Worker et que la copie
  vers Gmail est bien l'adresse vérifiée (`FORWARD_TO`).
- Pour revenir en arrière à tout moment : remettre l'action des règles sur **Send to an email**
  (Gmail). Le portail n'a alors simplement plus de nouveaux courriels.
