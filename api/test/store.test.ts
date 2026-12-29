import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { start } from "./start.js";

type Any = any;
const PASSWORD = "un bon secret";
const data = mkdtempSync(join(tmpdir(), "zendaya-boutique-"));
let server: Awaited<ReturnType<typeof start>>;
let [boss, awa] = ["", ""];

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
let visitors = 0;
const order = async (fields: Record<string, unknown>) => {
  const body = { key: randomUUID(), name: "Lina", contact: "600000000", place: "Douala, Akwa", ...fields, cart: JSON.stringify(fields.cart) };
  const response = await fetch(`${server.url}/api/store/orders`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-real-ip": `9.9.9.${visitors += 1}` }, body: new URLSearchParams(body as Record<string, string>).toString(),
  });
  return { status: response.status, open: response.headers.get("access-control-allow-origin"), body: await response.json() as Any };
};
const PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const shirt = { name: "T-shirt Zendaya", name_en: "Zendaya T-shirt", about: "Coton.", category: "Vêtements", price: 7000, options: ["M", "L"], stock: 3, photo: PHOTO };
const desk = async () => (await call("GET", "/admin/store", undefined, boss)).body;

before(async () => {
  server = await start({ shopDir: data, owners: [1] });
  await signUp("boss");
  awa = await signUp("awa");
  boss = (await call("POST", "/admin/auth/sign-in", { email: "boss@exemple.com", password: PASSWORD })).body.access;
});
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

test("un article : l'équipe l'ajoute, sa photo est vérifiée, le site le montre", async () => {
  assert.equal((await call("POST", "/admin/store/products", shirt, awa)).status, 403);
  assert.equal((await call("GET", "/admin/store")).status, 401);
  for (const photo of [undefined, "data:image/svg+xml;base64,PHN2Zz4=", `data:image/png;base64,${Buffer.from("<script>").toString("base64")}`])
    assert.equal((await call("POST", "/admin/store/products", { ...shirt, photo }, boss)).status, 400);
  assert.equal((await call("POST", "/admin/store/products", shirt, boss)).status, 200);

  const [shown] = (await call("GET", "/store")).body.products;
  assert.deepEqual([shown.name_en, shown.price, shown.options, shown.stock], ["Zendaya T-shirt", 7000, ["M", "L"], 3]);
  const photo = await fetch(server.url + shown.photo);
  assert.deepEqual([photo.headers.get("content-type"), photo.headers.get("x-content-type-options")], ["image/png", "nosniff"]);
  assert.equal(Buffer.from(await photo.arrayBuffer()).toString("base64"), PHOTO.split(",")[1]);

  // Sans nouvelle photo, l'ancienne reste.
  await call("PUT", `/admin/store/products/${shown.id}`, { ...shirt, photo: undefined, price: 6500 }, boss);
  const [after] = (await call("GET", "/store")).body.products;
  assert.deepEqual([after.price, after.photo], [6500, shown.photo]);
});

test("une commande : les prix de la base, une seule fois, le stock à la confirmation", async () => {
  const id = (await desk()).products[0].id;
  const key = randomUUID();
  const cart = [{ id, option: "M", count: 1, price: 1 }, { id, option: "L", count: 1 }];
  const [first, again] = [await order({ key, cart, currency: "eur" }), await order({ key, cart, currency: "eur" })];
  assert.deepEqual([first.status, first.open, first.body.number], [200, "*", again.body.number]);
  const { purchases } = await desk();
  assert.equal(purchases.length, 1);
  assert.deepEqual([purchases[0].total, purchases[0].euros, purchases[0].status], [13_000, 1998, "nouvelle"]);

  assert.equal((await order({ cart: [{ id, option: "M", count: 2 }, { id, option: "L", count: 2 }] })).status, 409);
  assert.equal((await order({ cart: [{ id, option: "XXL", count: 1 }] })).status, 409);
  assert.equal((await order({ cart: [] })).status, 400);
  assert.equal((await order({ cart: [{ id, option: "M", count: -1 }] })).status, 400);
  assert.equal((await order({ cart, site: "robot" })).body.number, 0);

  const second = (await order({ cart: [{ id, option: "M", count: 2 }] })).body.number;
  const move = (number: number, status: string) => call("PUT", `/admin/store/orders/${number}`, { status }, boss);
  const stock = async () => (await desk()).products[0].stock;
  assert.equal(await stock(), 3);
  assert.equal((await call("GET", "/admin/inbox", undefined, boss)).body.orders, 2);
  assert.deepEqual([(await move(first.body.number, "confirmee")).status, await stock()], [200, 1]);
  // Plus assez : la commande reste nouvelle, et rien n'est pris.
  assert.deepEqual([(await move(second, "confirmee")).status, await stock()], [409, 1]);
  assert.deepEqual([(await move(first.body.number, "annulee")).status, await stock()], [200, 3]);
  assert.equal((await move(first.body.number, "confirmee")).status, 409);
  assert.deepEqual([(await move(second, "confirmee")).status, (await move(second, "livree")).status, await stock()], [200, 200, 1]);

  assert.equal((await call("DELETE", `/admin/store/products/${id}`, undefined, boss)).status, 200);
  assert.equal((await desk()).purchases[0].lines[0].name, "T-shirt Zendaya");
  assert.equal((await order({ cart: [{ id, option: "M", count: 1 }] })).status, 409);
});

test("un addon de Kora publié par l'équipe : en ligne tout de suite, jamais à la place d'un autre", async () => {
  const zip = Buffer.from("PK un addon").toString("base64");
  const addon = { id: "notes", name: "Notes", about: "Écrire vite.", version: "1.0", price: 0, types: ["app"], color: "#3366ff", zip };
  assert.equal((await call("POST", "/admin/addons", addon, awa)).status, 403);
  assert.equal((await call("POST", "/admin/addons", addon, boss)).status, 200);
  const live = async () => (await call("GET", "/browser/shop/addons")).body.addons as Any[];
  assert.deepEqual((await live()).map(({ id, author, version }) => [id, author, version]), [["notes", "Zendaya", "1.0"]]);
  await call("POST", "/admin/addons", { ...addon, version: "1.1" }, boss);
  assert.equal((await live())[0].version, "1.1");

  await call("POST", "/browser/shop/mine", { ...addon, id: "chez-awa" }, awa);
  assert.equal((await call("POST", "/admin/addons", { ...addon, id: "chez-awa" }, boss)).status, 409);
  const shop = (await call("GET", "/admin/shop", undefined, boss)).body;
  assert.deepEqual([shop.live.map(({ id }: Any) => id), shop.apps.map(({ id }: Any) => id)], [["notes"], ["chez-awa"]]);
  assert.equal(JSON.stringify(shop).includes("@exemple.com"), false);
  assert.equal((await call("DELETE", "/admin/addons/notes", undefined, boss)).status, 200);
  assert.deepEqual(await live(), []);
});

test("un fichier : envoyé par morceaux, vérifié, vendu à un compte, et ouvert seulement après l'achat", async () => {
  const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(3_000, "a")]);
  const send = async (name: string, bytes: Buffer) => {
    const { id } = (await call("POST", "/admin/store/files", { name, size: bytes.length }, boss)).body;
    for (let at = 0; at < bytes.length; at += 2_000)
      assert.equal((await call("PUT", `/admin/store/files/${id}`, { at, data: bytes.subarray(at, at + 2_000).toString("base64") }, boss)).status, 200);
    return id as string;
  };
  const guide = { name: "Guide de vente", price: 3000, photo: PHOTO, options: ["M"], stock: 4 };
  assert.equal((await call("POST", "/admin/store/files", { name: "page.html", size: 100 }, boss)).status, 400);
  assert.equal((await call("POST", "/admin/store/files", { name: "guide.pdf", size: 100 }, awa)).status, 403);
  assert.equal((await call("POST", "/admin/store/products", { ...guide, file: await send("faux.pdf", Buffer.alloc(50, "x")) }, boss)).status, 400);
  const cut = (await call("POST", "/admin/store/files", { name: "guide.pdf", size: pdf.length }, boss)).body.id;
  await call("PUT", `/admin/store/files/${cut}`, { at: 0, data: pdf.subarray(0, 100).toString("base64") }, boss);
  assert.equal((await call("PUT", `/admin/store/files/${cut}`, { at: 0, data: pdf.subarray(0, 100).toString("base64") }, boss)).body.received, 100, "renvoyé, il ne compte qu'une fois");
  assert.equal((await call("PUT", `/admin/store/files/${cut}`, { at: 500, data: "AAAA" }, boss)).status, 409);
  assert.equal((await call("POST", "/admin/store/products", { ...guide, file: cut }, boss)).status, 409, "pas entier");

  assert.equal((await call("POST", "/admin/store/products", { ...guide, file: await send("Guide été.pdf", pdf) }, boss)).status, 200);
  const [shown] = (await call("GET", "/store")).body.products;
  assert.deepEqual([shown.file, shown.options, shown.stock], [{ type: "PDF", size: pdf.length }, [], null]);

  const cart = [{ id: shown.id, option: "", count: 1 }];
  assert.equal((await order({ cart })).status, 409, "sans compte, pas de fichier");
  const buy = (fields = {}) => call("POST", "/browser/account/purchases", { key: randomUUID(), cart, currency: "xaf", ...fields }, awa);
  assert.equal((await buy({ cart: [{ ...cart[0], count: 2 }] })).status, 409);
  const { number, url } = (await buy()).body;
  assert.equal(url, null, "aucun moyen de paiement ouvert : l'équipe rappelle");
  const mine = async (access = awa) => (await call("GET", "/browser/account/purchases", undefined, access)).body.purchases;
  assert.deepEqual([(await mine())[0].lines[0].file.url, (await mine(boss)).length], [null, 0]);

  assert.equal((await call("PUT", `/admin/store/orders/${number}`, { status: "confirmee" }, boss)).status, 200);
  const link = ((await mine())[0].lines[0].file.url as string).replace("https://api.test", server.url);
  const got = await fetch(link);
  assert.deepEqual([got.status, got.headers.get("content-type"), got.headers.get("cache-control")], [200, "application/pdf", "no-store"]);
  assert.match(got.headers.get("content-disposition")!, /^attachment/);
  assert.ok(Buffer.from(await got.arrayBuffer()).equals(pdf));
  const part = await fetch(link, { headers: { range: "bytes=0-3" } });
  assert.deepEqual([part.status, await part.text()], [206, "%PDF"]);
  assert.equal((await fetch(link.slice(0, -3) + "abc")).status, 410);
  assert.equal((await buy()).status, 409, "déjà acheté");
  assert.equal((await call("DELETE", `/admin/store/products/${shown.id}`, undefined, boss)).status, 409, "vendu, il reste");

  // Une nouvelle version arrive aussi à ceux qui l'ont achetée ; une commande annulée referme le lien.
  const next = Buffer.concat([pdf, Buffer.from("v2")]);
  assert.equal((await call("PUT", `/admin/store/products/${shown.id}`, { name: "Guide de vente", price: 3000, file: await send("guide-2.pdf", next) }, boss)).status, 200);
  assert.equal((await (await fetch(link)).arrayBuffer()).byteLength, next.length);
  await call("PUT", `/admin/store/orders/${number}`, { status: "annulee" }, boss);
  assert.equal((await fetch(link)).status, 404);
});
