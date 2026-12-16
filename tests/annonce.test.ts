// Test de bout en bout de la fonction « annonce » avec Supabase et Brevo simulés (aucun vrai envoi).
// Lancer : deno run --allow-env --allow-read --allow-net tests/annonce.test.ts
Deno.env.set("SUPABASE_URL", "https://faux.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "cle-service");
Deno.env.set("WEBHOOK_SECRET", "secret-test");
Deno.env.set("BREVO_API_KEY", "cle-brevo");
Deno.env.set("SENDER_EMAIL", "equipe@yachadezer.com");

const ADMIN = "a1", RUTH = "b1", SAM = "c1", REFUSE = "d1", NONCONF = "e1";
// Jetons de connexion au format JWT (le contenu est lu par la fonction après vérification par getUser)
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = (sub: string, aal: string) => `${b64({ alg: "HS256" })}.${b64({ sub, aal })}.sig`;
const JETON_ADMIN = jwt(ADMIN, "aal2"), JETON_ADMIN_AAL1 = jwt(ADMIN, "aal1"), JETON_RUTH = jwt(RUTH, "aal2");
const users = [
  { id: ADMIN, email: "admin@exemple.ca", email_confirmed_at: "x" },
  { id: RUTH, email: "Ruth@Exemple.ca", email_confirmed_at: "x" },
  { id: SAM, email: "sam@exemple.ca", email_confirmed_at: "x" },
  { id: REFUSE, email: "refuse@exemple.ca", email_confirmed_at: "x" },
  { id: NONCONF, email: "pasconfirme@exemple.ca", email_confirmed_at: null },
];
const profiles = [
  { id: ADMIN, role: "admin", active: true, languages: ["fr"] },
  { id: RUTH, role: "intercesseur", active: true, languages: ["ln", "es"] },
  { id: SAM, role: "candidat", active: false, languages: ["ht"] },
  { id: REFUSE, role: "refuse", active: false, languages: ["fr"] },
  { id: NONCONF, role: "intercesseur", active: true, languages: ["en"] },
];
// Ce que renvoie la requête des demandes (le filtre ouvert / wants_contact / non expiré est fait par la base)
const demandes = [
  { lang: "pt", private: [{ contact_method: "courriel", contact_value: "maria@exemple.br" }] },
  { lang: "fr", private: [{ contact_method: "telephone", contact_value: "+1 514 555 0000" }] },
  { lang: "en", private: [{ contact_method: "courriel", contact_value: "ruth@exemple.ca" }] },   // aussi intercesseur
  { lang: "ko", private: [] },
];
const journal: { email_hash: string }[] = [];
const envois: { to: string; subject: string; text: string }[] = [];
let brevoQuota = Infinity;
const requetesDemandes: string[] = [];

const vraiFetch = globalThis.fetch;
globalThis.fetch = async (input: Request | URL | string, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(input, init);
  const u = new URL(req.url);
  const rep = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
  if (u.hostname === "api.brevo.com") {
    if (brevoQuota-- <= 0) return rep({ message: "daily limit reached" }, 400);
    const b = await req.json(); envois.push({ to: b.to[0].email, subject: b.subject, text: b.textContent }); return rep({ messageId: "m" });
  }
  if (u.pathname === "/auth/v1/user") {
    const tok = req.headers.get("authorization")?.replace("Bearer ", "");
    const id = tok === JETON_ADMIN || tok === JETON_ADMIN_AAL1 ? ADMIN : tok === JETON_RUTH ? RUTH : null;
    return id ? rep(users.find((x) => x.id === id)) : rep({ msg: "bad jwt" }, 401);
  }
  if (u.pathname === "/auth/v1/admin/users") return rep({ users, aud: "authenticated" });
  if (u.pathname === "/rest/v1/profiles") {
    const id = u.searchParams.get("id")?.replace("eq.", "");
    if (id) return rep(profiles.filter((p) => p.id === id)[0] ?? null);
    const roles = (u.searchParams.get("role") ?? "").replace(/^in\.\(|\)$/g, "").split(",").map((s) => s.replace(/"/g, ""));
    return rep(profiles.filter((p) => roles.includes(p.role)));
  }
  if (u.pathname === "/rest/v1/prayer_requests") { requetesDemandes.push(u.search); return rep(demandes); }
  if (u.pathname === "/rest/v1/announcement_sends") {
    if (req.method === "GET") return rep(journal);
    const b = await req.json(); journal.push(b); return new Response(null, { status: 201 });
  }
  throw new Error("appel inattendu : " + req.url);
};

let handler: (r: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: typeof handler) => { handler = h; };
await import("../supabase/functions/annonce/index.ts");

const appel = async (tok: string, body: unknown) => {
  const r = await handler(new Request("https://f/annonce", { method: "POST", headers: { Authorization: "Bearer " + tok, "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
let ok = 0, ko = 0;
const verif = (c: boolean, m: string) => { console.log((c ? "PASS | " : "FAIL | ") + m); c ? ok++ : ko++; };

verif((await appel(JETON_RUTH, { mode: "apercu" })).status === 403, "un intercesseur ne peut pas utiliser la fonction");
verif((await appel("faux", { mode: "apercu" })).status === 401, "sans connexion : refusé");
const sansCode = await appel(JETON_ADMIN_AAL1, { mode: "apercu" });
verif(sansCode.status === 403 && /double authentification/.test(sansCode.error), "admin connecté avec le mot de passe seul (aal1) : refusé");
const ap = await appel(JETON_ADMIN, { mode: "apercu" });
verif(ap.ok && ap.equipe === 2 && ap.demandeurs === 1, `aperçu : 2 équipe (Ruth, Samuel) et 1 demandeur (Maria) — reçu ${ap.equipe}/${ap.demandeurs}`);
verif(!JSON.stringify(ap).includes("@"), "l'aperçu ne renvoie aucune adresse au navigateur");
verif(JSON.stringify(ap.langues) === JSON.stringify({ es: 1, ht: 1, pt: 1 }), "langues : Ruth en espagnol (« ln » non géré), Samuel en créole, Maria en portugais");
verif(requetesDemandes[0].includes("status=neq.fermee") && requetesDemandes[0].includes("wants_contact=eq.true") && requetesDemandes[0].includes("expires_at=gt."), "demandeurs : seulement demandes ouvertes, non expirées, avec réponse souhaitée");
verif(envois.length === 0, "l'aperçu n'envoie rien");

const es = await appel(JETON_ADMIN, { mode: "essai" });
verif(es.ok && envois.length === 2 && envois.every((e) => e.to === "admin@exemple.ca"), "essai : 2 courriels, seulement à l'admin");
envois.length = 0;

verif((await appel(JETON_ADMIN, { mode: "envoi" })).status === 400 && envois.length === 0, "envoi sans la confirmation ENVOYER : refusé");
brevoQuota = 2;
const e1 = await appel(JETON_ADMIN, { mode: "envoi", confirmation: "ENVOYER" });
verif(!e1.ok && envois.length === 2 && journal.length === 2, "limite Brevo atteinte : arrêt propre après 2 envois notés au journal");
brevoQuota = Infinity;
const e2 = await appel(JETON_ADMIN, { mode: "envoi", confirmation: "ENVOYER" });
verif(e2.ok && e2.envoyes === 1 && e2.restants === 0 && envois.length === 3, "reprise : seulement la personne restante");
const e3 = await appel(JETON_ADMIN, { mode: "envoi", confirmation: "ENVOYER" });
verif(e3.ok && e3.envoyes === 0 && envois.length === 3, "relancer après la fin : personne ne reçoit deux fois");
const dest = envois.map((e) => e.to.toLowerCase()).sort();
verif(JSON.stringify(dest) === JSON.stringify(["maria@exemple.br", "ruth@exemple.ca", "sam@exemple.ca"]), "destinataires exacts : ni l'admin, ni le refusé, ni le compte non confirmé, ni le téléphone");
const ruth = envois.find((e) => e.to.toLowerCase() === "ruth@exemple.ca")!;
verif(ruth.subject.startsWith("Yachad Ezer tiene") && ruth.text.includes("inicia sesión"), "Ruth (intercesseur et demandeur) reçoit une seule fois, la version équipe, en espagnol");
const maria = envois.find((e) => e.to === "maria@exemple.br")!;
verif(maria.text.includes("link de acompanhamento") && !maria.text.includes("senha)") , "Maria reçoit la version demandeur en portugais");
verif(envois.every((e) => e.text.includes("equipe@yachadezer.com") && e.text.includes("contact@yachadezer.com") && e.text.includes("https://yachadezer.com")), "chaque courriel donne le site et les deux adresses officielles");
verif(journal.every((j) => /^[0-9a-f]{64}$/.test(j.email_hash) && !JSON.stringify(j).includes("@")), "le journal ne contient que des empreintes, aucune adresse");
console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`);
globalThis.fetch = vraiFetch;
if (ko) Deno.exit(1);
