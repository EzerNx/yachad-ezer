# Mettre Yachad Ezer sur yachadezer.com (Cloudflare Pages)

Durée : environ 1 heure. Le site actuel sur GitHub Pages continue de marcher pendant tout ce temps :
on n'éteint l'ancien qu'à la fin, quand le nouveau est vérifié.

## Le principe en une phrase

GitHub garde le code ; Cloudflare Pages le publie sur `yachadezer.com` à chaque fusion dans `main` ;
Supabase et Brevo ne bougent pas, on leur donne seulement la nouvelle adresse.

## Étape 1 — Créer le projet Cloudflare Pages (15 min)

1. Sur https://dash.cloudflare.com : **Workers & Pages** → **Create** → onglet **Pages** →
   **Connect to Git**.
2. Autorise Cloudflare à lire GitHub, **seulement** pour le dépôt `EzerNx/yachad-ezer`
   (« Only select repositories »). Moins d'accès = moins de risque.
3. Réglages de construction :
   - Production branch : `main`
   - Framework preset : **None**
   - Build command : *(vide)*
   - Build output directory : `/`
4. **Save and Deploy**. Après une minute, le site est en ligne à une adresse d'essai
   `https://yachad-ezer.pages.dev` (le nom exact s'affiche).
5. Ouvre cette adresse et vérifie : page d'accueil, « Nous contacter », connexion.

> Pourquoi aucune « construction » ? Le site est déjà fait de fichiers prêts à servir.
> Cloudflare les copie tels quels.

## Étape 2 — Brancher le domaine (10 min)

1. Dans le projet Pages : **Custom domains** → **Set up a custom domain** → `yachadezer.com`.
   Comme le domaine est déjà chez Cloudflare, il propose de créer l'enregistrement DNS : accepte.
2. Recommence avec `www.yachadezer.com`.
3. Rediriger `www` vers l'adresse principale : dans le domaine `yachadezer.com` →
   **Rules** → **Redirect Rules** → **Create rule** → modèle « Redirect from WWW to root ».
4. Dans **SSL/TLS** → **Edge Certificates** : active **Always Use HTTPS**.
5. Attends que le certificat soit « Active » (quelques minutes), puis ouvre https://yachadezer.com.

## Étape 3 — Supabase : la nouvelle adresse (10 min)

Dans le tableau de bord Supabase :

1. **Authentication → URL Configuration**
   - **Site URL** : `https://yachadezer.com`
   - **Redirect URLs** : ajoute
     - `https://yachadezer.com/connexion.html`
     - `https://yachadezer.com/mot-de-passe.html`
   - Garde les anciennes adresses `ezernx.github.io` jusqu'à l'étape 5.
2. **Edge Functions → Secrets** : change `SITE_URL` en `https://yachadezer.com/`.
   Les courriels envoyés à l'équipe pointeront vers le nouveau site, et le bouton
   « Envoyer la réponse » de l'admin fonctionnera depuis le nouveau domaine
   (et plus depuis l'ancien : à faire une fois que tu utilises le nouveau).

## Étape 4 — Vérifier (10 min)

1. Sur GitHub : **Actions** → **Sécurité en ligne** → **Run workflow**. Dans le champ
   « Adresse du site à tester », mets `https://yachadezer.com/` puis lance.
   Sur le nouveau domaine, le test vérifie en plus les en-têtes de sécurité du fichier `_headers`.
2. À la main : se connecter comme admin, ouvrir « Mon compte » côté intercesseur,
   envoyer un message de test par « Nous contacter », installer le site sur le téléphone.

## Étape 5 — Éteindre GitHub Pages (plus tard, après 2 à 4 semaines)

Quand tout le monde utilise le nouveau site :
1. Je prépare une petite page qui redirige l'ancienne adresse vers `yachadezer.com`.
2. Tu retires les anciennes adresses `ezernx.github.io` des Redirect URLs de Supabase.
3. Tu désactives GitHub Pages (Settings → Pages).

## Bon à savoir

- **Les adresses perdent « .html »** : sur Cloudflare, `/contact.html` redirige vers `/contact`.
  C'est normal. Le service worker est prévu pour (il range les pages sans « .html »).
- **`_headers`** ajoute les en-têtes de sécurité (interdiction d'afficher le site dans un cadre,
  HTTPS obligatoire…). **`_redirects`** évite de servir les dossiers de travail (`tests/`, `supabase/`…).
- Chaque fusion dans `main` publie automatiquement. Une demande de fusion ouverte reçoit aussi
  une adresse d'aperçu `…pages.dev` : pratique pour tester avant de fusionner.
