import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import type { Bill, Paid } from "../src/payments/till.js";
import { start } from "./start.js";

type Any = any;
const PASSWORD = "un bon secret";
const data = mkdtempSync(join(tmpdir(), "zendaya-ventes-"));
const till = {
  euros: true as const, bills: [] as Bill[], says: "attente" as Paid, asked: [] as unknown[],
  async start(bill: Bill) { this.bills.push(bill); return { url: "https://payer.test/page" }; },
  async check(...given: unknown[]): Promise<Paid> { this.asked = given; return this.says; },
  async probe() {},
};
let server: Awaited<ReturnType<typeof start>>;
let [boss, awa] = ["", ""];

async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(`${server.url}/api${path}`, {
    method, redirect: "manual",
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
const signUp = async (name: string): Promise<string> =>
  (await call("POST", "/browser/auth/sign-up", { name, email: `${name}@exemple.com`, password: PASSWORD, terms: true })).body.access;
const PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

before(async () => {
  server = await start({ shopDir: data, owners: [1], till });
  await signUp("boss");
  awa = await signUp("awa");
  boss = (await call("POST", "/admin/auth/sign-in", { email: "boss@exemple.com", password: PASSWORD })).body.access;
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

test("un fichier payé en ligne s'ouvre seul ; un paiement laissé n'est pas une commande", async () => {
  const pack = Buffer.concat([Buffer.from("504b0304", "hex"), Buffer.alloc(40)]);
  const { id: file } = (await call("POST", "/admin/store/files", { name: "images.zip", size: pack.length }, boss)).body;
  await call("PUT", `/admin/store/files/${file}`, { at: 0, data: pack.toString("base64") }, boss);
  const { id } = (await call("POST", "/admin/store/products", { name: "Pack d'images", price: 5000, photo: PHOTO, file }, boss)).body;
  const cap = (await call("POST", "/admin/store/products", { name: "Casquette", price: 4000, photo: PHOTO }, boss)).body.id;
  const line = (one: number) => ({ id: one, option: "", count: 1 });
  const buy = (fields: object) => call("POST", "/browser/account/purchases", { key: randomUUID(), currency: "eur", ...fields }, awa);
  const mine = async () => (await call("GET", "/browser/account/purchases", undefined, awa)).body.purchases as Any[];
  const inbox = async () => (await call("GET", "/admin/inbox", undefined, boss)).body.orders;

  const { number, url } = (await buy({ cart: [line(id)] })).body;
  assert.equal(url, "https://payer.test/page");
  const bill = till.bills.at(-1)!;
  assert.deepEqual([bill.amount, bill.euros, bill.back], [5000, 799, "https://api.test/api/payments/back/achats"]);
  assert.deepEqual([(await mine())[0].pay, (await mine())[0].lines[0].file.url, await inbox()], ["attente", null, 0]);
  assert.equal((await call("GET", "/admin/store", undefined, boss)).body.purchases.length, 0);

  // Le message reçu ne suffit pas : on redemande au service.
  assert.equal((await call("POST", "/payments/paid", { cpm_trans_id: bill.order })).status, 200);
  assert.equal((await mine())[0].pay, "attente");
  till.says = "payee";
  assert.equal((await call("POST", "/payments/paid", { cpm_trans_id: bill.order })).status, 200);
  assert.deepEqual(till.asked, [bill.order, 5000, "", 799]);
  const [bought] = await mine();
  assert.deepEqual([bought.id, bought.pay, bought.status, bought.lines[0].file.type], [number, "payee", "livree", "ZIP"]);
  assert.equal((await fetch(bought.lines[0].file.url.replace("https://api.test", server.url))).status, 200);
  const { notices } = (await call("GET", "/browser/account/notices", undefined, awa)).body;
  assert.equal(notices[0].title, "Votre achat est prêt");
  assert.equal((await call("POST", "/payments/paid", { cpm_trans_id: "0".repeat(32) })).status, 404);

  // Avec une livraison, on rappelle : rien ne se paie d'avance.
  assert.equal((await buy({ cart: [line(cap)] })).status, 400, "il faut une adresse");
  const sent = (await buy({ cart: [line(cap)], place: "Douala, Akwa" })).body;
  assert.deepEqual([sent.url, till.bills.length, await inbox()], [null, 1, 1]);
});
