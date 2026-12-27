import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";
import type { Bill, Paid, Till } from "../src/payments/till.js";
import { start } from "./start.js";

/** Une caisse qui répond ce qu'on lui dit. */
class FakeTill implements Till {
  bills: Bill[] = [];
  says: Paid = "attente";
  async start(bill: Bill) { this.bills.push(bill); return { url: "https://payer.test/page" }; }
  async probe() {}
  async check() { return this.says; }
}
const till = new FakeTill();
const data = mkdtempSync(join(tmpdir(), "zendaya-apps-"));
let server: Awaited<ReturnType<typeof start>>;
let [root, judge] = ["", ""];
before(async () => {
  server = await start({ shopDir: data, till, owners: [1] });
  root = server.url;
  judge = await person("Juge");
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

type Any = any;
async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(`${root}/api/browser${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
let count = 0;
/** Le premier compte, le numéro 1, vérifie la boutique. */
async function person(name: string): Promise<string> {
  const ip = `9.9.9.${++count}`;
  const response = await fetch(`${root}/api/browser/auth/sign-up`, {
    method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip },
    body: JSON.stringify({ name, email: `${name.toLowerCase()}@exemple.com`, password: "un bon secret", terms: true, device: "Essai" }),
  });
  assert.equal(response.status, 200);
  return (await response.json() as Any).access;
}
const row = (id: string, value: unknown, changed = Date.now(), kind = "ventes") => ({ kind, id, made: changed, changed, value });
const sync = (who: string, team: number | null, after: number, changes: unknown[] = [], app = "caisse") =>
  call("POST", "/apps/sync", { app, team, after, changes }, who);

test("les données suivent d'un appareil à l'autre, la plus récente gagne", async () => {
  const awa = await person("Awa"), now = Date.now();
  const first = (await sync(awa, null, 0, [row("a", { n: 1 }, now - 100), row("b", { n: 2 }, now - 100)])).body;
  assert.deepEqual([first.rows.length, first.seq, first.more], [2, 2, false]);
  // Un autre appareil, en retard, ne remplace pas ce qui est plus neuf.
  const late = (await sync(awa, null, first.seq, [row("a", { n: 0 }, now - 500)])).body;
  assert.deepEqual(late.rows.map((r: Any) => r.value), [{ n: 1 }]);
  await sync(awa, null, first.seq, [row("b", null, now)]);
  const seen = (await sync(awa, null, first.seq)).body;
  assert.deepEqual(seen.rows.map((r: Any) => [r.id, r.value]), [["b", null]]);
  // Une autre application, une autre personne : rien.
  assert.equal((await sync(awa, null, 0, [], "autre")).body.rows.length, 0);
  assert.equal((await sync(await person("Curieux"), null, 0)).body.rows.length, 0);
  assert.equal((await sync(awa, null, 0, [{ kind: "x" }])).status, 400);
});

test("dans une équipe, chacun ne fait que ce que permet son rôle", async () => {
  const [chef, seller, other] = [await person("Chef"), await person("Vendeur"), await person("Autre")];
  const roles = { vendeur: ["lire", "ajouter"], compteur: ["ajouter"] };
  const team = (await call("POST", "/teams", { app: "caisse", name: "Boutique", roles }, chef)).body;
  assert.equal((await sync(other, team.id, 0)).status, 404);
  const { code } = (await call("POST", `/teams/${team.id}/invites`, { role: "vendeur" }, chef)).body;
  assert.equal((await call("POST", "/teams/join", { app: "momo", code }, seller)).status, 409);
  // Au téléphone, le code suffit.
  assert.equal((await call("POST", "/teams/join", { code: code.toLowerCase() }, seller)).body.role, "vendeur");
  assert.equal((await call("POST", "/teams/join", { app: "caisse", code }, other)).status, 404);
  assert.equal((await call("POST", `/teams/${team.id}/invites`, { role: "vendeur" }, seller)).status, 403);

  const now = Date.now();
  const waiting = call("GET", `/teams/${team.id}/wait?after=0`, undefined, chef);
  await sync(seller, team.id, 0, [row("v1", { total: 500 }, now - 50)]);
  assert.deepEqual((await waiting).body, { news: true });
  const refused = (await sync(seller, team.id, 1, [row("v1", { total: 1 }, now)])).body;
  assert.deepEqual(refused.refused, [{ kind: "ventes", id: "v1" }]);
  // Il reçoit la bonne valeur, pour remettre la sienne.
  assert.deepEqual(refused.rows.map((r: Any) => [r.value.total, r.by]), [[500, "Vendeur"]]);
  assert.equal((await sync(seller, team.id, 1, [row("v1", null, now)])).body.refused.length, 1);
  assert.equal((await sync(chef, team.id, 1, [row("v1", { total: 600 }, now)])).body.refused.length, 0);

  // Sans « lire », on ne voit que les siennes.
  const blind = (await call("POST", `/teams/${team.id}/invites`, { role: "compteur" }, chef)).body.code;
  await call("POST", "/teams/join", { code: blind }, other);
  assert.equal((await sync(other, team.id, 0)).body.rows.length, 0);
  const people = (await call("GET", "/teams?app=caisse", undefined, chef)).body.team.members;
  const him = people.find((one: Any) => one.name === "Vendeur");
  assert.equal((await call("DELETE", `/teams/${team.id}/members/${him.id}`, undefined, chef)).status, 200);
  assert.equal((await sync(seller, team.id, 0)).status, 404);
});

test("une application va sur le téléphone de l'équipe, pas ailleurs", async () => {
  const [chef, seller, other] = [await person("Patron"), await person("Aide"), await person("Passant")];
  const pack = { name: "Caisse", manifest: { name: "Caisse" }, files: { "addon.js": "1" } };
  assert.equal((await call("PUT", "/apps/package?app=caisse", pack, chef)).status, 200);
  assert.equal((await call("PUT", "/apps/package?app=caisse", { name: "x" }, chef)).status, 400);
  const team = (await call("POST", "/teams", { app: "caisse", name: "B", roles: { aide: ["lire"] } }, chef)).body;
  const { code } = (await call("POST", `/teams/${team.id}/invites`, { role: "aide" }, chef)).body;
  await call("POST", "/teams/join", { code }, seller);
  assert.equal((await call("GET", "/apps", undefined, seller)).body.apps[0].mine, 0);
  assert.deepEqual((await call("GET", "/apps/package?app=caisse", undefined, seller)).body, pack);
  assert.equal((await call("GET", "/apps/package?app=caisse", undefined, other)).status, 404);
});

test("rien ne se vend sans vérification ni paiement confirmé", async () => {
  const [maker, buyer] = [await person("Auteur"), await person("Acheteur")];
  const zip = Buffer.from("PK essai"), sha256 = createHash("sha256").update(zip).digest("hex");
  const offer = { id: "taxi", name: "Taxi", about: "Mes courses", price: 1000, version: "1.0", zip: zip.toString("base64"),
    types: ["app", "theme"], color: "#d9a300", icon: "<svg></svg>" };
  assert.equal((await call("POST", "/shop/mine", { ...offer, price: 50 }, maker)).status, 400);
  assert.equal((await call("POST", "/shop/mine", { ...offer, icon: "<script>" }, maker)).status, 400);
  assert.equal((await call("POST", "/shop/mine", offer, maker)).status, 200);
  assert.equal((await call("GET", "/shop/addons")).body.addons.length, 0);
  assert.equal((await call("GET", "/shop/waiting", undefined, maker)).status, 403);
  assert.equal((await call("GET", "/shop/waiting", undefined, judge)).body.apps.length, 1);
  assert.equal((await call("POST", "/shop/waiting/taxi", { accept: true, sha256: "0" }, judge)).status, 409);
  assert.equal((await call("POST", "/shop/waiting/taxi", { accept: true, sha256 }, judge)).status, 200);
  assert.equal((await call("GET", "/shop/addons")).body.addons[0].price, 1000);
  const { types, color, icon } = (await call("GET", "/shop/addons")).body.addons[0];
  assert.deepEqual({ types, color, icon }, { types: ["app", "theme"], color: "#d9a300", icon: "<svg></svg>" });

  assert.equal((await call("GET", "/shop/addons/taxi", undefined, buyer)).status, 402);
  assert.equal((await call("POST", "/shop/addons/taxi/reviews", { stars: 5, text: "" }, buyer)).status, 403);
  const { order, url } = (await call("POST", "/shop/addons/taxi/buy", {}, buyer)).body;
  assert.equal(url, "https://payer.test/page");
  assert.equal(till.bills[0]!.amount, 1000);
  // Un faux message « c'est payé » ne suffit pas.
  const notify = () => fetch(`${root}/api/browser/shop/paid`, { method: "POST", body: new URLSearchParams({ cpm_trans_id: order }) });
  await notify();
  assert.equal((await call("GET", "/shop/addons/taxi", undefined, buyer)).status, 402);
  till.says = "payee";
  await notify();
  assert.equal((await call("GET", `/shop/orders/${order}`, undefined, buyer)).body.status, "payee");
  assert.equal((await call("GET", `/shop/orders/${order}`, undefined, maker)).status, 404);
  assert.equal((await call("GET", "/shop/addons/taxi", undefined, buyer)).status, 200);
  assert.equal((await call("POST", "/shop/addons/taxi/reviews", { stars: 4, text: "Bien" }, buyer)).status, 200);
  assert.equal((await call("GET", "/shop/addons")).body.addons[0].stars, 4);
  assert.equal((await call("GET", "/shop/mine", undefined, maker)).body.apps[0].earned, 1000);
});

test("la page du téléphone sert tous ses fichiers, avec le même kora.js que Kora", async () => {
  for (const name of ["", "app.js", "base.js", "draw.js", "frame.js", "kora.js", "sw.js", "style.css", "icone.svg", "app.webmanifest"]) {
    const response = await fetch(`${root}/telephone/${name}`);
    assert.equal(response.status, 200, name);
    assert.match(response.headers.get("content-security-policy")!, /connect-src 'self'(;|$)/);
  }
  assert.equal((await fetch(`${root}/telephone/..%2fpackage.json`)).status, 404);
  assert.match(readFileSync("telephone/kora.js", "utf8"), /subscribe/);
});
