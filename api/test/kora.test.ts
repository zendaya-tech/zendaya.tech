import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { challengeOf, token } from "../src/common/crypto.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { start } from "./start.js";

type Any = any;
const PASSWORD = "un bon secret";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0";
const data = mkdtempSync(join(tmpdir(), "zendaya-kora-"));
let server: Awaited<ReturnType<typeof start>>;
let db: PrismaService;
let boss = "";
before(async () => {
  server = await start({ shopDir: data, owners: [1] });
  db = server.app.get(PrismaService);
  await signUp("boss");
  boss = (await call("POST", "/admin/auth/sign-in", { email: "boss@exemple.com", password: PASSWORD })).body.access;
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(`${server.url}/api${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
const signUp = async (name: string): Promise<string> =>
  (await call("POST", "/browser/auth/sign-up", { name, email: `${name}@exemple.com`, password: PASSWORD, terms: true })).body.access;
const form = (fields: Record<string, string>, cookie = "") => fetch(`${server.url}/api/browser/auth/authorize`, {
  method: "POST", redirect: "manual", body: new URLSearchParams(fields), headers: { "x-real-ip": "2.2.2.2", "user-agent": WINDOWS, ...(cookie ? { cookie } : {}) },
});
const got = (body: Record<string, string>, ip: string, more: Record<string, string> = {}) => fetch(`${server.url}/api/kora/downloads`, {
  method: "POST", body: new URLSearchParams(body), headers: { "x-real-ip": ip, "user-agent": WINDOWS, ...more },
});

test("un compte se crée en trois écrans, et Kora s'y relie", async () => {
  const [verifier, state] = [token(), token()];
  const asked = { challenge: challengeOf(verifier), state, device: "PC d'Awa" };
  const first = await (await fetch(`${server.url}/api/browser/auth/authorize?${new URLSearchParams({ ...asked, screen: "creer" })}`)).text();
  assert.match(first, /Étape 1 sur 3/);
  assert.ok(!first.includes('type="password"'));
  assert.equal((await form({ ...asked, step: "nom", name: " " })).status, 400);
  const second = await (await form({ ...asked, step: "nom", name: "Awa <b>" })).text();
  assert.match(second, /Étape 2 sur 3/);
  assert.ok(second.includes("Awa &#60;b&#62;") && !second.includes("Awa <b>"));
  assert.equal((await form({ ...asked, step: "nouvelle-adresse", name: "Awa", email: "awa" })).status, 400);
  const third = await (await form({ ...asked, step: "nouvelle-adresse", name: "Awa", email: "awa@exemple.com" })).text();
  assert.match(third, /Étape 3 sur 3/);
  assert.match(third, /conditions d’utilisation/);

  const last = { ...asked, step: "creer", name: "Awa", email: "awa@exemple.com", password: PASSWORD, again: PASSWORD, terms: "1" };
  for (const [wrong, said] of [
    [{ again: "un autre secret" }, "pas les mêmes"], [{ terms: "" }, "accepter les conditions"], [{ password: "court", again: "court" }, "au moins 10"],
    [{ password: "abcdefghijkl", again: "abcdefghijkl" }, "au moins un chiffre"], [{ password: "1234567890", again: "1234567890" }, "au moins une lettre"],
    [{ password: "motdepasse123", again: "motdepasse123" }, "trop facile"],
  ] as [Record<string, string>, string][]) {
    const answer = await form({ ...last, ...wrong });
    assert.equal(answer.status, 400);
    const text = await answer.text();
    assert.ok(text.includes(said), said);
    assert.ok(!text.includes(`value="${wrong.password ?? PASSWORD}"`), "un mot de passe ne revient jamais dans la page");
  }
  const done = await form(last);
  assert.equal(done.status, 303);
  const code = new URL(done.headers.get("location")!, server.url).searchParams.get("code");
  const { access, refresh } = (await call("POST", "/browser/auth/token", { code, verifier })).body;
  assert.ok(access);
  assert.ok((await db.user.findUniqueOrThrow({ where: { email: "awa@exemple.com" } })).termsAt);
  assert.equal((await call("POST", "/browser/auth/refresh", { refresh })).status, 200);
  assert.match(await (await form(last)).text(), /Étape 2 sur 3[\s\S]*existe déjà/, "une adresse prise se corrige sur son écran");
});

test("le tableau de bord exige aussi l'accord et un vrai mot de passe", async () => {
  const body = { name: "Bibi", email: "bibi@exemple.com", password: PASSWORD };
  assert.equal((await call("POST", "/browser/auth/sign-up", body)).status, 400);
  assert.equal((await call("POST", "/browser/auth/sign-up", { ...body, terms: true, email: "bibiche@exemple.com", password: "bibiche 2026" })).status, 400);
  assert.equal((await call("POST", "/browser/auth/sign-up", { ...body, terms: true })).status, 200);
});

test("l'administrateur voit les téléchargements et les comptes reliés, et lui seul", async () => {
  const body = { version: "1.0.0", zone: "Africa/Douala", source: "facebook.com" };
  assert.equal((await got(body, "3.3.3.1")).status, 200);
  await got(body, "3.3.3.1");
  await got(body, "3.3.3.2", { "user-agent": "Googlebot/2.1" });
  assert.equal((await got({ ...body, version: "<b>" }, "3.3.3.3")).status, 400);
  // « Rester connecté » : ce navigateur-là est reconnu.
  const stay = await form({ step: "motdepasse", email: "awa@exemple.com", password: PASSWORD, remember: "1", challenge: challengeOf(token()), state: token(), device: "PC" });
  await got(body, "3.3.3.4", { cookie: stay.headers.get("set-cookie")!.split(";")[0]! });

  const { downloads, total } = (await call("GET", "/admin/kora/downloads", undefined, boss)).body;
  assert.equal(total, 2, "deux clics le même jour comptent une fois, un robot jamais");
  assert.equal(downloads[0].user.email, "awa@exemple.com");
  assert.equal(downloads[1].user, null);
  assert.equal(downloads[1].system, "Windows");
  assert.equal((await call("GET", "/admin/kora/downloads?q=awa", undefined, boss)).body.total, 1);

  const { accounts } = (await call("GET", "/admin/kora/accounts", undefined, boss)).body;
  assert.deepEqual(accounts.map((one: Any) => [one.user.email, one.device, one.devices]), [["awa@exemple.com", "PC d'Awa", 1]], "le tableau de bord ne compte pas");

  const summary = (await call("GET", "/admin/kora", undefined, boss)).body;
  assert.deepEqual([summary.downloads, summary.accounts, summary.active, summary.connected], [2, 1, 1, 1]);
  assert.deepEqual(summary.published, [{ version: "1.0.0", count: 7 }]);
  assert.deepEqual(summary.days.at(-1), { day: summary.days.at(-1).day, downloads: 2, accounts: 1 });
  assert.equal(summary.days.length, 30);

  const curious = await signUp("curieux");
  for (const path of ["/admin/kora", "/admin/kora/downloads", "/admin/kora/accounts"]) {
    assert.equal((await call("GET", path)).status, 401);
    assert.equal((await call("GET", path, undefined, curious)).status, 403);
  }
});
