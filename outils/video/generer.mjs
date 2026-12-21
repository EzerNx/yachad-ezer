#!/usr/bin/env node
// =====================================================================
//  Génère les vidéos de Yachad Ezer (format TikTok / statut / Reels).
//
//  Utilisation (depuis le dossier outils/video) :
//    node generer.mjs                         → vidéo 1 « présentation », en français
//    node generer.mjs --video confiance       → vidéo 2 (témoigner, vie privée, langues, contact)
//    node generer.mjs --video toutes          → les deux
//    node generer.mjs --langue en             → en anglais (contenu/en.json, en.confiance.json)
//    node generer.mjs --langue toutes         → toutes les langues qui ont un fichier de contenu
//    node generer.mjs --apercu                → 8 images en 10 secondes, pour vérifier
//    node generer.mjs --musique chant.mp3     → avec ta propre musique
//    node generer.mjs --sans-son              → sans aucun son
//    node generer.mjs --voix-auto             → voix de TEST (robotique) pour vérifier le rythme
//    node generer.mjs --web                   → ajoute une copie légère (720p) pour la page du site
//
//  Voix off : enregistre chaque phrase de « voix » (dans le fichier de contenu)
//  dans un fichier séparé, ex. voix/presentation/fr/01.m4a, 02.m4a…
//  Le programme place chaque phrase au bon moment tout seul.
//  Il écrit aussi les sous-titres (.srt et .vtt) à côté de la vidéo.
//
//  Comment ça marche, en 4 étapes :
//    1. Playwright ouvre scene.html dans un navigateur invisible (Chromium).
//    2. Pour chaque image (30 par seconde), on appelle frame(t) dans la page
//       puis on prend une capture d'écran.
//    3. Les captures sont envoyées directement à ffmpeg, qui en fait une vidéo MP4.
//       On découpe la vidéo en morceaux rendus EN MÊME TEMPS (plus rapide),
//       puis ffmpeg les recolle sans les réencoder.
//    4. ffmpeg ajoute le son : ta musique, ou une nappe douce fabriquée ici.
// =====================================================================
import { chromium } from "playwright";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, readdirSync, mkdirSync, renameSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cpus } from "node:os";

const ICI = dirname(fileURLToPath(import.meta.url));

// Les vidéos : leur scène, le suffixe de leurs fichiers de contenu, le nom de sortie
const VIDEOS = {
  presentation: { scene: "scene.html",           suffixe: "",           sortie: (l) => `yachad-ezer-${l}` },
  confiance:    { scene: "scene-confiance.html", suffixe: ".confiance", sortie: (l) => `yachad-ezer-confiance-${l}` },
  // Série réseaux sociaux (scripts « pour Astra », décembre 2026)
  porter:       { scene: "scene-porter.html",    suffixe: ".porter",    sortie: (l) => `reseaux-01-porter-${l}` },
  // Vue d'ensemble : Yachad Ezer (site) + Ezer (app mobile)
  systemes:     { scene: "scene-systemes.html",  suffixe: ".systemes",  sortie: (l) => `vue-ensemble-deux-systemes-${l}` },
};
// Voix de test espeak-ng (robotique, seulement pour régler le rythme)
const VOIX_TEST = { fr: "fr-fr", en: "en-us", es: "es", pt: "pt-br", sw: "sw", ht: "ht", de: "de", ru: "ru", zh: "cmn", ko: "ko" };
const IPS = 30;                     // images par seconde
const LARGEUR = 1080, HAUTEUR = 1920;

// ---------- Lire les options de la ligne de commande ----------
function options(argv) {
  const o = { video: "presentation", voixAuto: false, web: false, langue: "fr", musique: null, sansSon: false, apercu: false, travailleurs: Math.min(4, Math.max(1, cpus().length)), sortie: join(ICI, "sortie") };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--langue") o.langue = argv[++i];
    else if (a === "--video") o.video = argv[++i];
    else if (a === "--voix-auto") o.voixAuto = true;
    else if (a === "--web") o.web = true;
    else if (a === "--musique") o.musique = resolve(argv[++i]);
    else if (a === "--sans-son") o.sansSon = true;
    else if (a === "--apercu") o.apercu = true;
    else if (a === "--travailleurs") o.travailleurs = Math.max(1, Number(argv[++i]) || 1);
    else if (a === "--sortie") o.sortie = resolve(argv[++i]);
    else if (a === "--aide" || a === "-h") { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 22).join("\n")); process.exit(0); }
    else arreter(`Option inconnue : ${a}. Tape « node generer.mjs --aide ».`);
  }
  return o;
}

function arreter(message) {
  console.error("\n✖ " + message + "\n");
  process.exit(1);
}

// ffmpeg est un programme à part : on vérifie qu'il est installé, avec un message clair sinon
function verifierFfmpeg() {
  const r = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  if (r.error || r.status !== 0) {
    arreter("ffmpeg est introuvable. Installe-le :\n" +
      "   Windows : winget install Gyan.FFmpeg   (puis ferme et rouvre le terminal)\n" +
      "   macOS   : brew install ffmpeg\n" +
      "   Linux   : sudo apt install ffmpeg");
  }
}

// Lance ffmpeg et attend qu'il termine (erreur si le code de sortie n'est pas 0)
function ffmpeg(args, entree = null) {
  return new Promise((ok, ko) => {
    const p = spawn("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: [entree ? "pipe" : "ignore", "inherit", "inherit"] });
    p.on("error", ko);
    p.on("close", (code) => (code === 0 ? ok() : ko(new Error("ffmpeg s'est arrêté avec le code " + code))));
    if (entree) entree(p.stdin);
  });
}

// ---------- Ouvrir la scène avec les textes d'une langue ----------
async function ouvrirScene(navigateur, contenu, scene) {
  const page = await navigateur.newPage({ viewport: { width: LARGEUR, height: HAUTEUR }, deviceScaleFactor: 1 });
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  // Les textes sont donnés à la page AVANT qu'elle se charge
  await page.addInitScript((c) => { window.CONTENU = c; }, contenu);
  await page.goto(pathToFileURL(join(ICI, scene)).href);
  const duree = await page.evaluate(() => window.pret).catch((e) => arreter("La scène n'a pas pu se préparer : " + e.message));
  if (erreurs.length) arreter("Erreur dans la scène : " + erreurs.join(" | "));
  return { page, duree };
}

// ---------- Rendre un morceau [t0, t1) en un fichier vidéo ----------
async function rendreMorceau(navigateur, contenu, scene, t0, t1, fichier, progression) {
  const { page } = await ouvrirScene(navigateur, contenu, scene);
  const temporaire = fichier.replace(/\.mp4$/, ".en-cours.mp4");   // renommé seulement si tout s'est bien passé
  const nbImages = Math.round((t1 - t0) * IPS);
  await ffmpeg(["-f", "image2pipe", "-framerate", String(IPS), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(IPS), temporaire],
  async (stdin) => {
    for (let i = 0; i < nbImages; i++) {
      await page.evaluate((t) => window.frame(t), t0 + i / IPS);
      const image = await page.screenshot({ type: "jpeg", quality: 92 });
      if (!stdin.write(image)) await new Promise((r) => stdin.once("drain", r));
      progression();
    }
    stdin.end();
  });
  renameSync(temporaire, fichier);
  await page.close();
}

// ---------- Le son ----------
// Sans musique fournie : une nappe douce (accord de ré majeur qui respire lentement).
function argsSon(o, duree) {
  if (o.musique) {
    if (!existsSync(o.musique)) arreter("Musique introuvable : " + o.musique);
    // La musique est répétée si elle est trop courte, coupée à la bonne durée, avec un fondu à la fin
    return { entree: ["-stream_loop", "-1", "-i", o.musique],
             filtre: `atrim=0:${duree},afade=t=in:d=1,afade=t=out:st=${duree - 3}:d=3,volume=0.9` };
  }
  const note = (f, v, m, ph) => `${v}*sin(2*PI*${f}*t)*(0.65+0.35*sin(2*PI*${m}*t+${ph}))`;
  const gauche = [note(146.83, 0.06, 0.11, 0), note(220, 0.05, 0.07, 1), note(293.66, 0.04, 0.09, 2), note(369.99, 0.03, 0.05, 0), note(440, 0.02, 0.13, 3)].join("+");
  const droite = [note(146.6, 0.06, 0.10, 0.4), note(220.6, 0.05, 0.08, 0), note(293.2, 0.04, 0.06, 1), note(370.5, 0.03, 0.04, 2), note(554.37, 0.02, 0.12, 0)].join("+");
  return { entree: ["-f", "lavfi", "-i", `aevalsrc='${gauche}|${droite}':s=48000:d=${duree}`],
           filtre: `lowpass=f=1800,aecho=0.8:0.7:600|1100:0.35|0.25,afade=t=in:d=2.5,afade=t=out:st=${duree - 3}:d=3,volume=2.2` };
}

// ---------- La voix off ----------
// Chaque phrase de contenu.voix = { t: début en secondes, texte }.
// Fichiers enregistrés : voix/<video>/<langue>/01.m4a, 02.m4a… (dans l'ordre des phrases).
function dureeAudio(fichier) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", fichier], { encoding: "utf8" });
  return Number(r.stdout.trim()) || 0;
}

function clipsVoix(o, video, langue, contenu, travail) {
  const phrases = Array.isArray(contenu.voix) ? contenu.voix : [];
  if (!phrases.length) return [];
  const dossier = join(ICI, "voix", video, langue);
  let fichiers = existsSync(dossier)
    ? readdirSync(dossier).filter((f) => /^\d+\.(m4a|mp3|wav|ogg|aac)$/i.test(f)).sort((a, b) => parseInt(a) - parseInt(b)).map((f) => join(dossier, f))
    : [];
  if (!fichiers.length && o.voixAuto) {
    // Voix de test : une phrase = un fichier .wav fabriqué par espeak-ng
    const r = spawnSync("espeak-ng", ["--version"], { encoding: "utf8" });
    if (r.error) arreter("--voix-auto demande espeak-ng (Linux : sudo apt install espeak-ng ; Windows : https://github.com/espeak-ng/espeak-ng/releases).");
    fichiers = phrases.map((p, i) => {
      const f = join(travail, `voix-${String(i + 1).padStart(2, "0")}.wav`);
      spawnSync("espeak-ng", ["-v", VOIX_TEST[langue] || langue, "-s", "150", "-w", f, p.texte]);
      return f;
    });
    console.log(`  [${langue}] voix de TEST (robotique) : enregistre de vraies voix dans voix/${video}/${langue}/`);
  }
  if (!fichiers.length) return [];
  if (fichiers.length !== phrases.length) {
    console.warn(`  ⚠ ${fichiers.length} fichier(s) de voix pour ${phrases.length} phrase(s) : vérifie voix/${video}/${langue}/`);
  }
  return fichiers.slice(0, phrases.length).map((f, i) => {
    const debut = phrases[i].t;
    const place = (phrases[i + 1]?.t ?? Infinity) - debut;
    const d = dureeAudio(f);
    if (d > place + 0.2) console.warn(`  ⚠ phrase ${i + 1} : ${d.toFixed(1)} s pour ${place.toFixed(1)} s de place, elle va chevaucher la suivante (parle un peu plus vite ou raccourcis-la)`);
    return { fichier: f, debut };
  });
}

// Sous-titres : chaque phrase s'affiche jusqu'au début de la suivante
function ecrireSousTitres(contenu, duree, base) {
  const phrases = Array.isArray(contenu.voix) ? contenu.voix : [];
  if (!phrases.length) return;
  const temps = (s, sep) => {
    const ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}${sep}${String(ms % 1000).padStart(3, "0")}`;
  };
  const lignes = phrases.map((p, i) => ({ de: p.t, a: Math.min(phrases[i + 1]?.t ?? duree, duree) - 0.1, texte: p.texte }));
  writeFileSync(base + ".srt", lignes.map((l, i) => `${i + 1}\n${temps(l.de, ",")} --> ${temps(l.a, ",")}\n${l.texte}\n`).join("\n"));
  writeFileSync(base + ".vtt", "WEBVTT\n\n" + lignes.map((l) => `${temps(l.de, ".")} --> ${temps(l.a, ".")}\n${l.texte}\n`).join("\n"));
}

// ---------- Une vidéo complète pour une langue ----------
async function genererLangue(navigateur, o, video, langue) {
  if (!/^[a-z]{2,3}$/.test(langue)) arreter(`Langue invalide : « ${langue} ». Exemples : fr, en, es, ou toutes.`);
  const V = VIDEOS[video];
  const nomContenu = langue + V.suffixe + ".json";
  const fichierContenu = join(ICI, "contenu", nomContenu);
  if (!existsSync(fichierContenu)) arreter(`Pas de textes pour « ${langue} » : crée contenu/${nomContenu} (copie fr${V.suffixe}.json et traduis-le).`);
  let contenu;
  try { contenu = JSON.parse(readFileSync(fichierContenu, "utf8")); }
  catch (e) { arreter(`contenu/${nomContenu} n'est pas un JSON valide : ${e.message}`); }

  mkdirSync(o.sortie, { recursive: true });

  // Aperçu : 8 images aux moments les plus chargés, assemblées en une planche
  if (o.apercu) {
    const { page } = await ouvrirScene(navigateur, contenu, V.scene);
    const moments = await page.evaluate(() => window.APERCU);
    const dossier = join(o.sortie, "apercu-" + V.sortie(langue));
    mkdirSync(dossier, { recursive: true });
    for (const [i, t] of moments.entries()) {
      await page.evaluate((t) => window.frame(t), t);
      await page.screenshot({ path: join(dossier, `image-${i + 1}.jpg`), type: "jpeg", quality: 85 });
    }
    await page.close();
    const planche = join(o.sortie, `apercu-${V.sortie(langue)}.jpg`);
    await ffmpeg(["-i", join(dossier, "image-%d.jpg"), "-vf", "scale=360:-1,tile=4x2", "-frames:v", "1", planche]);
    console.log(`✔ Aperçu : ${planche}`);
    return;
  }

  const { page, duree } = await ouvrirScene(navigateur, contenu, V.scene);
  await page.close();
  const total = Math.round(duree * IPS);
  const travail = join(o.sortie, ".travail-" + V.sortie(langue));
  rmSync(travail, { recursive: true, force: true });
  mkdirSync(travail, { recursive: true });

  // Découper la durée en morceaux égaux, rendus en parallèle
  const n = o.travailleurs;
  const morceaux = Array.from({ length: n }, (_, i) => {
    const t0 = Math.round((duree * i) / n * IPS) / IPS;
    const t1 = Math.round((duree * (i + 1)) / n * IPS) / IPS;
    return { t0, t1, fichier: join(travail, `morceau-${String(i).padStart(2, "0")}.mp4`) };
  });
  let faites = 0;
  const debut = Date.now();
  const progression = () => {
    faites++;
    if (faites % 15 === 0 || faites === total) {
      const pct = Math.round((faites / total) * 100);
      const reste = Math.round(((Date.now() - debut) / faites) * (total - faites) / 1000);
      process.stdout.write(`\r  [${langue}] ${"█".repeat(pct / 5).padEnd(20, "░")} ${pct} %  (encore ~${reste} s)   `);
    }
  };
  console.log(`▶ ${langue} : ${total} images, ${n} morceaux en parallèle`);
  await Promise.all(morceaux.map((m) => rendreMorceau(navigateur, contenu, V.scene, m.t0, m.t1, m.fichier, progression)));
  process.stdout.write("\n");

  // Recoller les morceaux sans réencoder (concat + copie)
  const liste = join(travail, "liste.txt");
  writeFileSync(liste, morceaux.map((m) => `file '${basename(m.fichier)}'`).join("\n") + "\n");
  const muette = join(travail, "muette.mp4");
  await ffmpeg(["-f", "concat", "-safe", "0", "-i", liste, "-c", "copy", muette]);

  const base = join(o.sortie, V.sortie(langue));
  const finale = base + ".mp4";
  ecrireSousTitres(contenu, duree, base);
  if (o.sansSon) {
    await ffmpeg(["-i", muette, "-c", "copy", "-movflags", "+faststart", finale]);
  } else {
    const son = argsSon(o, duree);
    const clips = clipsVoix(o, video, langue, contenu, travail);
    if (!clips.length) {
      await ffmpeg(["-i", muette, ...son.entree, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
        "-af", son.filtre, "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", finale]);
    } else {
      // Musique plus douce sous la voix, chaque phrase placée à son moment, le tout mélangé
      const entrees = clips.flatMap((c) => ["-i", c.fichier]);
      const voix = clips.map((c, i) => `[${i + 2}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(c.debut * 1000)}|${Math.round(c.debut * 1000)},volume=1.6[v${i}]`);
      const filtre = [
        `[1:a]${son.filtre},volume=0.35[mus]`,
        ...voix,
        `[mus]${clips.map((_, i) => `[v${i}]`).join("")}amix=inputs=${clips.length + 1}:normalize=0:duration=first,alimiter=limit=0.95[a]`,
      ].join(";");
      await ffmpeg(["-i", muette, ...son.entree, ...entrees, "-filter_complex", filtre, "-map", "0:v", "-map", "[a]",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", finale]);
    }
  }
  rmSync(travail, { recursive: true, force: true });
  console.log(`✔ Vidéo prête : ${finale}`);
  if (o.web) {
    // Copie légère pour le site (environ 3 Mo) : 720 × 1280, image un peu plus compressée
    const web = base + "-web.mp4";
    await ffmpeg(["-i", finale, "-vf", "scale=720:1280", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28",
      "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", web]);
    await ffmpeg(["-ss", "8", "-i", finale, "-frames:v", "1", "-vf", "scale=720:1280", "-q:v", "4", base + "-affiche.jpg"]);
    console.log(`✔ Version web : ${web}`);
  }
}

// ---------- Programme principal ----------
const o = options(process.argv.slice(2));
verifierFfmpeg();
if (o.video !== "toutes" && !VIDEOS[o.video]) arreter(`Vidéo inconnue : « ${o.video} ». Choix : ${Object.keys(VIDEOS).join(", ")}, toutes.`);
const videos = o.video === "toutes" ? Object.keys(VIDEOS) : [o.video];
// « toutes » = chaque fichier contenu/<langue>.json (vidéo 1) ou contenu/<langue>.confiance.json (vidéo 2)
const languesDe = (video) => {
  if (o.langue !== "toutes") return o.langue.split(",").map((l) => l.trim());
  const motif = new RegExp("^([a-z]{2,3})" + VIDEOS[video].suffixe.replace(".", "\\.") + "\\.json$");
  return readdirSync(join(ICI, "contenu")).map((f) => motif.exec(f)?.[1]).filter(Boolean).sort();
};

const navigateur = await chromium.launch().catch((e) =>
  arreter("Le navigateur n'a pas démarré. As-tu lancé « npx playwright install chromium » ?\n   " + e.message));
try {
  for (const video of videos) {
    for (const langue of languesDe(video)) await genererLangue(navigateur, o, video, langue);
  }
} finally {
  await navigateur.close();
}
