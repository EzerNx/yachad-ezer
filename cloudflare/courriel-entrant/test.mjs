// Test du Worker avec un faux courriel, un faux Supabase et un faux Gmail.
// Lancer : npm test (dans ce dossier, après npm ci)
import worker, { mailboxOf, htmlToText } from "./src/index.js";

let ok = 0, ko = 0;
const verif = (c, m) => { console.log((c ? "PASS | " : "FAIL | ") + m); c ? ok++ : ko++; };

const brut = (extra = null) => [
  "From: Marie Tremblay <marie@example.com>",
  "To: contact@yachadezer.com",
  "Subject: =?UTF-8?Q?Pri=C3=A8re_pour_ma_famille?=",
  "Message-ID: <abc123@example.com>",
  "In-Reply-To: <prev@example.com>",
  extra,
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="B"',
  "",
  "--B",
  "Content-Type: text/html; charset=utf-8",
  "",
  "<p>Bonjour,<br>pouvez-vous <b>prier</b> pour nous&nbsp;?</p><script>alert(1)</script>",
  "--B",
  'Content-Type: application/pdf; name="lettre.pdf"',
  "Content-Disposition: attachment; filename=\"lettre.pdf\"",
  "Content-Transfer-Encoding: base64",
  "",
  "JVBERi0xLjQK",
  "--B--",
  "",
].filter((l) => l !== null).join("\r\n");

const faux = (to, raw) => {
  const m = { to, from: "bounce@example.com", rawSize: raw.length, raw: new Response(raw).body,
    headers: new Headers({ subject: "x" }), forwarded: [], rejected: null };
  m.forward = async (a) => { m.forwarded.push(a); };
  m.setReject = (r) => { m.rejected = r; };
  return m;
};
const env = { FORWARD_TO: "projet@gmail.example", INBOUND_SECRET: "s3cret", SUPABASE_FUNCTION_URL: "https://faux.supabase.co/functions/v1/courriel-entrant" };

let appels = [];
let reponseSupabase = 200;
globalThis.fetch = async (url, init) => { appels.push({ url, init }); return new Response("{}", { status: reponseSupabase }); };

verif(mailboxOf("Contact@YachadEzer.com") === "contact" && mailboxOf("equipe+test@yachadezer.com") === "equipe" && mailboxOf("admin@yachadezer.com") === null, "seules contact@ et equipe@ sont reconnues");
verif(!htmlToText("<p>a</p><script>x()</script>").includes("x()"), "le HTML est réduit en texte, sans script");

const m1 = faux("contact@yachadezer.com", brut());
await worker.email(m1, env);
const p = JSON.parse(appels[0].init.body);
verif(m1.forwarded[0] === "projet@gmail.example", "une copie part vers Gmail");
verif(appels[0].init.headers["x-inbound-secret"] === "s3cret", "le dépôt porte le secret");
verif(p.mailbox === "contact" && p.from_email === "marie@example.com" && p.from_name === "Marie Tremblay", "expéditeur et boîte lus correctement");
verif(p.subject === "Prière pour ma famille", "sujet encodé décodé (accents)");
verif(p.body.includes("pouvez-vous prier pour nous") && !p.body.includes("<") && !p.body.includes("alert"), "texte sans HTML ni script");
verif(p.message_id === "<abc123@example.com>" && p.refs.includes("<prev@example.com>"), "identifiants de conversation gardés");
verif(p.has_attachments === true && !JSON.stringify(p).includes("JVBERi0"), "pièce jointe signalée, jamais envoyée à la base");

appels = [];
const m2 = faux("contact@yachadezer.com", brut("Reply-To: Marie Perso <marie.perso@example.com>"));
await worker.email(m2, env);
verif(JSON.parse(appels[0].init.body).from_email === "marie.perso@example.com", "Reply-To respecté : la réponse ira à l'adresse demandée");

appels = []; reponseSupabase = 500;
const m3 = faux("equipe@yachadezer.com", brut());
const err = console.error; console.error = () => {};
await worker.email(m3, env);
console.error = err;
verif(m3.forwarded.length === 1, "Supabase en panne : la copie Gmail part quand même");

appels = []; reponseSupabase = 200;
const m5 = faux("contact@yachadezer.com", brut());
m5.forward = async () => { throw new Error("destination address is invalid: Missing domain or user"); };
console.error = () => {};
await worker.email(m5, env);
console.error = err;
verif(appels.length === 1 && !m5.rejected, "FORWARD_TO mal réglé : le courriel est quand même déposé dans le portail");

appels = []; reponseSupabase = 500;
const m6 = faux("contact@yachadezer.com", brut());
m6.forward = async () => { throw new Error("invalide"); };
console.error = () => {};
await worker.email(m6, env);
console.error = err;
verif(!!m6.rejected, "copie ET dépôt impossibles : le courriel est refusé (l'expéditeur est prévenu)");

const m4 = faux("inconnu@yachadezer.com", brut());
appels = [];
await worker.email(m4, env);
verif(m4.rejected && m4.forwarded.length === 0 && appels.length === 0, "une adresse inconnue est refusée, rien n'est fait suivre");

console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`);
if (ko) process.exit(1);
