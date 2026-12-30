import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import { challengeOf, token, totp, totpStep } from "../src/common/crypto.js";
import type { Letter } from "../src/mail/mail.service.js";
import type { Bill } from "../src/payments/till.js";
import { priceOf, quote } from "../src/payments/payments.service.js";
import { RemindersService } from "../src/payments/reminders.service.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { start } from "./start.js";

type Any = any;
const PASSWORD = "un bon secret";
const DAY = 86_400_000;
const letters: Letter[] = [];
const bills: Bill[] = [];
const till = { start: async (bill: Bill) => { bills.push(bill); return { url: "https://payer.test/page" }; }, probe: async () => {}, check: async () => "payee" as const };
const data = mkdtempSync(join(tmpdir(), "zendaya-plus-"));
let server: Awaited<ReturnType<typeof start>>;
let db: PrismaService;
before(async () => {
  server = await start({ shopDir: data, owners: [1], till, postman: { send: async (letter) => letters.push(letter) }, strongTeam: true });
  db = server.app.get(PrismaService);
  await signUp("boss");
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

let visitor = 0;
async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(`${server.url}/api${path}`, {
    method,
    headers: {
      "x-real-ip": `8.8.4.${++visitor % 250}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
const signUp = async (name: string, more: object = {}): Promise<string> =>
  (await call("POST", "/browser/auth/sign-up", { name, email: `${name}@exemple.com`, password: PASSWORD, terms: true, ...more })).body.access;
const signIn = (name: string, more: object = {}, group = "browser") =>
  call("POST", `/${group}/auth/sign-in`, { email: `${name}@exemple.com`, password: PASSWORD, terms: true, ...more });
const idOf = async (name: string) => (await db.user.findUniqueOrThrow({ where: { email: `${name}@exemple.com` } })).id;
async function protect(access: string): Promise<{ secret: string; step: number }> {
  const { secret } = (await call("POST", "/browser/account/two-factor", {}, access)).body;
  const step = totpStep() - 1;
  assert.equal((await call("POST", "/browser/account/two-factor/confirm", { code: totp(secret, step) }, access)).status, 200);
  return { secret, step };
}
const pay = async (access: string, body: object) => {
  assert.equal((await call("POST", "/browser/account/payments", body, access)).status, 200);
  await call("GET", "/browser/account/payments", undefined, access);
  return (await call("GET", "/browser/account/subscription", undefined, access)).body;
};

/** La page de connexion, avec les cookies d'un navigateur. */
function browser() {
  let cookie = "";
  const ask = { challenge: challengeOf(token()), state: token() };
  const read = async (response: Response) => {
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return { status: response.status, location: response.headers.get("location"), text: await response.text(), set: response.headers.get("set-cookie") };
  };
  const at = `${server.url}/api/browser/auth/authorize`;
  return {
    show: async (more = {}) => read(await fetch(`${at}?${new URLSearchParams({ ...ask, ...more })}`, { headers: { cookie } })),
    send: async (step: string, fields: Record<string, string> = {}) =>
      read(await fetch(at, { method: "POST", redirect: "manual", headers: { cookie, "x-real-ip": `8.8.5.${++visitor % 250}` }, body: new URLSearchParams({ ...ask, step, ...fields }) })),
  };
}

test("la page avance une question à la fois, sans dire qui a un compte", async () => {
  await signUp("awa");
  const page = browser();
  const asked = async (email: string) => (await page.send("adresse", { email })).text.replaceAll(email, "…").replace(/(class="face"[^>]*>)./, "$1").replace(/nonce[^>]*?["'][\w+/=]+["']/g, "");
  assert.equal(await asked("awa@exemple.com"), await asked("personne@exemple.com"));
  assert.equal((await page.send("adresse", { email: "pas une adresse" })).status, 400);
  const wrong = await page.send("motdepasse", { email: "awa@exemple.com", password: "au hasard" });
  assert.deepEqual([wrong.status, wrong.set], [401, null]);
  const simple = await page.send("motdepasse", { email: "awa@exemple.com", password: PASSWORD });
  assert.deepEqual([simple.status, simple.set], [303, null], "rien n'est retenu sans le demander");
  assert.ok(!(await page.show()).text.includes("Choisissez un compte"));

  const kept = await page.send("motdepasse", { email: "awa@exemple.com", password: PASSWORD, remember: "1" });
  assert.match(kept.set!, /HttpOnly; Secure; SameSite=Lax/);
  assert.match((await page.show()).text, /Choisissez un compte[\s\S]*awa@exemple\.com/);
  const id = String(await idOf("awa"));
  assert.equal((await page.send("compte", { account: id })).status, 303, "un clic suffit");
  assert.equal((await browser().send("compte", { account: id })).status, 200, "pas depuis un autre navigateur");
  await page.send("oublier", { account: id });
  assert.equal((await page.send("compte", { account: id })).status, 200);
});

test("les navigateurs retenus s'oublient avec le mot de passe", async () => {
  const access = await signUp("abel");
  const id = String(await idOf("abel"));
  const page = browser();
  const keep = () => page.send("motdepasse", { email: "abel@exemple.com", password: PASSWORD, remember: "1" });
  await keep();
  assert.equal((await call("GET", "/browser/account/browsers", undefined, access)).body.browsers.length, 1);
  await call("DELETE", "/browser/account/browsers", undefined, access);
  assert.equal((await page.send("compte", { account: id })).status, 200);
  await keep();
  assert.equal((await call("POST", "/browser/account/password", { old: PASSWORD, new: "un autre secret" }, access)).status, 200);
  assert.equal((await page.send("compte", { account: id })).status, 200, "changer de mot de passe ferme la porte");
});

test("le code a son écran, et un appareil de confiance n'en demande plus", async () => {
  const { secret, step } = await protect(await signUp("coda"));
  const page = browser();
  const knock = () => page.send("motdepasse", { email: "coda@exemple.com", password: PASSWORD });
  const asked = await knock();
  assert.match(asked.text, /name="otp"/);
  const pass = /name="pass" value="([0-9a-f]+)"/.exec(asked.text)![1]!;
  assert.equal((await page.send("code", { pass, otp: "000000" })).status, 401);
  assert.equal((await browser().send("code", { pass, otp: totp(secret, step + 1) })).status, 400, "une autre demande");
  assert.equal((await page.send("code", { pass, otp: totp(secret, step + 1), trust: "1" })).status, 303);
  assert.equal((await knock()).status, 303);
  assert.match((await browser().send("motdepasse", { email: "coda@exemple.com", password: PASSWORD })).text, /name="otp"/);

  for (let n = 0; n < 8; n += 1) await signIn("coda", { otp: "000000" });
  assert.equal((await signIn("coda", { otp: totp(secret, step + 2) })).status, 429, "six chiffres ne se devinent pas");
});

test("une clé d'accès ouvre le compte, une fois par question", async () => {
  const access = await signUp("cle");
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const id = randomBytes(16);
  const sha = (value: string | Buffer) => createHash("sha256").update(value).digest();
  const client = (type: string, challenge: string, origin = "https://api.test") => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  /** `flags` : présent (1), vérifié (4), clé jointe (64). */
  const authenticator = (flags: number, count: number, rest = Buffer.alloc(0)) => {
    const counter = Buffer.alloc(4);
    counter.writeUInt32BE(count);
    return Buffer.concat([sha("api.test"), Buffer.from([flags]), counter, rest]);
  };
  const { x, y } = publicKey.export({ format: "jwk" });
  const cose = isoCBOR.encode(new Map<number, number | Uint8Array>([[1, 2], [3, -7], [-1, 1],
    [-2, new Uint8Array(Buffer.from(x!, "base64url"))], [-3, new Uint8Array(Buffer.from(y!, "base64url"))]]));
  const attached = Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, cose]);

  assert.equal((await call("POST", "/browser/account/passkeys/options", { password: "faux" }, access)).status, 403);
  const make = (await call("POST", "/browser/account/passkeys/options", { password: PASSWORD }, access)).body;
  const added = await call("POST", "/browser/account/passkeys", {
    name: "Mon PC",
    answer: {
      id: id.toString("base64url"), rawId: id.toString("base64url"), type: "public-key", clientExtensionResults: {},
      response: {
        clientDataJSON: client("webauthn.create", make.challenge).toString("base64url"),
        attestationObject: Buffer.from(isoCBOR.encode(new Map<string, Any>([
          ["fmt", "none"], ["attStmt", new Map()], ["authData", new Uint8Array(authenticator(69, 0, attached))],
        ]))).toString("base64url"),
      },
    },
  }, access);
  assert.equal(added.body.passkeys?.[0]?.name, "Mon PC", JSON.stringify(added.body));

  let count = 0;
  const answer = (challenge: string, { origin, flags = 5 }: { origin?: string; flags?: number } = {}) => {
    const [data, clientData] = [authenticator(flags, ++count), client("webauthn.get", challenge, origin)];
    return {
      id: id.toString("base64url"), rawId: id.toString("base64url"), type: "public-key", clientExtensionResults: {},
      response: {
        clientDataJSON: clientData.toString("base64url"), authenticatorData: data.toString("base64url"),
        signature: sign("sha256", Buffer.concat([data, sha(clientData)]), privateKey).toString("base64url"),
      },
    };
  };
  const question = async () => (await call("POST", "/browser/auth/passkey/options", {})).body.challenge as string;
  const enter = (given: object) => call("POST", "/browser/auth/passkey", { answer: given });
  const good = answer(await question());
  assert.equal((await enter(good)).body.account.email, "cle@exemple.com");
  assert.equal((await enter(good)).status, 401, "rejouée");
  assert.equal((await enter(answer("une question inventée"))).status, 401);
  assert.equal((await enter(answer(await question(), { origin: "https://voleur.test" }))).status, 401);
  assert.equal((await enter(answer(await question(), { flags: 1 }))).status, 401, "sans vérifier la personne");
  assert.equal((await enter({ id: "inconnue" })).status, 401);

  const page = browser();
  const challenge = /&#34;challenge&#34;:&#34;([\w-]+)&#34;/.exec((await page.show()).text)![1]!;
  assert.equal((await page.send("cle", { answer: JSON.stringify(answer(challenge)) })).status, 303);
  await call("POST", "/browser/account/passkeys/remove", { id: id.toString("base64url") }, access);
  assert.equal((await enter(answer(await question()))).status, 401);
});

test("une connexion depuis un nouvel appareil prévient", async () => {
  await signUp("nina", { device: "PC de Nina" });
  const sent = () => letters.filter((one) => one.to === "nina@exemple.com" && /Nouvelle connexion/.test(one.subject)).length;
  await signIn("nina", { device: "PC de Nina" });
  assert.equal(sent(), 0);
  await signIn("nina", { device: "Téléphone inconnu" });
  await signIn("nina", { device: "Téléphone inconnu" });
  assert.equal(sent(), 1);
});

test("la console veut un second facteur, et chaque permission n'ouvre que sa partie", async () => {
  assert.deepEqual([(await signIn("boss", {}, "admin")).status, (await signIn("boss", {}, "admin")).body.code], [403, "strong"]);
  const plain = (await signIn("boss")).body.access;
  assert.equal((await call("GET", "/admin/me", undefined, plain)).status, 403, "la session du tableau de bord ne passe pas non plus");
  const code = async (name: string) => {
    const { secret, step } = await protect((await signIn(name)).body.access);
    return (await signIn(name, { otp: totp(secret, step + 1) }, "admin")).body.access as string;
  };
  const boss = await code("boss");
  assert.equal((await call("GET", "/admin/me", undefined, boss)).body.rights, "tout");
  const opened: Record<string, string[]> = {
    Support: ["/me", "/inbox", "/metrics", "/users", "/tickets", "/leads"], Comptabilité: ["/me", "/inbox", "/metrics", "/users", "/payments", "/plans", "/months", "/audience", "/export/payments"],
    Boutique: ["/me", "/inbox", "/metrics", "/shop", "/store"],
  };
  const all = ["/me", "/inbox", "/metrics", "/users", "/tickets", "/leads", "/payments", "/plans", "/months", "/audience", "/export/payments", "/shop", "/store", "/team", "/pay", "/news", "/notices", "/kora", "/audit", "/clients", "/ai", "/export/users", "/export/audit"];
  const team = async () => (await call("GET", "/admin/team", undefined, boss)).body;
  const give = (id: number, body: object, by = boss) => call("PUT", `/admin/users/${id}/access`, { admin: false, roles: [], permissions: [], ...body }, by);
  for (const [name, mine] of Object.entries(opened)) {
    const role = name.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase();
    await signUp(role);
    const id = await idOf(role);
    const known = (await team()).roles.find((one: Any) => one.name === name);
    assert.deepEqual((await give(id, { roles: [known.id] })).body.roles, [{ id: known.id, name }]);
    const access = await code(role);
    for (const path of all) assert.equal((await call("GET", `/admin${path}`, undefined, access)).status, mine.includes(path) ? 200 : 403, `${role} ${path}`);
    assert.equal((await give(id, { admin: true }, access)).status, 403, "personne ne se nomme soi-même");
    assert.equal((await call("PATCH", "/admin/users/2", { suspended: true }, access)).status, 403);
  }
  assert.equal((await give(2, { permissions: ["tout"] })).status, 400);
  assert.equal((await give(2, { roles: [999] })).status, 400);

  // Une personne qui gère l'équipe ne donne, ne retire et ne touche que ce qu'elle a elle-même.
  await signUp("rh");
  await signUp("stagiaire");
  const [rh, stagiaire] = [await idOf("rh"), await idOf("stagiaire")];
  await give(rh, { permissions: ["equipe.gerer", "aide.repondre"] });
  const hers = await code("rh");
  const role = (body: object, by = hers, id = "") => call(id ? "PUT" : "POST", `/admin/team/roles${id}`, { name: "Accueil", about: "", permissions: ["aide.repondre"], ...body }, by);
  assert.deepEqual((await call("GET", "/admin/me", undefined, hers)).body.rights.sort(), ["aide.repondre", "comptes.voir", "equipe.gerer"], "gérer l'équipe laisse voir les comptes");
  assert.equal((await role({ permissions: [] })).status, 400);
  assert.equal((await role({ permissions: ["reglages.gerer"] })).status, 403, "un rôle plus fort que soi");
  const made = (await role({})).body.id;
  assert.equal((await role({})).status, 409, "un nom, un rôle");
  const comptable = (await team()).roles.find((one: Any) => one.name === "Comptabilité").id;
  assert.equal((await role({ permissions: ["aide.repondre"], name: "Vidé" }, hers, `/${comptable}`)).status, 403, "ni affaiblir un rôle plus fort");
  assert.equal((await call("DELETE", `/admin/team/roles/${comptable}`, undefined, hers)).status, 403);
  assert.equal((await give(stagiaire, { roles: [made] }, hers)).status, 200);
  assert.equal((await give(stagiaire, { roles: [made, comptable] }, hers)).status, 403);
  assert.equal((await give(stagiaire, { permissions: ["ia.gerer"] }, hers)).status, 403);
  assert.equal((await give(stagiaire, { admin: true }, hers)).status, 403);
  assert.equal((await give(rh, { permissions: ["ia.gerer"] }, hers)).status, 409, "ni son propre compte");
  assert.equal((await give(await idOf("comptabilite"), {}, hers)).status, 403, "ni quelqu'un qui a plus de droits");
  assert.equal((await give(await idOf("boss"), {}, hers)).status, 409, "ni le propriétaire");
  const his = await code("stagiaire");
  assert.equal((await call("GET", "/admin/tickets", undefined, his)).status, 200);
  assert.equal((await call("GET", "/admin/metrics", undefined, his)).body.accounts, 0, "un chiffre d'une partie fermée ne sort pas");
  await call("DELETE", `/admin/team/roles/${made}`, undefined, hers);
  assert.equal((await call("GET", "/admin/tickets", undefined, his)).status, 403, "le rôle supprimé se ferme tout de suite");
  assert.ok((await call("GET", "/admin/audit?q=R%C3%B4le%20supprim%C3%A9", undefined, boss)).body.entries.length === 1);
  await give(rh, {});

  // Un tableur exécuterait ce nom.
  await signUp("mal");
  await call("PUT", "/browser/account/profile", { name: "=1+1" }, (await signIn("mal")).body.access);
  await db.user.update({ where: { id: await idOf("mal") }, data: { name: "=HYPERLINK(1)" } });
  const { csv } = (await call("GET", "/admin/export/users?q=mal%40", undefined, boss)).body;
  assert.match(csv, /"'=HYPERLINK\(1\)"/);
  assert.equal((await call("GET", "/admin/users?state=equipe", undefined, boss)).body.total, 3);
  assert.equal((await call("GET", "/admin/users?state=nimporte", undefined, boss)).status, 400);
  assert.ok((await call("GET", "/admin/audit?q=Export", undefined, boss)).body.entries.length >= 1);

  // Une demande d'aide va de la personne à l'équipe, et revient.
  const lea = await signUp("lea");
  const ticket = (await call("POST", "/browser/account/tickets", { subject: "Kora", text: "Bonjour" }, lea)).body;
  assert.equal((await call("GET", `/browser/account/tickets/${ticket.id}`, undefined, plain)).status, 404, "pas celle d'un autre");
  assert.equal((await call("GET", "/admin/inbox", undefined, boss)).body.tickets, 1);
  await call("POST", `/admin/tickets/${ticket.id}`, { text: "Voilà" }, boss);
  assert.equal((await call("GET", "/admin/inbox", undefined, boss)).body.tickets, 0);
  assert.deepEqual((await call("GET", `/browser/account/tickets/${ticket.id}`, undefined, lea)).body.messages.map((one: Any) => one.team), [false, true]);

  // Le site parle à l'API sans compte.
  const site = (path: string, fields: Record<string, string>, agent = "Mozilla/5.0") => fetch(`${server.url}/api/${path}`, {
    method: "POST", body: new URLSearchParams(fields), headers: { "user-agent": agent, "x-real-ip": "4.4.4.4" },
  });
  const lead = { name: "Paul", contact: "672005934", need: "Un site" };
  assert.equal((await site("leads", lead)).headers.get("access-control-allow-origin"), "*");
  await site("leads", { ...lead, site: "https://robot.test" });
  assert.equal((await call("GET", "/admin/leads", undefined, boss)).body.total, 1);
  for (let n = 0; n < 2; n += 1) await site("visits", { path: "/kora/", source: "google.com" });
  await site("visits", { path: "/kora" }, "Googlebot/2.1");
  assert.equal((await site("visits", { path: "/<script>" })).status, 400);
  const seen = (await call("GET", "/admin/audience", undefined, boss)).body;
  assert.deepEqual([seen.days.at(-1).views, seen.days.at(-1).visitors, seen.pages, seen.sources], [2, 1,
    [{ name: "/kora", views: 2, visitors: 1 }], [{ name: "google.com", views: 2, visitors: 1 }]]);
});

test("douze mois au prix de dix, à plusieurs, avec un reçu", async () => {
  assert.deepEqual([priceOf({ price: 2_500 }, 12, 1), priceOf({ price: 2_500 }, 11, 2)], [25_000, 55_000]);
  const plan = { price: 2_500, world: 599 };
  assert.deepEqual(quote(plan, "afrique", 12, 1), { amount: 25_000, euros: 3_990 });
  assert.deepEqual(quote(plan, "monde", 1, 2), { amount: 7_860, euros: 1_198 });
  assert.deepEqual(quote({ price: 2_500, world: 0 }, "monde", 1, 1).euros, 399, "sans tarif international, celui d'Afrique");
  const patron = await signUp("patron");
  await db.user.update({ where: { id: await idOf("patron") }, data: { email: "patron@exemple.com", name: "Société ’Été 漢" } });
  const { subscription } = await pay(patron, { plan: "serval", months: 12, seats: 3 });
  assert.deepEqual([bills.at(-1)!.amount, subscription.seats], [75_000, 3]);
  assert.equal((await call("POST", "/browser/account/payments", { plan: "serval", months: 1, seats: 2 }, patron)).status, 409, "on ne réduit pas en route");

  const invite = (email: string) => call("POST", "/browser/account/team", { email }, patron);
  const link = (await invite("Marie@exemple.com")).body.url.split("#")[1];
  assert.equal((await invite("marie@exemple.com")).status, 409);
  const [un, deux] = await Promise.all([invite("un@exemple.com"), invite("deux@exemple.com")]);
  assert.deepEqual([un.status, deux.status].sort(), [200, 409], "trois places, dont la sienne");
  const marie = await signUp("marie");
  const shared = async () => (await call("GET", "/browser/account/subscription", undefined, marie)).body.shared;
  assert.equal(await shared(), null);
  assert.equal((await call("POST", "/browser/account/team/join", { token: link }, marie)).status, 200);
  assert.equal((await call("POST", "/browser/account/team/join", { token: link }, patron)).status, 400, "l'invitation a servi");
  assert.equal((await shared()).plan, "serval");
  assert.equal((await call("GET", "/browser/account/usage", undefined, marie)).body.ai.limit, 1_500_000);
  const { members } = (await call("GET", "/browser/account/team", undefined, patron)).body;
  await call("DELETE", `/browser/account/team/${members[0].id}`, undefined, patron);
  assert.equal(await shared(), null);

  const { payments } = (await call("GET", "/browser/account/payments", undefined, patron)).body;
  const { pdf } = (await call("GET", `/browser/account/payments/${payments[0].id}/receipt`, undefined, patron)).body;
  assert.equal(Buffer.from(pdf, "base64").subarray(0, 5).toString(), "%PDF-");
  assert.equal((await call("GET", `/browser/account/payments/${payments[0].id}/receipt`, undefined, marie)).status, 404);
});

test("l'essai ne sert qu'une fois, et ne vaut rien en jours payés", async () => {
  const zoe = await signUp("zoe");
  const go = () => call("POST", "/browser/account/trial", {}, zoe);
  assert.equal((await go()).status, 409, "l'adresse d'abord");
  await db.user.update({ where: { id: await idOf("zoe") }, data: { emailVerifiedAt: new Date() } });
  assert.deepEqual((await Promise.all([go(), go()])).map((one) => one.status).sort(), [200, 409]);
  const after = await pay(zoe, { plan: "serval", months: 1 });
  assert.deepEqual([after.subscription.plan, after.subscription.trial, after.trial], ["serval", false, null]);
  assert.ok(after.subscription.renews_at < Date.now() + 32 * DAY);
});

test("un parrainage offre un mois aux deux, une seule fois", async () => {
  const pere = await signUp("parrain");
  const { url } = (await call("GET", "/browser/account/referral", undefined, pere)).body;
  const filleul = await signUp("filleul", { referral: new URL(url).searchParams.get("parrain") });
  const first = await pay(filleul, { plan: "serval", months: 1 });
  assert.ok(first.subscription.renews_at > Date.now() + 57 * DAY);
  const theirs = async () => (await call("GET", "/browser/account/subscription", undefined, pere)).body.subscription;
  const given = await theirs();
  assert.equal(given.plan, "serval");
  await pay(filleul, { plan: "serval", months: 1 });
  assert.equal((await theirs()).renews_at, given.renews_at);
  assert.deepEqual((await call("GET", "/browser/account/referral", undefined, pere)).body, { url, joined: 1, rewarded: 1 });
});

test("l'échéance se rappelle à sept jours puis à un jour, sans doublon", async () => {
  await signUp("rappel");
  const userId = await idOf("rappel");
  await db.subscription.create({ data: { userId, planSlug: "serval", startedAt: new Date(), renewsAt: new Date(Date.now() + 6 * DAY) } });
  const sent = () => letters.filter((one) => one.to === "rappel@exemple.com" && /échéance/.test(one.subject)).length;
  const reminders = server.app.get(RemindersService);
  await Promise.all([reminders.send(), reminders.send()]);
  assert.equal(sent(), 1);
  await reminders.send(new Date(Date.now() + 5.5 * DAY));
  await reminders.send(new Date(Date.now() + 5.6 * DAY));
  assert.equal(sent(), 2);
});
