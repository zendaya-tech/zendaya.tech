import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { KEPT_DAYS, quote, quoted, reduced } from "../src/store/prices.js";
import { start } from "./start.js";

type Any = any;
const PASSWORD = "un bon secret";
const data = mkdtempSync(join(tmpdir(), "zendaya-revendeurs-"));
const PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PDF = `data:application/pdf;base64,${Buffer.from("%PDF-1.4 acte de naissance").toString("base64")}`;
let server: Awaited<ReturnType<typeof start>>;
let db: PrismaService;
let [boss, awa, bea] = ["", "", ""];
let shirt = 0;

async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(`${server.url}/api${path}`, {
    method, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
const signUp = async (name: string): Promise<string> =>
  (await call("POST", "/browser/auth/sign-up", { name, email: `${name}@exemple.com`, password: PASSWORD, terms: true })).body.access;
const idOf = async (name: string) => (await db.user.findUniqueOrThrow({ where: { email: `${name}@exemple.com` } })).id;
const product = (fields: object = {}) => ({ name: "T-shirt", price: 10_000, photo: PHOTO, resale_off: 10, resale_cut: 20, ...fields });
const buy = (access: string, fields: object = {}, line: object = {}) =>
  call("POST", "/browser/account/purchases", { key: randomUUID(), cart: [{ id: shirt, option: "", count: 1, ...line }], place: "Douala, Akwa", ...fields }, access);
const move = (id: number, status: string) => call("PUT", `/admin/store/orders/${id}`, { status }, boss);
const mine = async (access = awa) => (await call("GET", "/browser/account/reseller", undefined, access)).body;

before(async () => {
  server = await start({ shopDir: data, owners: [1] });
  db = server.app.get(PrismaService);
  await signUp("boss");
  awa = await signUp("awa");
  bea = await signUp("bea");
  boss = (await call("POST", "/admin/auth/sign-in", { email: "boss@exemple.com", password: PASSWORD })).body.access;
  shirt = (await call("POST", "/admin/store/products", product(), boss)).body.id;
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

test("un prix promis ne s'invente pas, et ne vaut que trente jours", () => {
  const key = randomBytes(32);
  const today = Math.floor(Date.now() / 86_400_000);
  const kept = quote(key, 7, 2500);
  assert.equal(quoted(key, 7, kept), 2500);
  assert.equal(quoted(key, 8, kept), null, "le prix d'un autre article");
  assert.equal(quoted(key, 7, kept.replace("2500", "1")), null);
  assert.equal(quoted(randomBytes(32), 7, kept), null);
  assert.equal(quoted(key, 7, quote(key, 7, 2500, today - KEPT_DAYS)), 2500);
  assert.equal(quoted(key, 7, quote(key, 7, 2500, today - KEPT_DAYS - 1)), null);
  assert.equal(quoted(key, 7, quote(key, 7, 2500, today + 1)), null);
  for (const text of ["", "2500", "a.b.c", `2500.${today}.é`]) assert.equal(quoted(key, 7, text), null, text);
  assert.deepEqual([reduced(10_000, 10), reduced(999, 5), reduced(1, 50)], [9000, 949, 1]);
});

test("devenir revendeur : un achat, une identité vérifiée, des pièces effacées après la décision", async () => {
  const ask = (fields: object = {}, access = awa) => call("POST", "/browser/account/reseller", { name: "Awa Ngo", city: "Douala", phone: "672 00 59 34", front: PHOTO, birth: PDF, ...fields }, access);
  assert.deepEqual([(await mine()).state, (await mine()).eligible], [null, false]);
  assert.equal((await ask()).status, 409, "rien acheté encore");
  const first = (await buy(awa)).body.number;
  assert.equal((await mine()).eligible, false, "une commande à rappeler n'est pas un achat");
  await move(first, "confirmee");
  assert.equal((await mine()).eligible, true);

  assert.equal((await ask({ birth: "" })).status, 400);
  assert.equal((await ask({ front: "data:image/png;base64,PHN2Zz48L3N2Zz4=" })).status, 400, "un SVG déguisé");
  assert.equal((await ask({ phone: "" })).status, 400);
  assert.equal((await ask()).status, 200);
  assert.equal((await ask()).status, 409, "une seule demande");
  const id = await idOf("awa");
  const kept = await db.resellerDocument.findMany({ where: { userId: id } });
  assert.deepEqual(kept.map(({ kind }) => kind).sort(), ["naissance", "recto"]);
  assert.ok(kept.every(({ content }) => !Buffer.from(content).includes("PDF") && !Buffer.from(content).includes("iVBOR")), "chiffrées");
  assert.equal((await mine()).code, null);
  assert.equal((await call("GET", "/admin/inbox", undefined, boss)).body.resellers, 1);

  // Seule la bonne permission voit les pièces, et chaque regard s'écrit au journal.
  const give = async (name: string, permissions: string[]) => call("PUT", `/admin/users/${await idOf(name)}/access`, { admin: false, roles: [], permissions }, boss);
  await signUp("compta");
  await give("compta", ["revendeurs.payer"]);
  const compta = (await call("POST", "/admin/auth/sign-in", { email: "compta@exemple.com", password: PASSWORD })).body.access;
  assert.deepEqual((await call("GET", "/admin/resellers", undefined, compta)).body.resellers[0].documents, []);
  assert.equal((await call("GET", `/admin/resellers/${id}/documents/recto`, undefined, compta)).status, 403);
  assert.equal((await call("PUT", `/admin/resellers/${id}`, { state: "valide" }, compta)).status, 403);
  await give("compta", ["journal.voir"]);
  assert.equal((await call("GET", "/admin/resellers", undefined, compta)).status, 403);
  const paper = await call("GET", `/admin/resellers/${id}/documents/recto`, undefined, boss);
  assert.deepEqual([paper.body.type, `data:image/png;base64,${paper.body.data}`], ["image/png", PHOTO]);
  assert.equal(await db.auditEntry.count({ where: { action: "Pièce d'identité regardée" } }), 1);

  const decide = (body: object) => call("PUT", `/admin/resellers/${id}`, body, boss);
  assert.equal((await decide({ state: "refuse" })).status, 400, "un refus s'explique");
  assert.equal((await decide({ state: "suspendu", note: "?" })).status, 409);
  assert.equal((await decide({ state: "refuse", note: "Photo floue." })).status, 200);
  assert.deepEqual([(await mine()).state, (await mine()).note, await db.resellerDocument.count()], ["refuse", "Photo floue.", 0]);
  assert.equal((await ask({ back: PHOTO })).status, 200, "on peut refaire sa demande");
  assert.equal((await decide({ state: "valide" })).status, 200);
  assert.equal(await db.resellerDocument.count(), 0);
  assert.equal((await decide({ state: "valide" })).status, 409);
  assert.match((await mine()).code, /^[A-Z2-9]{7}$/);
  assert.equal((await call("GET", "/browser/account/notices", undefined, awa)).body.notices[0].title, "Vous êtes revendeur Zendaya");
});

test("un code : une réduction au client, une commission au revendeur, trois achats par compte", async () => {
  const { code, products } = await mine();
  assert.deepEqual([products[0].client, products[0].gain], [9000, 1800]);
  assert.deepEqual((await call("GET", `/store/resellers/${code}`)).body, { valid: true });
  assert.deepEqual((await call("GET", "/store/resellers/AAAAAAA")).body, { valid: false });
  const check = async (access: string, wanted = code) => (await call("GET", `/browser/account/purchases/codes/${wanted}`, undefined, access)).body.message;
  assert.equal(await check(bea), "");
  assert.match(await check(awa), /votre propre code/);
  assert.match(await check(bea, "AAAAAAA"), /n'existe pas/);
  assert.equal((await buy(awa, { reseller: code })).status, 409);
  assert.equal((await call("POST", "/store/orders", { key: randomUUID(), cart: JSON.stringify([{ id: shirt, option: "", count: 1 }]), name: "Léo", contact: "672005934", place: "Buea", reseller: code })).status, 409, "sans compte, on ne peut pas compter");
  assert.equal((await buy(bea, { reseller: code, total: 10_000 })).status, 409, "le total montré doit être le bon");

  // Cinq onglets à la fois : trois passent.
  const answers = await Promise.all(Array.from({ length: 5 }, () => buy(bea, { reseller: code.toLowerCase(), total: 9000 })));
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 200, 200, 409, 409]);
  assert.equal((await call("GET", "/browser/account/purchases/methods", undefined, bea)).body.reseller_uses, 0);
  assert.equal((await buy(bea)).status, 200, "sans code, on achète toujours");
  const [one, two, three] = answers.filter(({ status }) => status === 200).map(({ body }) => body.number) as number[];
  assert.deepEqual((({ total, saved, commission }) => [total, saved, commission])(await db.purchase.findUniqueOrThrow({ where: { id: one } })), [9000, 1000, 1800]);
  await move(three!, "annulee");
  assert.equal(await check(bea), "", "une commande annulée rend son tour");

  // La commission vient avec la livraison.
  assert.deepEqual((({ earned, coming, available }) => [earned, coming, available])((await mine()).balance), [0, 3600, 0]);
  for (const id of [one!, two!]) { await move(id, "confirmee"); await move(id, "livree"); }
  assert.deepEqual((({ earned, coming, available }) => [earned, coming, available])((await mine()).balance), [3600, 0, 3600]);
  assert.ok(!JSON.stringify(await mine()).includes("bea"), "le revendeur ne sait pas qui a acheté");

  const out = (amount: number) => call("POST", "/browser/account/reseller/payouts", { amount, phone: "672005934" }, awa);
  assert.equal((await out(500)).status, 400);
  assert.equal((await out(3601)).status, 409);
  assert.deepEqual((await Promise.all([out(2000), out(2000)])).map(({ status }) => status).sort(), [200, 409], "pas deux fois le même argent");
  const [payout] = (await call("GET", "/admin/resellers", undefined, boss)).body.payouts;
  assert.equal(payout.phone, "237672005934");
  assert.equal((await call("PUT", `/admin/resellers/payouts/${payout.id}`, { state: "refuse" }, boss)).status, 400);
  assert.equal((await call("PUT", `/admin/resellers/payouts/${payout.id}`, { state: "paye", note: "MP123" }, boss)).status, 200);
  assert.equal((await call("PUT", `/admin/resellers/payouts/${payout.id}`, { state: "refuse", note: "non" }, boss)).status, 409);
  assert.deepEqual((({ paid, asked, available }) => [paid, asked, available])((await mine()).balance), [2000, 0, 1600]);

  await call("PUT", `/admin/resellers/${await idOf("awa")}`, { state: "suspendu", note: "Un contrôle est en cours." }, boss);
  assert.match(await check(bea), /ne sert plus/);
  assert.equal((await out(1600)).status, 403);
});

test("le prix du jour où l'article entre au panier reste, et chacun retrouve l'historique", async () => {
  const edit = (price: number) => call("PUT", `/admin/store/products/${shirt}`, product({ price, photo: "" }), boss);
  const kept = (await call("GET", "/store")).body.products[0].quote;
  await edit(15_000);
  const paid = async (line: object) => (await db.purchase.findUniqueOrThrow({ where: { id: (await buy(bea, {}, line)).body.number } })).total;
  assert.equal(await paid({ quote: kept }), 10_000);
  assert.equal(await paid({}), 15_000);
  assert.equal(await paid({ quote: kept.replace("10000", "1") }), 15_000, "un prix inventé ne compte pas");
  await edit(8000);
  await edit(8000);
  assert.equal(await paid({ quote: kept }), 8000, "s'il a baissé, on paie le moins cher");
  const [last] = (await call("GET", "/browser/account/purchases", undefined, bea)).body.purchases;
  assert.deepEqual([last.lines[0].price, last.lines[0].now, last.lines[0].prices.map(({ price }: Any) => price)], [8000, 8000, [10_000, 15_000, 8000]]);
  assert.deepEqual((await call("GET", "/admin/store", undefined, boss)).body.products[0].prices.map(({ price }: Any) => price), [8000, 15_000, 10_000]);
});

test("un article s'annonce avant de se vendre, puis peut manquer de stock", async () => {
  const save = (fields: object, id?: number) => call(id ? "PUT" : "POST", `/admin/store/products${id ? `/${id}` : ""}`, product({ name: "Casquette", ...fields }), boss);
  assert.equal((await save({ price: 0 })).status, 400, "un article en vente a un prix");
  assert.equal((await save({ state: "perdu" })).status, 400);
  const { id } = (await save({ price: 0, state: "bientot" })).body;
  const shown = async () => (await call("GET", "/store")).body.products.find((one: Any) => one.id === id);
  assert.deepEqual([(await shown()).state, (await shown()).quote], ["bientot", ""]);
  assert.equal((await buy(bea, {}, { id })).body.error, "Casquette n'est pas encore en vente.");
  await save({ price: 4000 }, id);
  assert.equal((await buy(bea, {}, { id })).status, 200);
  await save({ price: 4000, state: "fini" }, id);
  assert.equal((await buy(bea, {}, { id })).body.error, "Casquette est épuisé.");
  assert.equal((await shown()).state, "fini", "il reste dans la boutique");
  const known = (await call("GET", "/admin/store", undefined, boss)).body.products.find((one: Any) => one.id === id);
  assert.deepEqual(known.prices.map(({ price }: Any) => price), [4000], "zéro n'est pas un prix");
});
