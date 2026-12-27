import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { challengeOf, token } from "../src/common/crypto.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { start } from "./start.js";

const data = mkdtempSync(join(tmpdir(), "zendaya-api-"));
let server: Awaited<ReturnType<typeof start>>;
let base = "";
before(async () => {
  writeFileSync(join(data, "catalogue.json"), JSON.stringify({ addons: [{ id: "essai", name: "Essai" }] }));
  writeFileSync(join(data, "essai.zip"), "zip");
  server = await start({ shopDir: data });
  base = `${server.url}/api/browser`;
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

type Any = any;
async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(base + path, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
const form = (fields: Record<string, string>, ip = "1.1.1.1") =>
  fetch(`${base}/auth/authorize`, { method: "POST", redirect: "manual", body: new URLSearchParams(fields), headers: { "x-real-ip": ip } });

async function enter(mode: "creer" | "entrer", email: string, password: string, ip?: string) {
  const [verifier, state] = [token(), token()];
  const response = await form({ step: mode === "creer" ? "creer" : "motdepasse", name: "Awa", email, password, again: password, terms: "1", challenge: challengeOf(verifier), state, device: "PC d'Awa" }, ip);
  if (response.status !== 303) return { status: response.status, text: await response.text() };
  const done = new URL(response.headers.get("location")!, base);
  assert.equal(done.searchParams.get("state"), state);
  return { status: 303, code: done.searchParams.get("code")!, verifier };
}
async function connect(mode: "creer" | "entrer", email: string, password: string): Promise<Any> {
  const { code, verifier } = await enter(mode, email, password);
  return (await call("POST", "/auth/token", { code, verifier })).body;
}

test("un code ne sert qu'une fois, et seulement à qui l'a demandé", async () => {
  const stolen = await enter("creer", "Awa@Exemple.com", "un bon secret");
  assert.equal((await call("POST", "/auth/token", { code: stolen.code, verifier: token() })).status, 400);
  assert.equal((await call("POST", "/auth/token", { code: stolen.code, verifier: stolen.verifier })).status, 400);
  const session = await connect("entrer", "awa@exemple.com", "un bon secret");
  assert.equal(session.account.email, "awa@exemple.com");
  assert.equal(session.account.password, undefined);
  assert.equal((await call("GET", "/account", undefined, session.access)).body.name, "Awa");
  assert.equal((await call("GET", "/account")).status, 401);
  assert.equal((await call("PUT", "/account/bio", { bio: "Awa" })).status, 401);
  assert.equal((await call("PUT", "/account/bio", { bio: "x".repeat(1001) }, session.access)).status, 400);
  assert.equal((await call("PUT", "/account/bio", { bio: " Awa " }, session.access)).body.bio, "Awa");
  assert.equal((await call("GET", "/account", undefined, session.access)).body.bio, "Awa");
  assert.equal((await call("PUT", "/account/bio", { bio: "" }, session.access)).body.bio, "");
});

test("le formulaire refuse et échappe ce qu'on lui donne", async () => {
  assert.equal((await enter("creer", "awa@exemple.com", "un autre secret")).status, 409);
  assert.equal((await enter("creer", "b@exemple.com", "court")).status, 400);
  assert.equal((await enter("entrer", "awa@exemple.com", "faux secret !")).status, 401);
  const page = await fetch(`${base}/auth/authorize?challenge=${"a".repeat(43)}&state=${"b".repeat(30)}&device=%3Cscript%3E`);
  const text = await page.text();
  assert.ok(!text.includes("sur <script>") && text.includes("&#60;script&#62;"));
  assert.match(page.headers.get("content-security-policy")!, /frame-ancestors 'none'/);
  assert.equal((await fetch(`${base}/auth/authorize?challenge=x&state=y`)).status, 400);
});

test("trop d'essais ferment la porte", async () => {
  await connect("creer", "cible@exemple.com", "un bon secret");
  for (let n = 0; n < 8; n++) assert.equal((await enter("entrer", "cible@exemple.com", "au hasard", `9.9.9.${n}`)).status, 401);
  assert.equal((await enter("entrer", "cible@exemple.com", "un bon secret", "9.9.9.99")).status, 429);
});

test("les jetons tournent, et un vieux jeton coupe la session", async () => {
  const first = await connect("creer", "tour@exemple.com", "un bon secret");
  const second = (await call("POST", "/auth/refresh", { refresh: first.refresh })).body;
  assert.equal((await call("GET", "/account", undefined, first.access)).status, 401);
  // La réponse s'est perdue : juste après, l'ancien sert encore.
  const third = (await call("POST", "/auth/refresh", { refresh: first.refresh })).body;
  assert.equal((await call("GET", "/account", undefined, third.access)).status, 200);
  assert.equal((await call("POST", "/auth/refresh", { refresh: second.refresh })).status, 401);
  // Le nouveau a servi : l'ancien, copié, coupe tout.
  const thief = await connect("entrer", "tour@exemple.com", "un bon secret");
  const next = (await call("POST", "/auth/refresh", { refresh: thief.refresh })).body;
  await call("GET", "/account", undefined, next.access);
  assert.equal((await call("POST", "/auth/refresh", { refresh: thief.refresh })).status, 401);
  assert.equal((await call("GET", "/account", undefined, next.access)).status, 401);
  await call("POST", "/auth/logout", {}, third.access);
  assert.equal((await call("POST", "/auth/refresh", { refresh: third.refresh })).status, 401);
});

test("changer de mot de passe déconnecte les autres PC", async () => {
  const one = await connect("creer", "mdp@exemple.com", "un bon secret");
  const two = await connect("entrer", "mdp@exemple.com", "un bon secret");
  assert.equal((await call("GET", "/account/sessions", undefined, one.access)).body.sessions.length, 2);
  assert.equal((await call("POST", "/account/password", { old: "faux", new: "un meilleur secret" }, one.access)).status, 403);
  assert.equal((await call("POST", "/account/password", { old: "un bon secret", new: "un meilleur secret" }, one.access)).status, 200);
  assert.equal((await call("GET", "/account", undefined, two.access)).status, 401);
  assert.equal((await enter("entrer", "mdp@exemple.com", "un bon secret")).status, 401);
  assert.equal((await call("PUT", "/account/avatar", { picture: "data:image/svg+xml;base64,AAAA" }, one.access)).status, 400);
  assert.equal((await call("PUT", "/account/avatar", { picture: "data:image/png;base64,AAAA" }, one.access)).body.avatar, "data:image/png;base64,AAAA");
});

test("chacun ne voit que ses PC et ses sauvegardes, chiffrés dans la base", async () => {
  const mine = await connect("creer", "synchro@exemple.com", "un bon secret");
  const other = await connect("creer", "curieux@exemple.com", "un bon secret");
  const content = { favorites: [{ url: "https://tres-reconnaissable.example/" }] };
  for (let n = 0; n < 2; n++)
    assert.equal((await call("PUT", "/sync/0123456789ab", { name: "Bureau", content }, mine.access)).status, 200);
  const seen = (await call("GET", "/sync?device=ffffffffffff", undefined, mine.access)).body;
  assert.deepEqual(seen.devices[0].content, content);
  assert.equal((await call("GET", `/sync?device=ffffffffffff&tag=${seen.tag}`, undefined, mine.access)).body.devices, null);
  assert.equal((await call("GET", "/sync?device=0123456789ab", undefined, mine.access)).body.devices.length, 0);
  const { backups } = (await call("GET", "/backups", undefined, mine.access)).body;
  assert.equal(backups.length, 1);
  assert.deepEqual((await call("GET", `/backups/${backups[0].id}`, undefined, mine.access)).body.content, content);
  assert.equal((await call("GET", `/backups/${backups[0].id}`, undefined, other.access)).status, 404);
  assert.equal((await call("GET", "/sync", undefined, other.access)).body.devices.length, 0);
  const prisma = server.app.get(PrismaService);
  for (const { content } of [...await prisma.device.findMany(), ...await prisma.backup.findMany()])
    assert.ok(!Buffer.from(content).includes("tres-reconnaissable"));
  assert.equal((await call("POST", "/account/delete", { password: "un bon secret" }, mine.access)).status, 200);
  assert.equal((await call("GET", "/sync", undefined, mine.access)).status, 401);
});

test("la boutique est publique et ne sort pas de son dossier", async () => {
  assert.equal((await call("GET", "/shop/addons")).body.addons[0].id, "essai");
  assert.equal(await (await fetch(`${base}/shop/addons/essai`)).text(), "zip");
  assert.equal((await call("GET", "/shop/addons/zendaya")).status, 404);
  assert.equal((await call("GET", "/shop/addons/..%2Fzendaya.db")).status, 404);
  assert.equal((await call("DELETE", "/shop/addons")).status, 404);
});

test("sans service d'e-mail, rien ne fait semblant de partir", async () => {
  const read = async (path: string, init?: RequestInit) => fetch(`${server.url}/api/browser/auth/${path}`, init);
  assert.deepEqual(await (await read("options")).json(), { mail: false });
  const answer = await read("forgot", { method: "POST", headers: { "content-type": "application/json" }, body: '{"email":"awa@exemple.com"}' });
  assert.equal(answer.status, 503);
});
