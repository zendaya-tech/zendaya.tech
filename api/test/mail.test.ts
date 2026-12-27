import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import type { Letter, Postman } from "../src/mail/mail.service.js";
import type { Bill, Paid, Till } from "../src/payments/till.js";
import { renewal } from "../src/payments/payments.service.js";
import { start } from "./start.js";

class Box implements Postman {
  letters: Letter[] = [];
  async send(letter: Letter) { this.letters.push(letter); }
  /** Le dernier e-mail pour cette adresse, attendu : il part sans faire attendre la réponse. */
  async last(to: string, subject: RegExp): Promise<Letter> {
    for (let tries = 0; tries < 100; tries += 1) {
      const found = this.letters.findLast((one) => one.to === to && subject.test(one.subject));
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`Aucun e-mail « ${subject} » pour ${to}`);
  }
  async token(to: string, subject: RegExp) {
    const { text } = await this.last(to, subject);
    return /https:\/\/dashboard\.test\/[a-z-]+#([\w-]+)/.exec(text)![1]!;
  }
}
class FakeTill implements Till {
  bills: Bill[] = [];
  says: Paid = "attente";
  async start(bill: Bill) { this.bills.push(bill); return { url: "https://payer.test/page" }; }
  async probe() {}
  async check() { return this.says; }
}

const [box, till] = [new Box(), new FakeTill()];
const data = mkdtempSync(join(tmpdir(), "zendaya-mail-"));
let server: Awaited<ReturnType<typeof start>>;
let boss = "";
before(async () => {
  server = await start({ shopDir: data, till, postman: box, owners: [1] });
  await signUp("boss");
  boss = (await call("POST", "/admin/auth/sign-in", { email: "boss@exemple.com", password: PASSWORD })).body.access;
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

type Any = any;
const PASSWORD = "un bon secret";
let visitor = 0;
async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(`${server.url}/api${path}`, {
    method, redirect: "manual",
    headers: {
      "x-real-ip": `8.8.4.${++visitor % 250}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
const signUp = async (name: string): Promise<string> =>
  (await call("POST", "/browser/auth/sign-up", { name, email: `${name}@exemple.com`, password: PASSWORD, terms: true })).body.access;
const signIn = (email: string, password = PASSWORD) => call("POST", "/browser/auth/sign-in", { email, password });

test("une adresse se vérifie par un lien qui ne sert qu'une fois", async () => {
  const awa = await signUp("awa");
  assert.equal((await call("GET", "/browser/account", undefined, awa)).body.email_verified, false);
  const token = await box.token("awa@exemple.com", /Confirme/);
  assert.equal((await call("POST", "/browser/auth/confirm-email", { token: "faux" })).status, 400);
  assert.equal((await call("POST", "/browser/auth/reset", { token, password: "un autre secret" })).status, 400, "pas pour un mot de passe");
  assert.equal((await call("POST", "/browser/auth/confirm-email", { token })).body.email, "awa@exemple.com");
  assert.equal((await call("POST", "/browser/auth/confirm-email", { token })).status, 400);
  assert.equal((await call("GET", "/browser/account", undefined, awa)).body.email_verified, true);
  assert.equal((await call("POST", "/browser/account/email/verify", {}, awa)).status, 409);
});

test("on change d'adresse avec son mot de passe, et la nouvelle doit répondre", async () => {
  const bibi = await signUp("bibi");
  await box.token("bibi@exemple.com", /Confirme/);
  const ask = (email: string, password = PASSWORD) => call("POST", "/browser/account/email", { email, password }, bibi);
  assert.equal((await ask("neuve@exemple.com", "pas le bon")).status, 403);
  assert.equal((await ask("boss@exemple.com")).status, 409);
  assert.equal((await ask("pas-une-adresse")).status, 400);
  assert.equal((await ask("Neuve@Exemple.com")).status, 200);
  assert.equal((await call("GET", "/browser/account", undefined, bibi)).body.email, "bibi@exemple.com", "rien avant le lien");
  await call("POST", "/browser/auth/confirm-email", { token: await box.token("neuve@exemple.com", /Confirme/) });
  assert.equal((await signIn("neuve@exemple.com")).status, 200);
  assert.equal((await signIn("bibi@exemple.com")).status, 401);
  await box.last("bibi@exemple.com", /a changé/);
});

test("un mot de passe oublié se remplace, sans dire qui a un compte", async () => {
  const coco = await signUp("coco");
  const [known, unknown] = [await call("POST", "/browser/auth/forgot", { email: "coco@exemple.com" }), await call("POST", "/browser/auth/forgot", { email: "personne@exemple.com" })];
  assert.deepEqual(known, unknown);
  const token = await box.token("coco@exemple.com", /Choisis/);
  assert.ok(!box.letters.some(({ to }) => to === "personne@exemple.com"));
  assert.equal((await call("POST", "/browser/auth/reset", { token, password: "court" })).status, 400);
  assert.equal((await call("POST", "/browser/auth/reset", { token, password: "un autre secret" })).status, 200, "un refus n'use pas le lien");
  assert.equal((await call("POST", "/browser/auth/reset", { token, password: "encore un autre" })).status, 400);
  assert.equal((await call("GET", "/browser/account", undefined, coco)).status, 401, "tous les appareils sortent");
  assert.equal((await signIn("coco@exemple.com")).status, 401);
  assert.equal((await signIn("coco@exemple.com", "un autre secret")).status, 200);
});

test("les autres appareils se déconnectent d'un coup, et les données s'emportent", async () => {
  const dada = await signUp("dada");
  const other = (await signIn("dada@exemple.com")).body.access;
  assert.equal((await call("DELETE", "/browser/account/sessions", undefined, dada)).status, 200);
  assert.equal((await call("GET", "/browser/account", undefined, other)).status, 401);
  const { status, body } = await call("GET", "/browser/account/export", undefined, dada);
  assert.equal(status, 200);
  assert.equal(body.account.email, "dada@exemple.com");
  assert.doesNotMatch(JSON.stringify(body), /"(password|totp|access|refresh|content|token)"/);
  assert.equal((await call("GET", "/browser/account/export")).status, 401);
});

test("un abonnement payé s'ouvre une fois, même confirmé deux fois", async () => {
  const eve = await signUp("eve");
  const buy = (body: object) => call("POST", "/browser/account/payments", body, eve);
  assert.equal((await buy({ plan: "serval", months: 0 })).status, 400);
  assert.equal((await buy({ plan: "licorne", months: 1 })).status, 404);
  const { body } = await buy({ plan: "serval", months: 3 });
  assert.equal(body.url, "https://payer.test/page");
  assert.deepEqual([till.bills.at(-1)!.amount, till.bills.at(-1)!.order], [7_500, body.payment]);
  const notify = async () => {
    const answer = await fetch(`${server.url}/api/payments/paid`, { method: "POST", body: new URLSearchParams({ cpm_trans_id: body.payment }) });
    assert.equal(answer.status, 200);
  };
  const plan = async () => (await call("GET", "/browser/account/subscription", undefined, eve)).body.subscription;

  await notify();
  assert.equal(await plan(), null, "un message reçu ne suffit pas");
  till.says = "payee";
  await Promise.all([notify(), notify(), notify()]);
  const mine = await plan();
  assert.equal(mine.plan, "serval");
  assert.ok(Math.abs(mine.renews_at - renewal(new Date(), null, { price: 2_500 } as never, 3).getTime()) < 60_000, "trois mois, pas neuf");

  // Le même abonnement se prolonge à partir de son échéance, sans attendre la notification.
  await buy({ plan: "serval", months: 1 });
  const { payments, open } = (await call("GET", "/browser/account/payments", undefined, eve)).body;
  assert.deepEqual([open, payments.map((one: Any) => one.status)], [true, ["payee", "payee"]]);
  assert.ok((await plan()).renews_at > mine.renews_at + 27 * 86_400_000);
  await box.last("eve@exemple.com", /Paiement reçu/);

  const listed = (await call("GET", "/admin/payments", undefined, boss)).body;
  assert.deepEqual([listed.total, listed.payments[0].user.email], [2, "eve@exemple.com"]);
  assert.equal((await call("GET", "/admin/metrics", undefined, boss)).body.revenue, 10_000);
  // Le compte part, la comptabilité reste.
  await call("POST", "/browser/account/delete", { password: PASSWORD }, eve);
  assert.equal((await call("GET", "/admin/payments", undefined, boss)).body.payments[0].user, null);
  till.says = "attente";
});

test("changer d'offre convertit les jours déjà payés", () => {
  const now = new Date("2026-01-31T12:00:00Z"), day = 86_400_000;
  const plan = (slug: string, price: number) => ({ slug, price }) as never;
  const mine = (slug: string, price: number, days: number) => ({ planSlug: slug, renewsAt: new Date(now.getTime() + days * day), plan: { price } }) as never;
  assert.equal(renewal(now, null, plan("a", 100), 1).toISOString(), "2026-02-28T12:00:00.000Z");
  assert.equal(renewal(now, mine("a", 100, -5), plan("a", 100), 1).toISOString(), "2026-02-28T12:00:00.000Z", "échue : repart d'aujourd'hui");
  assert.equal(renewal(now, mine("a", 100, 20), plan("b", 200), 1).toISOString(), "2026-03-10T12:00:00.000Z", "vingt jours en valent dix");
});

test("la console vérifie la boutique et déconnecte un compte", async () => {
  const fred = await signUp("fred");
  const zip = Buffer.from("PK\u0003\u0004 une application");
  await call("POST", "/browser/shop/mine", { id: "ma-caisse", name: "Ma caisse", price: 0, version: "1", zip: zip.toString("base64") }, fred);
  const [app] = (await call("GET", "/admin/shop", undefined, boss)).body.apps;
  assert.deepEqual([app.id, app.author, app.sha256.length], ["ma-caisse", "fred", 64]);
  assert.equal((await call("GET", "/admin/shop/ma-caisse", undefined, boss)).body.zip, zip.toString("base64"));
  assert.equal((await call("POST", "/admin/shop/ma-caisse", { accept: true, sha256: "0".repeat(64) }, boss)).status, 409);
  assert.equal((await call("POST", "/admin/shop/ma-caisse", { accept: true, sha256: app.sha256 }, boss)).status, 200);
  assert.equal((await call("GET", "/browser/shop/addons")).body.addons.some((one: Any) => one.id === "ma-caisse"), true);
  const [entry] = (await call("GET", "/admin/audit", undefined, boss)).body.entries;
  assert.deepEqual([entry.action, entry.target], ["Application Kora acceptée", "ma-caisse"]);

  const id = (await call("GET", "/admin/users?q=fred", undefined, boss)).body.users[0].id;
  assert.equal((await call("DELETE", `/admin/users/${id}/sessions`, undefined, boss)).body.sessions, 0);
  assert.equal((await call("GET", "/browser/account", undefined, fred)).status, 401);
});

test("les offres sont publiques", async () => {
  const response = await fetch(`${server.url}/api/plans`);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual((await response.json() as Any).plans.map((one: Any) => one.slug).slice(0, 2), ["serval", "caracal"]);
});
