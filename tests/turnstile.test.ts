// Test de la fonction « verifier-humain » avec Cloudflare et Supabase simulés.
// Lancer : deno run --allow-env --allow-read --allow-net tests/turnstile.test.ts
Deno.env.set("SUPABASE_URL", "https://faux.supabase.co");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "cle-service");

const deposes: string[] = [];
let reponseCloudflare: Record<string, unknown> = {};
let secretRecu = "";

globalThis.fetch = async (input: Request | URL | string, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("https://challenges.cloudflare.com/")) {
    secretRecu = String((init?.body as FormData).get("secret"));
    return new Response(JSON.stringify(reponseCloudflare), { headers: { "content-type": "application/json" } });
  }
  if (url.includes("/rest/v1/rpc/issue_human_pass")) {
    const body = typeof input === "string" || input instanceof URL ? String(init?.body) : await input.text();
    deposes.push(JSON.parse(body).p_hash);
    return new Response(null, { status: 204 });
  }
  throw new Error("Appel réseau inattendu : " + url);
};

let handler: (r: Request) => Promise<Response> = async () => new Response();
// @ts-ignore : on capture le gestionnaire au lieu d'ouvrir un vrai port
Deno.serve = (h: (r: Request) => Promise<Response>) => { handler = h; return {} as Deno.HttpServer; };
const { acceptVerdict } = await import("../supabase/functions/verifier-humain/index.ts");

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; console.log((c ? "PASS | " : "FAIL | ") + m); };
const call = (body: unknown) => handler(new Request("https://f/verifier-humain", { method: "POST", body: JSON.stringify(body) }));

ok(acceptVerdict({ success: true, hostname: "yachadezer.com" }), "Cloudflare dit oui pour yachadezer.com : accepté");
ok(!acceptVerdict({ success: false, hostname: "yachadezer.com" }), "Cloudflare dit non : refusé");
ok(!acceptVerdict({ success: true, hostname: "site-pirate.com" }), "Jeton obtenu sur un autre site : refusé");
ok(!acceptVerdict({}), "Réponse vide : refusée");

Deno.env.delete("TURNSTILE_SECRET");
ok((await call({ token: "x".repeat(40) })).status === 503, "Sans clé secrète : la fonction le dit (503) et ne rend rien");

Deno.env.set("TURNSTILE_SECRET", "  cle-secrete-test \n");
ok((await call({ token: "court" })).status === 400, "Jeton trop court : refusé sans appeler Cloudflare");

reponseCloudflare = { success: false, "error-codes": ["invalid-input-response"] };
let r = await call({ token: "x".repeat(40) });
ok(r.status === 403 && deposes.length === 0, "Cloudflare refuse : pas de laissez-passer");
ok(secretRecu === "cle-secrete-test", "La clé secrète est envoyée sans espaces ni retour à la ligne");

reponseCloudflare = { success: true, hostname: "yachadezer.com" };
r = await call({ token: "x".repeat(40) });
const data = await r.json();
ok(r.status === 200 && /^[0-9a-f]{64}$/.test(data.pass), "Cloudflare accepte : un laissez-passer est rendu");
const empreinte = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data.pass)))]
  .map((b) => b.toString(16).padStart(2, "0")).join("");
ok(deposes.length === 1 && deposes[0] === empreinte && deposes[0] !== data.pass,
  "La base reçoit seulement l'empreinte du laissez-passer, jamais le laissez-passer lui-même");

const r2 = await (await call({ token: "x".repeat(40) })).json();
ok(r2.pass !== data.pass, "Chaque laissez-passer est différent");
ok((await handler(new Request("https://f/verifier-humain", { method: "OPTIONS" }))).headers.get("Access-Control-Allow-Origin") === "https://yachadezer.com",
  "Seul le site yachadezer.com peut appeler la fonction depuis un navigateur");

console.log(`\nRésultat : ${pass} réussis, ${fail} échoués`);
if (fail) Deno.exit(1);
