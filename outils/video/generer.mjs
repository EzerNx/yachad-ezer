#!/usr/bin/env node
// =====================================================================
//  Génère la vidéo de présentation de Yachad Ezer (format TikTok / statut).
//
//  Utilisation (depuis le dossier outils/video) :
//    node generer.mjs                      → vidéo en français
//    node generer.mjs --langue en          → en anglais (contenu/en.json)
//    node generer.mjs --langue toutes      → une vidéo par fichier de contenu
//    node generer.mjs --apercu             → 8 images en 10 secondes, pour vérifier
//    node generer.mjs --musique chant.mp3  → avec ta propre musique
//    node generer.mjs --sans-son           → sans aucun son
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
const IPS = 30;                     // images par seconde
const LARGEUR = 1080, HAUTEUR = 1920;

// ---------- Lire les options de la ligne de commande ----------
function options(argv) {
  const o = { langue: "fr", musique: null, sansSon: false, apercu: false, travailleurs: Math.min(4, Math.max(1, cpus().length)), sortie: join(ICI, "sortie") };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--langue") o.langue = argv[++i];
    else if (a === "--musique") o.musique = resolve(argv[++i]);
    else if (a === "--sans-son") o.sansSon = true;
    else if (a === "--apercu") o.apercu = true;
    else if (a === "--travailleurs") o.travailleurs = Math.max(1, Number(argv[++i]) || 1);
    else if (a === "--sortie") o.sortie = resolve(argv[++i]);
    else if (a === "--aide" || a === "-h") { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 12).join("\n")); process.exit(0); }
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
async function ouvrirScene(navigateur, contenu) {
  const page = await navigateur.newPage({ viewport: { width: LARGEUR, height: HAUTEUR }, deviceScaleFactor: 1 });
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  // Les textes sont donnés à la page AVANT qu'elle se charge
  await page.addInitScript((c) => { window.CONTENU = c; }, contenu);
  await page.goto(pathToFileURL(join(ICI, "scene.html")).href);
  const duree = await page.evaluate(() => window.pret).catch((e) => arreter("La scène n'a pas pu se préparer : " + e.message));
  if (erreurs.length) arreter("Erreur dans la scène : " + erreurs.join(" | "));
  return { page, duree };
}

// ---------- Rendre un morceau [t0, t1) en un fichier vidéo ----------
async function rendreMorceau(navigateur, contenu, t0, t1, fichier, progression) {
  const { page } = await ouvrirScene(navigateur, contenu);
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

// ---------- Une vidéo complète pour une langue ----------
async function genererLangue(navigateur, o, langue) {
  if (!/^[a-z]{2,3}$/.test(langue)) arreter(`Langue invalide : « ${langue} ». Exemples : fr, en, es, ou toutes.`);
  const fichierContenu = join(ICI, "contenu", langue + ".json");
  if (!existsSync(fichierContenu)) arreter(`Pas de textes pour « ${langue} » : crée contenu/${langue}.json (copie fr.json et traduis-le).`);
  let contenu;
  try { contenu = JSON.parse(readFileSync(fichierContenu, "utf8")); }
  catch (e) { arreter(`contenu/${langue}.json n'est pas un JSON valide : ${e.message}`); }

  mkdirSync(o.sortie, { recursive: true });

  // Aperçu : 8 images aux moments les plus chargés, assemblées en une planche
  if (o.apercu) {
    const { page } = await ouvrirScene(navigateur, contenu);
    const moments = [3.5, 8.5, 17.5, 25.5, 31.5, 38, 46, 51];
    const dossier = join(o.sortie, "apercu-" + langue);
    mkdirSync(dossier, { recursive: true });
    for (const [i, t] of moments.entries()) {
      await page.evaluate((t) => window.frame(t), t);
      await page.screenshot({ path: join(dossier, `image-${i + 1}.jpg`), type: "jpeg", quality: 85 });
    }
    await page.close();
    const planche = join(o.sortie, `apercu-${langue}.jpg`);
    await ffmpeg(["-i", join(dossier, "image-%d.jpg"), "-vf", "scale=360:-1,tile=4x2", "-frames:v", "1", planche]);
    console.log(`✔ Aperçu : ${planche}`);
    return;
  }

  const { page, duree } = await ouvrirScene(navigateur, contenu);
  await page.close();
  const total = Math.round(duree * IPS);
  const travail = join(o.sortie, ".travail-" + langue);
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
  await Promise.all(morceaux.map((m) => rendreMorceau(navigateur, contenu, m.t0, m.t1, m.fichier, progression)));
  process.stdout.write("\n");

  // Recoller les morceaux sans réencoder (concat + copie)
  const liste = join(travail, "liste.txt");
  writeFileSync(liste, morceaux.map((m) => `file '${basename(m.fichier)}'`).join("\n") + "\n");
  const muette = join(travail, "muette.mp4");
  await ffmpeg(["-f", "concat", "-safe", "0", "-i", liste, "-c", "copy", muette]);

  const finale = join(o.sortie, `yachad-ezer-${langue}.mp4`);
  if (o.sansSon) {
    await ffmpeg(["-i", muette, "-c", "copy", "-movflags", "+faststart", finale]);
  } else {
    const son = argsSon(o, duree);
    await ffmpeg(["-i", muette, ...son.entree, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
      "-af", son.filtre, "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", finale]);
  }
  rmSync(travail, { recursive: true, force: true });
  console.log(`✔ Vidéo prête : ${finale}`);
}

// ---------- Programme principal ----------
const o = options(process.argv.slice(2));
verifierFfmpeg();
const langues = o.langue === "toutes"
  ? readdirSync(join(ICI, "contenu")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""))
  : o.langue.split(",");

const navigateur = await chromium.launch().catch((e) =>
  arreter("Le navigateur n'a pas démarré. As-tu lancé « npx playwright install chromium » ?\n   " + e.message));
try {
  for (const langue of langues) await genererLangue(navigateur, o, langue.trim());
} finally {
  await navigateur.close();
}
