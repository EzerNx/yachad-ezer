// Test de la fonction « envoyer-courriel » avec Supabase et Brevo simulés (aucun vrai envoi).
// Lancer : deno run --allow-env --allow-read --allow-net tests/envoyer-courriel.test.ts
Deno.env.set("SUPABASE_URL", "https://faux.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "cle-service");
Deno.env.set("BREVO_API_KEY", "cle-brevo");
Deno.env.set("SENDER_EMAIL", "equipe@yachadezer.com");

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = (sub: string, aal: string) => `${b64({ alg: "HS256" })}.${b64({ sub, aal })}.sig`;
const J_ADMIN = jwt("a1", "aal2"), J_ADMIN1 = jwt("a1", "aal1"), J_RUTH = jwt("b1", "aal2");
const profiles = [{ id: "a1", role: "admin", active: true }, { id: "b1", role: "intercesseur", active: true }];
const envois: Record<string, unknown>[] = [];
const traces: Record<string, unknown>[] = [];

globalThis.fetch = async (input: Request | URL | string, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(input, init);
  const u = new URL(req.url);
  const rep = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
  if (u.hostname === "api.brevo.com") { envois.push(await req.json()); return rep({ messageId: "m" }); }
  if (u.pathname === "/auth/v1/user") {
    const tok = req.headers.get("authorization")?.replace("Bearer ", "");
    const id = tok === J_ADMIN || tok === J_ADMIN1 ? "a1" : tok === J_RUTH ? "b1" : null;
    return id ? rep({ id }) : rep({ msg: "bad jwt" }, 401);
  }
  if (u.pathname === "/rest/v1/profiles") return rep(profiles.find((p) => p.id === u.searchParams.get("id")?.replace("eq.", "")) ?? null);
  if (u.pathname === "/rest/v1/outbound_emails") { traces.push(await req.json()); return new Response(null, { status: 201 }); }
  throw new Error("appel inattendu : " + req.method + " " + req.url);
};

type H = (r: Request) => Promise<Response>;
let handler: H = async () => new Response();
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: H) => { handler = h; };
const { cleanAddress } = await import("../supabase/functions/envoyer-courriel/index.ts");

const poste = async (tok: string | null, body: unknown) => {
  const r = await handler(new Request("https://f/x", { method: "POST", headers: { "content-type": "application/json", ...(tok ? { Authorization: "Bearer " + tok } : {}) }, body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
let ok = 0, ko = 0;
const verif = (c: boolean, m: string) => { console.log((c ? "PASS | " : "FAIL | ") + m); c ? ok++ : ko++; };
const bon = { mailbox: "contact", to: " Marie@Example.com ", subject: "Suite à votre demande", message: "Bonjour Marie, nous avons bien prié pour vous." };

verif(cleanAddress("a@b.co") === "a@b.co" && cleanAddress("a@b") === null && cleanAddress("a@b.com, c@d.com") === null && cleanAddress("a b@c.com") === null,
  "une seule adresse valide est acceptée (pas de liste, pas d'espace)");
verif((await poste(null, bon)).status === 401, "sans connexion : refusé");
verif((await poste(J_RUTH, bon)).status === 403, "un intercesseur ne peut pas envoyer");
verif((await poste(J_ADMIN1, bon)).status === 403, "l'admin sans son code à 6 chiffres : refusé");
verif((await poste(J_ADMIN, { ...bon, mailbox: "admin" })).status === 400, "une adresse d'envoi inconnue : refusée");
verif((await poste(J_ADMIN, { ...bon, to: "pas-une-adresse" })).status === 400, "une adresse de destinataire invalide : refusée");
verif((await poste(J_ADMIN, { ...bon, to: "contact@yachadezer.com" })).status === 400, "écrire à une adresse du site : refusé (pas de boucle)");
verif((await poste(J_ADMIN, { ...bon, subject: "  " })).status === 400, "sans sujet : refusé");
verif(envois.length === 0, "aucun courriel n'est parti pendant les refus");

const r = await poste(J_ADMIN, bon);
const e = envois[0] as { sender: { email: string }; to: { email: string }[]; subject: string };
verif(r.ok && r.from === "contact@yachadezer.com" && e.sender.email === "contact@yachadezer.com", "le courriel part de contact@yachadezer.com");
verif(e.to[0].email === "marie@example.com" && e.subject === "Suite à votre demande", "au bon destinataire (en minuscules), avec le bon sujet");
verif(traces.length === 1 && traces[0].to_email === "marie@example.com" && traces[0].sent_by === "a1", "une trace est gardée, avec l'admin qui a envoyé");
const r2 = await poste(J_ADMIN, { ...bon, mailbox: "equipe" });
verif(r2.ok && (envois[1] as { sender: { email: string } }).sender.email === "equipe@yachadezer.com", "on peut aussi envoyer depuis equipe@yachadezer.com");

// --- Pièces jointes ---
const fic = (n: number) => btoa("x".repeat(n));            // fichier de n octets
const pdf = { name: "C:\\Documents\\lettre.pdf", content: fic(3000) };
verif((await poste(J_ADMIN, { ...bon, attachments: [{ name: "virus.exe", content: fic(30) }] })).status === 400, "un programme (.exe) est refusé");
verif((await poste(J_ADMIN, { ...bon, attachments: [{ name: "a.pdf", content: fic(30) }, { name: "b.pdf", content: fic(30) }, { name: "c.pdf", content: fic(30) }, { name: "d.pdf", content: fic(30) }] })).status === 400, "plus de 3 pièces jointes : refusé");
verif((await poste(J_ADMIN, { ...bon, attachments: [{ name: "gros.pdf", content: btoa("x".repeat(4 * 1024 * 1024 + 3)) }] })).status === 400, "un fichier de plus de 4 Mo est refusé");
verif((await poste(J_ADMIN, { ...bon, attachments: [{ name: "a.pdf", content: btoa("x".repeat(3 * 1024 * 1024)) }, { name: "b.pdf", content: btoa("x".repeat(3 * 1024 * 1024)) }] })).status === 400, "plus de 5 Mo en tout : refusé");
verif((await poste(J_ADMIN, { ...bon, attachments: [{ name: "lettre.pdf", content: "pas du base64 !" }] })).status === 400, "un contenu illisible est refusé");
const avant = envois.length;
const r3 = await poste(J_ADMIN, { ...bon, attachments: [pdf, { name: "photo.JPG", content: fic(600) }] });
const e3 = envois[avant] as { attachment?: { name: string; content: string }[] };
verif(r3.ok && e3.attachment?.length === 2 && e3.attachment[0].name === "lettre.pdf" && e3.attachment[0].content === pdf.content,
  "deux pièces jointes partent avec le courriel (nom nettoyé du chemin, contenu intact)");
const t3 = traces.at(-1) as { attachment_names?: string[] };
verif(JSON.stringify(t3.attachment_names) === JSON.stringify(["lettre.pdf", "photo.JPG"]), "la trace garde seulement les noms des fichiers, pas leur contenu");
verif(!("attachment" in (envois[0] as object)), "un courriel sans pièce jointe n'en porte pas");

console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`);
if (ko) Deno.exit(1);
