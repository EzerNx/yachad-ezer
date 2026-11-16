# Vidéo de présentation (TikTok, statuts WhatsApp, Reels)

Ce programme fabrique la vidéo de 53 secondes de Yachad Ezer, au format vertical
1080 × 1920. Il la refait à l'identique chaque fois, dans la langue de ton choix.

## Le plus simple : sur GitHub, sans rien installer

1. GitHub → onglet **Actions** → **Vidéo de présentation** → **Run workflow**.
2. Écris la langue (`fr`, `en` ou `toutes`) puis clique sur le bouton vert.
3. Environ 5 minutes plus tard, ouvre le résultat : la vidéo est en bas, dans **Artifacts**.

## Sur ton ordinateur

Une seule fois :

```powershell
winget install Gyan.FFmpeg          # Windows (macOS : brew install ffmpeg)
cd outils/video
npm install
npx playwright install chromium
```

Ensuite :

| Commande | Ce qu'elle fait |
|---|---|
| `node generer.mjs --apercu` | 8 images de contrôle en quelques secondes (`sortie/apercu-fr.jpg`) |
| `node generer.mjs` | la vidéo en français (`sortie/yachad-ezer-fr.mp4`, 2 à 4 minutes) |
| `node generer.mjs --langue en` | la vidéo en anglais |
| `node generer.mjs --langue toutes` | une vidéo par fichier de `contenu/` |
| `node generer.mjs --musique chant.mp3` | avec ta musique (répétée ou coupée à la bonne durée) |
| `node generer.mjs --sans-son` | sans son, si tu ajoutes la musique dans TikTok |

## Changer la vidéo

| Je veux changer… | Où |
|---|---|
| un texte | `contenu/fr.json` (un mot entre `{accolades}` devient doré) |
| ajouter une langue | copie `fr.json` en `es.json`, traduis les textes, puis `--langue es` |
| l'ordre, les moments | `scene.html` : `--s` et `--e` = début et fin d'une scène (secondes), `--d` = retard d'un élément |
| les couleurs, les tailles | `scene.css` |
| la durée totale | `DUREE` dans `scene.js` (et les `--s` / `--e` des scènes) |

Fais toujours un `--apercu` après un changement : c'est 10 secondes au lieu de 3 minutes.

## Comment ça marche

1. **Playwright** ouvre `scene.html` dans un navigateur invisible.
2. Toutes les animations sont en pause. Pour chaque image (30 par seconde),
   `frame(t)` les place à l'instant `t`, puis le programme prend une capture.
3. Les captures vont directement dans **ffmpeg**, qui fabrique le MP4.
   La vidéo est découpée en morceaux rendus en même temps, puis recollés.
4. ffmpeg ajoute le son.

Les versets cités : Galates 6.2 (Louis Segond 1910, King James), domaine public.
