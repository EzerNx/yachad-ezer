// Test de bout en bout des fonctions « courriel-entrant » et « repondre-courriel »
// avec Supabase et Brevo simulés (aucun vrai envoi).
// Lancer : deno run --allow-env --allow-read --allow-net tests/courriels.test.ts
Deno.env.set("SUPABASE_URL", "https://faux.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "cle-service");
Deno.env.set("INBOUND_SECRET", "secret-entrant");
Deno.env.set("BREVO_API_KEY", "cle-brevo");
Deno.env.set("SENDER_EMAIL", "equipe@yachadezer.com");

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = (sub: string, aal: string) => `${b64({ alg: "HS256" })}.${b64({ sub, aal })}.sig`;
const ADMIN = "a1", RUTH = "b1";
const J_ADMIN = jwt(ADMIN, "aal2"), J_ADMIN1 = jwt(ADMIN, "aal1"), J_RUTH = jwt(RUTH, "aal2");
const profiles = [{ id: ADMIN, role: "admin", active: true }, { id: RUTH, role: "intercesseur", active: true }];

const courriels: Record<string, unknown>[] = [];
const reponses: Record<string, unknown>[] = [];
const envois: Record<string, unknown>[] = [];

globalThis.fetch = async (input: Request | URL | string, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(input, init);
  const u = new URL(req.url);
  const rep = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
  if (u.hostname === "api.brevo.com") { envois.push(await req.json()); return rep({ messageId: "m" }); }
  if (u.pathname === "/auth/v1/user") {
    const tok = req.headers.get("authorization")?.replace("Bearer ", "");
    const id = tok === J_ADMIN || tok === J_ADMIN1 ? ADMIN : tok === J_RUTH ? RUTH : null;
    return id ? rep({ id }) : rep({ msg: "bad jwt" }, 401);
  }
  if (u.pathname === "/rest/v1/profiles") return rep(profiles.find((p) => p.id === u.searchParams.get("id")?.replace("eq.", "")) ?? null);
  if (u.pathname === "/rest/v1/inbound_emails") {
    if (req.method === "POST") {
      const b = await req.json();
      if (b.message_id && courriels.some((c) => c.message_id === b.message_id)) return rep({ code: "23505", message: "duplicate key" }, 409);
      courriels.push({ id: "e" + (courriels.length + 1), status: "nouveau", ...b });
      return new Response(null, { status: 201 });
    }
    const id = u.searchParams.get("id")?.replace("eq.", "");
    const c = courriels.find((x) => x.id === id);
    if (req.method === "PATCH") { if (c) Object.assign(c, await req.json()); return new Response(null, { status: 204 }); }
    return rep(c ?? null);
  }
  if (u.pathname === "/rest/v1/inbound_replies") { reponses.push(await req.json()); return new Response(null, { status: 201 }); }
  throw new Error("appel inattendu : " + req.method + " " + req.url);
};

type H = (r: Request) => Promise<Response>;
let current: H;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: H) => { current = h; };
await import("../supabase/functions/courriel-entrant/index.ts");
const entrant = current!;
await import("../supabase/functions/repondre-courriel/index.ts");
const repondre = current!;

const poste = async (h: H, headers: Record<string, string>, body: unknown) => {
  const r = await h(new Request("https://f/x", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));
  return { status: r.status, ...(await r.json()) };
};
let ok = 0, ko = 0;
const verif = (c: boolean, m: string) => { console.log((c ? "PASS | " : "FAIL | ") + m); c ? ok++ : ko++; };

const mail = { mailbox: "contact", from_email: "Marie@Example.com", from_name: "Marie", subject: "Devenir intercesseur", body: "Bonjour, comment faire ?", message_id: "<abc@example.com>", refs: "<prev@example.com>", has_attachments: true };
verif((await poste(entrant, {}, mail)).status === 403, "courriel-entrant sans secret : refusé");
verif((await poste(entrant, { "x-inbound-secret": "mauvais" }, mail)).status === 403, "courriel-entrant avec un mauvais secret : refusé");
verif((await poste(entrant, { "x-inbound-secret": "secret-entrant" }, { ...mail, mailbox: "admin" })).status === 400, "une boîte inconnue : refusée");
const mauvais = await poste(entrant, { "x-inbound-secret": "autre-secret" }, mail);
verif(mauvais.status === 403 && /reçu 12 caractères, attendu 14/.test(mauvais.detail) && !JSON.stringify(mauvais).includes("secret-entrant"), "refus expliqué par les longueurs, jamais par la valeur");
Deno.env.set("INBOUND_SECRET", "secret-entrant\n");
const d0 = await poste(entrant, { "x-inbound-secret": " secret-entrant " }, { ...mail, message_id: "<espace@example.com>" });
verif(d0.ok, "un espace ou un retour à la ligne autour du secret ne bloque plus");
courriels.length = 0;
Deno.env.set("INBOUND_SECRET", "secret-entrant");
const d1 = await poste(entrant, { "x-inbound-secret": "secret-entrant" }, mail);
verif(d1.ok && courriels.length === 1 && courriels[0].from_email === "marie@example.com" && courriels[0].has_attachments === true, "le courriel est déposé (adresse en minuscules, pièce jointe signalée)");
const d2 = await poste(entrant, { "x-inbound-secret": "secret-entrant" }, mail);
verif(d2.ok && d2.duplicate && courriels.length === 1, "le même courriel livré deux fois n'est gardé qu'une fois");
await poste(entrant, { "x-inbound-secret": "secret-entrant" }, { mailbox: "equipe", from_email: "paul@example.com", subject: "RE: Réunion", body: "Oui", message_id: "<def@example.com>" });

const auth = (t: string) => ({ Authorization: "Bearer " + t });
verif((await poste(repondre, auth("faux"), { email_id: "e1", message: "Merci" })).status === 401, "répondre sans connexion : refusé");
verif((await poste(repondre, auth(J_RUTH), { email_id: "e1", message: "Merci" })).status === 403, "un intercesseur ne peut pas répondre");
const s1 = await poste(repondre, auth(J_ADMIN1), { email_id: "e1", message: "Merci" });
verif(s1.status === 403 && /double authentification/.test(s1.error), "l'admin sans son code à 6 chiffres : refusé");
verif(envois.length === 0, "aucun envoi tant que les contrôles échouent");

const r1 = await poste(repondre, auth(J_ADMIN), { email_id: "e1", message: "Bonjour Marie, voici comment faire." });
const e = envois[0] as { sender: { email: string }; to: { email: string }[]; subject: string; headers: Record<string, string>; textContent: string };
verif(r1.ok && e.sender.email === "contact@yachadezer.com", "la réponse part DE contact@yachadezer.com");
verif(e.to[0].email === "marie@example.com", "la réponse va à l'expéditeur lu dans la base");
verif(e.subject === "Re: Devenir intercesseur", "le sujet devient « Re: … »");
verif(e.headers["In-Reply-To"] === "<abc@example.com>" && e.headers["References"] === "<prev@example.com> <abc@example.com>", "la réponse est rattachée à la conversation (In-Reply-To, References)");
verif(reponses.length === 1 && reponses[0].sent_by === ADMIN && courriels[0].status === "repondu", "la réponse est gardée et le courriel passe à « répondu »");

const r2 = await poste(repondre, auth(J_ADMIN), { email_id: "e2", message: "Parfait, à mardi." });
const e2 = envois[1] as { sender: { email: string }; subject: string };
verif(r2.ok && e2.sender.email === "equipe@yachadezer.com" && e2.subject === "RE: Réunion", "un courriel reçu sur equipe@ : réponse depuis equipe@, sans « Re: Re: »");
courriels[1].status = "pourriel";
verif((await poste(repondre, auth(J_ADMIN), { email_id: "e2", message: "test" })).status === 400 && envois.length === 2, "on ne répond pas à un pourriel");

console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`);
if (ko) Deno.exit(1);
