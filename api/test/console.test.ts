import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { challengeOf, token, totp, totpStep } from "../src/common/crypto.js";
import { start } from "./start.js";

const data = mkdtempSync(join(tmpdir(), "zendaya-console-"));
let server: Awaited<ReturnType<typeof start>>;
let base = "";

type Any = any;
async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(base + path, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}
const PASSWORD = "un bon secret";
const signUp = async (name: string): Promise<Any> =>
  (await call("POST", "/browser/auth/sign-up", { name, email: `${name}@exemple.com`, password: PASSWORD, terms: true })).body;
const signIn = (name: string, more: object = {}, group = "browser") =>
  call("POST", `/${group}/auth/sign-in`, { email: `${name}@exemple.com`, password: PASSWORD, terms: true, ...more });

let boss = "";
let awa = "";
before(async () => {
  server = await start({ shopDir: data, owners: [1] });
  base = `${server.url}/api`;
  await signUp("boss");
  awa = (await signUp("awa")).access;
  boss = (await signIn("boss", {}, "admin")).body.access;
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

const app = {
  id: "forge-web", name: "Forge <b>", about: "", redirects: ["https://forge.test/retour"], scopes: ["openid", "profile"],
};

test("aucune route de la console ne s'ouvre à un compte ordinaire", async () => {
  const routes: [string, string][] = [
    ["GET", "/me"], ["GET", "/metrics"], ["GET", "/users"], ["GET", "/users/1"], ["PATCH", "/users/1"],
    ["PUT", "/users/2/subscription"], ["POST", "/subscriptions/gift"], ["POST", "/ai/reset"], ["POST", "/users/2/ai-reset"], ["DELETE", "/users/2/subscription"], ["GET", "/clients"], ["POST", "/clients"],
    ["PUT", "/clients/x-y"], ["DELETE", "/clients/x-y"], ["GET", "/plans"], ["POST", "/plans"], ["PUT", "/plans/lion"], ["GET", "/audit"],
    ["GET", "/payments"], ["GET", "/inbox"], ["GET", "/months"], ["GET", "/audience"], ["GET", "/tickets"], ["GET", "/tickets/1"],
    ["POST", "/tickets/1"], ["POST", "/tickets/1/close"], ["GET", "/leads"], ["PATCH", "/leads/1"], ["DELETE", "/leads/1"],
    ["GET", "/export/users"], ["GET", "/export/payments"], ["GET", "/export/audit"], ["GET", "/ai"], ["PUT", "/ai"], ["GET", "/shop"], ["GET", "/shop/x-y"], ["POST", "/shop/x-y"], ["DELETE", "/users/2/sessions"],
    ["GET", "/team"], ["POST", "/team/roles"], ["PUT", "/team/roles/1"], ["DELETE", "/team/roles/1"], ["PUT", "/users/1/access"],
  ];
  for (const [method, path] of routes) {
    const body = method === "GET" || method === "DELETE" ? undefined : {};
    assert.equal((await call(method, `/admin${path}`, body)).status, 401, `${method} ${path} sans session`);
    assert.equal((await call(method, `/admin${path}`, body, awa)).status, 403, `${method} ${path} sans le rôle`);
  }
  assert.equal((await signIn("awa", {}, "admin")).status, 403);
  assert.equal((await call("GET", "/admin/me", undefined, boss)).body.owner, true);
});

test("on nomme, on retire et on suspend, sauf soi-même et le propriétaire", async () => {
  await signUp("chef");
  const id = (await call("GET", "/admin/users?q=chef", undefined, boss)).body.users[0].id;
  const access = (admin: boolean, by = boss, who = id) => call("PUT", `/admin/users/${who}/access`, { admin, roles: [], permissions: [] }, by);
  assert.equal((await access(true)).body.admin, true);
  const chef = (await signIn("chef", {}, "admin")).body.access;
  assert.equal((await access(false, chef, 1)).status, 409);
  assert.equal((await call("PATCH", `/admin/users/${id}`, { suspended: true }, chef)).status, 409);
  assert.equal((await call("PATCH", `/admin/users/${id}`, { suspended: "oui" }, boss)).status, 400);
  assert.equal((await call("PATCH", `/admin/users/${id}`, { suspended: true }, boss)).body.suspended, true);
  assert.equal((await call("GET", "/admin/me", undefined, chef)).status, 401, "coupé tout de suite");
  assert.equal((await signIn("chef")).status, 403);
  await call("PATCH", `/admin/users/${id}`, { suspended: false }, boss);
  await access(false);
  assert.equal((await signIn("chef")).status, 200);
  assert.equal((await signIn("chef", {}, "admin")).status, 403);
});

test("un abonnement s'enregistre, se change et se voit sur le compte", async () => {
  const seen = async () => (await call("GET", "/browser/account/subscription", undefined, awa)).body;
  assert.equal((await seen()).subscription, null);
  assert.deepEqual((await seen()).plans.map((plan: Any) => plan.price), [2500, 5000, 10000]);
  const put = (body: object) => call("PUT", "/admin/users/2/subscription", body, boss);
  assert.equal((await put({ plan: "lion", renews: "2027-02-31" })).status, 400);
  assert.equal((await put({ plan: "tigre" })).status, 404);
  await put({ plan: "lion", renews: "2027-01-25" });
  await put({ plan: "serval", renews: "2027-02-25" });
  assert.equal((await seen()).subscription.plan, "serval", "un seul à la fois");
  const serval = (await call("GET", "/admin/plans", undefined, boss)).body.plans[0];
  assert.equal(serval.accounts, 1);
  assert.equal((await call("PUT", "/admin/plans/serval", { ...serval, price: 12.5 }, boss)).status, 400);
  await call("PUT", "/admin/plans/serval", { ...serval, price: 3000, retired: true }, boss);
  assert.equal((await seen()).plans[0].price, 3000, "retirée, elle reste à qui l'a");
  assert.equal((await call("DELETE", "/admin/users/2/subscription", undefined, boss)).status, 200);
  assert.deepEqual((await seen()).plans.map((plan: Any) => plan.slug), ["caracal", "lion"]);
});

test("un abonnement offert : le temps s'ajoute, une meilleure offre ne se perd pas, et une adresse fausse n'offre rien à personne", async () => {
  const gift = (emails: string[], plan: string, months: number) => call("POST", "/admin/subscriptions/gift", { emails, plan, months }, boss);
  const mine = async () => (await call("GET", "/browser/account/subscription", undefined, awa)).body.subscription;
  const wrong = await gift(["awa@exemple.com", "personne@exemple.com"], "caracal", 1);
  assert.equal(wrong.status, 404);
  assert.match(wrong.body.error, /personne@exemple\.com/);
  assert.equal(await mine(), null);
  assert.equal((await gift(["awa@exemple.com"], "caracal", 2)).status, 400);
  assert.equal((await gift(["pas une adresse"], "caracal", 1)).status, 400);
  assert.equal((await gift([], "caracal", 1)).status, 400);
  assert.deepEqual((await gift([" AWA@exemple.com ", "awa@exemple.com", "boss@exemple.com"], "caracal", 1)).body, { given: 2 });
  const first = await mine();
  assert.equal(first.plan, "caracal");
  assert.equal((await gift(["awa@exemple.com"], "caracal", 3)).status, 200);
  assert.ok((await mine()).renews_at - first.renews_at > 88 * 86_400_000, "trois mois de plus, à la suite");
  assert.equal((await gift(["awa@exemple.com"], "lion", 1)).status, 200);
  const down = await gift(["awa@exemple.com"], "caracal", 12);
  assert.equal(down.status, 409);
  assert.match(down.body.error, /déjà mieux/);
  assert.equal((await mine()).plan, "lion");
  const notes = (await call("GET", "/browser/account/notices", undefined, awa)).body.notices;
  assert.ok(notes.some((one: Any) => one.title.endsWith("vous est offert")));
  const { payments } = (await call("GET", "/admin/payments", undefined, boss)).body;
  assert.equal(payments.length, 0, "un cadeau n'est pas un revenu");
  for (const id of [1, 2]) await call("DELETE", `/admin/users/${id}/subscription`, undefined, boss);
});

test("une application externe ne reçoit que ce qu'on lui accorde", async () => {
  for (const redirect of ["http://forge.test/x", "javascript:alert(1)", "https://a@forge.test/", "https://forge.test/#x"])
    assert.equal((await call("POST", "/admin/clients", { ...app, redirects: [redirect] }, boss)).status, 400, redirect);
  assert.equal((await call("POST", "/admin/clients", { ...app, scopes: ["tout"] }, boss)).status, 400);
  assert.equal((await call("POST", "/admin/clients", app, boss)).status, 200);
  assert.equal((await call("POST", "/admin/clients", app, boss)).status, 409);

  const verifier = token();
  const ask = {
    response_type: "code", client_id: app.id, redirect_uri: app.redirects[0]!, scope: "openid profile",
    state: "un-etat-au-hasard", code_challenge: challengeOf(verifier), code_challenge_method: "S256",
  };
  const show = (change: object) => fetch(`${base}/oauth/authorize?${new URLSearchParams({ ...ask, ...change })}`, { redirect: "manual" });
  for (const change of [{ redirect_uri: "https://forge.test/retour/autre" }, { redirect_uri: "https://voleur.test/" }, { scope: "openid email" },
    { code_challenge_method: "plain" }, { client_id: "inconnue" }]) {
    const refused = await show(change);
    assert.ok(refused.status >= 400, JSON.stringify(change));
    assert.equal(refused.headers.get("location"), null);
  }
  const page = await show({});
  assert.match(page.headers.get("content-security-policy")!, /form-action 'self' https:\/\/forge\.test;/);
  assert.ok(!(await page.text()).includes("Forge <b>"));

  const authorize = async () => {
    const step = (fields: Record<string, string>) =>
      fetch(`${base}/oauth/authorize`, { method: "POST", redirect: "manual", body: new URLSearchParams({ ...ask, ...fields }) });
    const consent = await step({ step: "motdepasse", email: "awa@exemple.com", password: PASSWORD });
    assert.equal(consent.status, 200, "le mot de passe seul n'autorise rien");
    const pass = /name="pass" value="([0-9a-f]+)"/.exec(await consent.text())![1]!;
    assert.equal((await step({ step: "accord", pass, state: "un-autre-etat-au-hasard" })).status, 400, "l'accord ne vaut que pour cette demande");
    const again = /name="pass" value="([0-9a-f]+)"/.exec(await (await step({ step: "motdepasse", email: "awa@exemple.com", password: PASSWORD })).text())![1]!;
    const response = await step({ step: "accord", pass: again });
    assert.equal((await step({ step: "accord", pass: again })).status, 400, "un accord ne sert qu'une fois");
    const back = new URL(response.headers.get("location")!);
    assert.equal(back.origin + back.pathname, app.redirects[0]);
    assert.equal(back.searchParams.get("state"), ask.state);
    return back.searchParams.get("code")!;
  };
  const exchange = async (fields: Record<string, string>) => {
    const response = await fetch(`${base}/oauth/token`, { method: "POST", body: new URLSearchParams({ client_id: app.id, ...fields }) });
    return { status: response.status, body: await response.json() as Any };
  };
  // Passé à Kora, ce code ouvrirait tout le compte.
  assert.equal((await call("POST", "/browser/auth/token", { code: await authorize(), verifier })).status, 400);
  const code = { grant_type: "authorization_code", code_verifier: verifier, redirect_uri: ask.redirect_uri };
  assert.equal((await exchange({ ...code, code: await authorize(), redirect_uri: "https://voleur.test/" })).body.error, "invalid_grant");
  const tokens = (await exchange({ ...code, code: await authorize() })).body;

  const info = (await call("GET", "/oauth/userinfo", undefined, tokens.access_token)).body;
  assert.deepEqual(info, { sub: "2", name: "awa", picture: null });
  assert.equal((await call("GET", "/browser/account", undefined, tokens.access_token)).status, 403);
  assert.equal((await call("GET", "/admin/me", undefined, tokens.access_token)).status, 403);
  assert.equal((await call("GET", "/oauth/userinfo", undefined, awa)).status, 403);
  assert.equal((await call("POST", "/browser/auth/refresh", { refresh: tokens.refresh_token })).status, 401);
  const renewed = (await exchange({ grant_type: "refresh_token", refresh_token: tokens.refresh_token })).body;
  assert.equal((await call("GET", "/oauth/userinfo", undefined, renewed.access_token)).status, 200);

  const mine = (await call("GET", "/browser/account/apps", undefined, awa)).body.apps;
  assert.deepEqual(mine.map((one: Any) => [one.id, one.scopes]), [[app.id, ["openid", "profile"]]]);
  await call("DELETE", `/browser/account/apps/${app.id}`, undefined, awa);
  assert.equal((await call("GET", "/oauth/userinfo", undefined, renewed.access_token)).status, 401, "coupée tout de suite");
  assert.equal((await exchange({ grant_type: "refresh_token", refresh_token: renewed.refresh_token })).status, 400);

  await call("PUT", `/admin/clients/${app.id}`, { ...app, disabled: true }, boss);
  assert.equal((await show({})).status, 403);
  assert.equal((await call("DELETE", `/admin/clients/${app.id}`, undefined, boss)).status, 200);
});

test("la double authentification est demandée partout, et un code ne ressert pas", async () => {
  // Vecteur de la RFC 6238, réduit à six chiffres.
  assert.equal(totp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 1), "287082");
  const { access } = await signUp("sure");
  const { secret } = (await call("POST", "/browser/account/two-factor", {}, access)).body;
  assert.equal((await signIn("sure")).status, 200, "rien ne change avant la confirmation");
  assert.equal((await call("POST", "/browser/account/two-factor/confirm", { code: "abcdef" }, access)).status, 400);
  const step = totpStep();
  const { recovery } = (await call("POST", "/browser/account/two-factor/confirm", { code: totp(secret, step) }, access)).body;
  assert.equal(recovery.length, 8);
  assert.equal((await call("GET", "/browser/account", undefined, access)).body.two_factor, true);

  const without = await signIn("sure");
  assert.deepEqual([without.status, without.body.code], [401, "otp"]);
  assert.equal((await signIn("sure", { otp: totp(secret, step) })).status, 401, "déjà servi");
  assert.equal((await signIn("sure", { otp: totp(secret, step + 1) })).status, 200);
  assert.equal((await signIn("sure", { otp: recovery[0] })).status, 200);
  assert.equal((await signIn("sure", { otp: recovery[0] })).status, 401, "un secours ne sert qu'une fois");

  const kora = await fetch(`${base}/browser/auth/authorize`, {
    method: "POST", redirect: "manual",
    body: new URLSearchParams({ step: "motdepasse", email: "sure@exemple.com", password: PASSWORD, challenge: challengeOf(token()), state: token() }),
  });
  assert.equal(kora.status, 200);
  assert.match(await kora.text(), /name="otp"/);

  assert.equal((await call("POST", "/browser/account/two-factor/stop", { password: "pas le bon" }, access)).status, 403);
  await call("POST", "/browser/account/two-factor/stop", { password: PASSWORD }, access);
  assert.equal((await signIn("sure")).status, 200);
});

test("le journal garde qui a fait quoi, et rien de ce qui a échoué", async () => {
  const { entries } = (await call("GET", "/admin/audit", undefined, boss)).body;
  const actions = entries.map((one: Any) => one.action);
  for (const wanted of ["Connexion à la console", "Compte suspendu", "Abonnement enregistré", "Offre modifiée, retirée", "Application supprimée"])
    assert.ok(actions.includes(wanted), wanted);
  assert.ok(entries.every((one: Any) => one.actor === "boss@exemple.com" || one.actor === "chef@exemple.com"));
  const count = entries.length;
  await call("PUT", "/admin/users/2/subscription", { plan: "tigre" }, boss);
  assert.equal((await call("GET", "/admin/audit", undefined, boss)).body.entries.length, count);
  assert.equal((await call("DELETE", "/admin/audit", undefined, boss)).status, 404);
});
