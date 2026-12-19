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

## Deux vidéos

| Vidéo | Scène | Textes | Commande |
| --- | --- | --- | --- |
| Présentation (demander, devenir intercesseur) | `scene.html` | `contenu/<langue>.json` | `--video presentation` |
| Confiance (témoignages, vie privée, aide, contact) | `scene-confiance.html` | `contenu/<langue>.confiance.json` | `--video confiance` |

`--video toutes` fait les deux. `--web` ajoute une copie légère (720p) et une image d'affiche pour le site.

## Ajouter la voix off

Chaque fichier de textes a une liste `voix` : une phrase et le moment (en secondes) où elle commence.

1. Enregistre **une phrase par fichier** (téléphone, pièce calme, 20 cm de la bouche).
2. Range-les ainsi : `voix/presentation/fr/01.m4a`, `02.m4a`… et `voix/confiance/fr/01.m4a`…
   (formats acceptés : m4a, mp3, wav, ogg, aac).
3. `node generer.mjs --video toutes --langue fr --web`
   Le programme place chaque phrase à son moment, baisse la musique dessous,
   et t'avertit si une phrase est trop longue pour sa place.
4. Copie `sortie/*-web.mp4`, `sortie/*-affiche.jpg` et `sortie/*.vtt` dans le dossier `videos/` du site.

Pour vérifier le minutage **avant** d'enregistrer : `--voix-auto` lit les phrases avec une voix
robotique de test (demande `espeak-ng`). Ne publie jamais cette version.

Les sous-titres (`.srt` pour les réseaux sociaux, `.vtt` pour le site) sont écrits à partir de la même liste.

## Série réseaux sociaux (décembre 2026)

Scripts : document « Scripts vidéo pour les réseaux sociaux (pour Astra) ».

| Vidéo | Scène | Textes | Commande |
| --- | --- | --- | --- |
| 01 « Tu n'as pas à le porter seul » (30 s) | `scene-porter.html` + `porter.css` + `porter.js` | `contenu/fr.porter.json` | `node generer.mjs --video porter --musique musique/piano-re-doux.m4a` |

Les sous-titres sont incrustés dans l'image (tirés de `voix`), car la plupart des gens regardent sans le son.

### La musique au piano

`musique/piano.py` fabrique un piano doux à partir d'accords, sans échantillon à télécharger :

```
python3 musique/piano.py musique/ma-musique.wav 30 "D:Bm:G:A" 64
```

Arguments : fichier de sortie, durée en secondes, accords séparés par « : » (lettre, `#` ou `b`, `m` pour mineur), tempo.
