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
const HOUR = 3_600_000, DAY = 24 * HOUR;
const HOME = "https://dashboard.test";
const data = mkdtempSync(join(tmpdir(), "zendaya-chiffres-"));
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

async function call(method: string, path: string, body?: unknown, access?: string, more: Record<string, string> = {}): Promise<{ status: number; body: Any; headers: Headers }> {
  const response = await fetch(`${server.url}/api${path}`, {
    method, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}), ...more },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null), headers: response.headers };
}
const signUp = async (name: string): Promise<{ access: string; refresh: string }> =>
  (await call("POST", "/browser/auth/sign-up", { name, email: `${name}@exemple.com`, password: PASSWORD, terms: true })).body;
const names = async (...refresh: string[]) => (await call("POST", "/browser/auth/accounts", { refresh })).body.accounts.map((one: Any) => one?.name ?? null);

// --- Plusieurs comptes ---

test("chaque jeton dit son compte, et rien d'autre", async () => {
  const [awa, ben] = [await signUp("awa"), await signUp("ben")];
  const { accounts } = (await call("POST", "/browser/auth/accounts", { refresh: [awa.refresh, token(), ben.refresh] })).body;
  assert.deepEqual(accounts.map((one: Any) => one && Object.keys(one).sort()), [["avatar", "email", "id", "name"], null, ["avatar", "email", "id", "name"]]);
  assert.deepEqual(await names(awa.access), [null], "un jeton d'accès n'en est pas un");
  assert.equal((await call("POST", "/browser/auth/accounts", { refresh: ["x"] })).status, 400);
  assert.equal((await call("POST", "/browser/auth/accounts", { refresh: Array(11).fill(token()) })).status, 400);

  // Mis de côté, son jeton change encore : l'ancien vaut tant que le nouveau n'a pas servi.
  const next = (await call("POST", "/browser/auth/refresh", { refresh: awa.refresh })).body;
  assert.deepEqual(await names(awa.refresh, next.refresh), ["awa", "awa"]);
  await call("GET", "/browser/account", undefined, next.access);
  assert.deepEqual(await names(awa.refresh, next.refresh), [null, "awa"]);

  await call("POST", "/browser/auth/close", { refresh: [next.refresh] });
  assert.deepEqual(await names(next.refresh, ben.refresh), [null, "ben"]);
  await db.user.update({ where: { email: "ben@exemple.com" }, data: { suspendedAt: new Date() } });
  assert.deepEqual(await names(ben.refresh), [null]);
});

test("un compte ouvert au tableau de bord se propose à Kora et aux applications, jusqu'à ce qu'il se ferme", async () => {
  const [carl, dina] = [await signUp("carl"), await signUp("dina")];
  const ask = new URLSearchParams({ challenge: challengeOf(token()), state: token() });
  let cookie = "";
  const page = async () => (await fetch(`${server.url}/api/browser/auth/authorize?${ask}`, { headers: { cookie } })).text();
  const ticket = async (access: string) => (await call("POST", "/browser/auth/ticket", {}, access)).body.ticket as string;
  const keep = async (given: string, origin = HOME) => {
    const answer = await call("POST", "/browser/auth/keep", { ticket: given }, undefined, { origin, cookie });
    cookie = answer.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return answer;
  };

  assert.equal((await call("POST", "/browser/auth/ticket", {})).status, 401);
  assert.equal((await keep(await ticket(carl.access), "https://ailleurs.exemple")).status, 403);
  assert.equal((await call("OPTIONS", "/browser/auth/keep", undefined, undefined, { origin: "https://ailleurs.exemple" })).status, 403);
  const may = await call("OPTIONS", "/browser/auth/keep", undefined, undefined, { origin: HOME });
  assert.deepEqual([may.status, may.headers.get("access-control-allow-origin"), may.headers.get("access-control-allow-credentials")], [204, HOME, "true"]);

  const once = await ticket(carl.access);
  const kept = await keep(once);
  assert.equal(kept.status, 200);
  assert.match(kept.headers.get("set-cookie")!, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await keep(once)).status, 400, "un billet ne sert qu'une fois");
  assert.equal((await keep(await ticket(dina.access))).status, 200);
  assert.match(await page(), /Choisissez un compte[\s\S]*(carl|dina)@exemple\.com[\s\S]*(carl|dina)@exemple\.com/);
  assert.deepEqual((await call("GET", "/browser/account/browsers", undefined, carl.access)).body.browsers, [], "déjà dans la liste des appareils");

  // Un clic suffit, puis fermer la session du tableau de bord le retire d'ici.
  const { id } = await db.user.findUniqueOrThrow({ where: { email: "carl@exemple.com" } });
  const pick = () => fetch(`${server.url}/api/browser/auth/authorize`, {
    method: "POST", redirect: "manual", headers: { cookie }, body: new URLSearchParams({ ...Object.fromEntries(ask), step: "compte", account: String(id) }),
  });
  assert.equal((await pick()).status, 303);
  const late = await ticket(carl.access);
  await call("POST", "/browser/auth/logout", {}, carl.access);
  assert.equal((await pick()).status, 200, "il faut de nouveau le mot de passe");
  assert.ok(!(await page()).includes("carl@exemple.com"));
  assert.equal((await keep(late)).status, 400, "sa session n'existe plus");
});

// --- Les chiffres ---

test("les statistiques : par jour, par mois, par heure, sans les paiements d'essai", async () => {
  const { id: userId } = await db.user.findUniqueOrThrow({ where: { email: "dina@exemple.com" } });
  const [plan] = await db.plan.findMany({ orderBy: { rank: "asc" } });
  // Midi à Douala, il y a trois jours : loin de minuit dans les deux fuseaux.
  const noon = Math.floor((Date.now() + HOUR) / DAY) * DAY - 3 * DAY + 11 * HOUR;
  const name = new Date(noon).toISOString().slice(0, 10);
  const pay = (id: string, more: object) => db.payment.create({
    data: { id, userId, planSlug: plan!.slug, months: 1, amount: 2500, status: "payee", method: "orange", at: new Date(noon), paidAt: new Date(noon), ...more },
  });
  await pay("un", {});
  await pay("deux", { test: true });
  await pay("trois", { status: "refusee", paidAt: null });
  await pay("quatre", { method: "mtn", amount: 1000, paidAt: new Date(noon - 30 * DAY) });
  await db.purchase.create({ data: { key: "k", name: "Dina", contact: "6", place: "", lines: [], total: 700, pay: "payee", method: "mtn", paidAt: new Date(noon) } });
  await db.subscription.create({ data: { userId, planSlug: plan!.slug, startedAt: new Date(), renewsAt: new Date(Date.now() + 2 * DAY) } });
  const day = new Date(Math.floor((noon + HOUR) / DAY) * DAY);
  await db.aiUsage.create({ data: { userId, day, tokens: 9_000, requests: 4 } });
  await db.siteQuestions.create({ data: { day, asked: 2, tokens: 50 } });
  await db.aiHour.create({ data: { hour: new Date(noon), source: "compte", model: "deepseek-flash", tokens: 9_000, requests: 4 } });

  assert.equal((await call("GET", "/admin/figures?days=8", undefined, boss)).status, 400);
  assert.equal((await call("GET", "/admin/figures", undefined, (await signUp("eva")).access)).status, 403);
  const { body } = await call("GET", "/admin/figures?days=30", undefined, boss);
  assert.deepEqual([body.by, body.points.length], ["jour", 30]);
  const { accounts, ...point } = body.points.find((one: Any) => one.at === name);
  assert.deepEqual(point, { at: name, payments: 1, revenue: 2500, shop: 700, refused: 1, requests: 4, tokens: 9_000, questions: 2 });
  assert.equal(accounts, 0);
  assert.equal(body.points.at(-1).accounts, await db.user.count());
  assert.deepEqual(body.before, { accounts: 0, revenue: 1000, requests: 0 });
  assert.deepEqual(body.methods, [{ name: "orange", count: 1, amount: 2500 }, { name: "mtn", count: 1, amount: 700 }]);
  assert.deepEqual(body.plans.find((one: Any) => one.name === plan!.name), { name: plan!.name, retired: false, count: 1, amount: 2500, active: 1, trials: 0 });
  assert.equal(body.dues.reduce((sum: number, one: Any) => sum + one.count, 0), 1);
  const weekday = (new Date(noon).getUTCDay() + 6) % 7;
  assert.deepEqual([body.hours.payments[weekday][12], body.hours.ai[weekday][12], body.hours.since], [1, 4, noon], "à l'heure de Douala");
  assert.deepEqual([body.askers, body.models, body.top[0].email, body.top[0].tokens], [1, [{ name: "deepseek-flash", requests: 4, tokens: 9_000 }], "dina@exemple.com", 9_000]);

  const year = (await call("GET", "/admin/figures?days=365", undefined, boss)).body;
  assert.deepEqual([year.by, year.points.length], ["mois", 12]);
  assert.equal(year.points.reduce((sum: number, one: Any) => sum + one.revenue, 0), 3500);

  // Les chiffres seuls ne montrent personne.
  await db.user.update({ where: { email: "eva@exemple.com" }, data: { permissions: ["chiffres.voir"] } });
  const eva = (await call("POST", "/admin/auth/sign-in", { email: "eva@exemple.com", password: PASSWORD })).body.access;
  const seen = await call("GET", "/admin/figures", undefined, eva);
  assert.deepEqual([seen.status, seen.body.top], [200, null]);
  assert.ok(!JSON.stringify(seen.body).includes("dina@"));
});
