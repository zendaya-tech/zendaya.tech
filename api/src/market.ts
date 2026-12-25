/**
 * La boutique ouverte : chacun propose ses applications, Zendaya les vérifie
 * avant de les montrer, et elles se donnent ou se vendent. Les addons du
 * dossier `boutique` restent, à côté.
 */

import { createHash, randomUUID } from "node:crypto";
import { Refusal } from "./http.ts";
import type { Till } from "./pay.ts";
import type { Shop } from "./shop.ts";
import type { Store } from "./store.ts";

const MAX_ZIP = 5_000_000;
const MAX_PRICE = 500_000;
const MAX_WAITING = 10;
const DAY = 24 * 3_600_000;

type Listing = {
  id: string; seller: number; name: string; about: string; price: number; version: string; sha256: string | null;
  zip: Uint8Array | null; next: string | null; next_zip: Uint8Array | null; note: string | null; at: number;
};
type Offer = { name: string; about: string; price: number; version: string };
type Order = { id: string; app: string; user_id: number; amount: number; status: string; at: number };

export class Market {
  store: Store;
  shop: Shop;
  till: Till | null;
  admins: Set<number>;

  /** `admins` : des numéros de compte, une adresse e-mail n'étant pas vérifiée. */
  constructor(store: Store, shop: Shop, till: Till | null, admins: number[]) {
    [this.store, this.shop, this.till, this.admins] = [store, shop, till, new Set(admins)];
  }

  get #db() {
    return this.store.db;
  }

  #listing(id: string): Listing {
    const row = this.#db.prepare("SELECT * FROM listings WHERE id = ?").get(id) as Listing | undefined;
    if (!row) throw new Refusal(404, "Cette application n'est pas dans la boutique.");
    return row;
  }

  #owns(user: number, item: Listing): boolean {
    return item.price === 0 || item.seller === user || this.admins.has(user)
      || !!this.#db.prepare("SELECT 1 FROM orders WHERE app = ? AND user_id = ? AND status = 'payee'").get(item.id, user);
  }

  // --- Regarder ---

  async list() {
    const stars = new Map(this.#db.prepare("SELECT app, avg(stars) AS stars, count(*) AS reviews FROM reviews GROUP BY app").all()
      .map((row) => [String(row.app), { stars: Math.round(Number(row.stars) * 10) / 10, reviews: Number(row.reviews) }]));
    const told = (id: string) => stars.get(id) ?? { stars: 0, reviews: 0 };
    const house = (await this.shop.list().catch(() => [])).map((item) => ({ ...item, price: 0, ...told(item.id) }));
    const people = this.#db.prepare(`SELECT listings.id, listings.name, about, users.name AS author, version, sha256, price
      FROM listings JOIN users ON users.id = seller WHERE zip IS NOT NULL ORDER BY at DESC LIMIT 500`).all();
    return [...house, ...people.map((item) => ({ ...item, ...told(String(item.id)) }))];
  }

  async file(user: number | null, id: string): Promise<Buffer> {
    if ((await this.shop.list().catch(() => [])).some((item) => item.id === id)) return this.shop.file(id);
    const item = this.#listing(id);
    if (!item.zip) throw new Refusal(404, "Cette application n'est pas dans la boutique.");
    if (item.price > 0 && (user === null || !this.#owns(user, item)))
      throw new Refusal(402, "Cette application s'achète d'abord.");
    return Buffer.from(item.zip);
  }

  // --- Proposer ---

  async submit(user: number, id: string, offer: Offer, zip: Buffer) {
    if (!/^[a-z0-9-]{1,60}$/.test(id)) throw new Refusal(400, "Le dossier de l'application : a-z, 0-9 et - seulement.");
    if (!Number.isInteger(offer.price) || offer.price < 0 || offer.price > MAX_PRICE || offer.price % 5 !== 0)
      throw new Refusal(400, `Le prix : de 0 à ${MAX_PRICE} F, par 5 F.`);
    if (offer.price > 0 && offer.price < 100) throw new Refusal(400, "Le plus petit prix est 100 F.");
    if (zip.length > MAX_ZIP || zip.subarray(0, 2).toString() !== "PK") throw new Refusal(400, "Une archive .zip de 5 Mo au plus.");
    if ((await this.shop.list().catch(() => [])).some((item) => item.id === id)) throw new Refusal(409, "Ce nom est déjà pris dans la boutique.");
    const old = this.#db.prepare("SELECT seller FROM listings WHERE id = ?").get(id);
    if (old && old.seller !== user) throw new Refusal(409, "Ce nom est déjà pris dans la boutique.");
    const waiting = this.#db.prepare("SELECT count(*) AS n FROM listings WHERE seller = ? AND next_zip IS NOT NULL AND id <> ?").get(user, id);
    if (Number(waiting?.n) >= MAX_WAITING) throw new Refusal(409, "Attends qu'on ait vérifié tes autres applications.");
    // Rien de neuf ne se voit, ni le prix ni le texte, avant la vérification.
    this.#db.prepare(`INSERT INTO listings (id, seller, name, about, price, version, next, next_zip, at)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
      ON CONFLICT DO UPDATE SET next = ?7, next_zip = ?8, note = NULL`)
      .run(id, user, offer.name, offer.about, offer.price, offer.version, JSON.stringify(offer), zip, Date.now());
    return this.mine(user);
  }

  mine(user: number) {
    return this.#db.prepare(`SELECT id, name, price, version, note, zip IS NOT NULL AS live, next_zip IS NOT NULL AS waiting,
      (SELECT count(*) FROM orders WHERE app = listings.id AND status = 'payee') AS sales,
      (SELECT coalesce(sum(amount), 0) FROM orders WHERE app = listings.id AND status = 'payee') AS earned
      FROM listings WHERE seller = ? ORDER BY at DESC`).all(user);
  }

  /** On garde la fiche si elle a été vendue : ses acheteurs y ont droit. */
  withdraw(user: number, id: string) {
    const item = this.#listing(id);
    if (item.seller !== user) throw new Refusal(403, "Cette application n'est pas à toi.");
    if (this.#db.prepare("SELECT 1 FROM orders WHERE app = ? AND status = 'payee'").get(id))
      throw new Refusal(409, "Des gens l'ont achetée : elle reste. Écris-nous pour l'arrêter.");
    this.#db.prepare("DELETE FROM listings WHERE id = ?").run(id);
  }

  // --- Vérifier ---

  #judge(user: number) {
    if (!this.admins.has(user)) throw new Refusal(403, "Réservé à l'équipe de Zendaya.");
  }

  waiting(user: number) {
    this.#judge(user);
    return this.#db.prepare(`SELECT listings.id, next, users.name AS author, zip IS NOT NULL AS live
      FROM listings JOIN users ON users.id = seller WHERE next_zip IS NOT NULL ORDER BY at`).all()
      .map(({ next, ...row }) => ({ ...row, ...(JSON.parse(String(next)) as Offer) }));
  }

  waitingFile(user: number, id: string): Buffer {
    this.#judge(user);
    const { next_zip } = this.#listing(id);
    if (!next_zip) throw new Refusal(404, "Rien à vérifier ici.");
    return Buffer.from(next_zip);
  }

  /** `sha256` : celui du fichier lu, pour ne pas accepter autre chose à la place. */
  judge(user: number, id: string, accept: boolean, note: string, sha256: string) {
    this.#judge(user);
    const item = this.#listing(id);
    if (!item.next_zip || !item.next) throw new Refusal(404, "Rien à vérifier ici.");
    if (!accept) {
      this.#db.prepare("UPDATE listings SET next = NULL, next_zip = NULL, note = ? WHERE id = ?").run(note || "Refusée.", id);
      return;
    }
    const sum = createHash("sha256").update(item.next_zip).digest("hex");
    if (sum !== sha256.toLowerCase()) throw new Refusal(409, "Une autre version est arrivée : relis-la d'abord.");
    const offer = JSON.parse(item.next) as Offer;
    this.#db.prepare(`UPDATE listings SET name = ?, about = ?, price = ?, version = ?, zip = next_zip, sha256 = ?,
      next = NULL, next_zip = NULL, note = NULL WHERE id = ?`)
      .run(offer.name, offer.about, offer.price, offer.version, sum, id);
  }

  // --- Avis ---

  reviews(id: string) {
    return this.#db.prepare(`SELECT users.name AS author, stars, text, at FROM reviews JOIN users ON users.id = user_id
      WHERE app = ? ORDER BY at DESC LIMIT 100`).all(id);
  }

  async review(user: number, id: string, stars: number, text: string) {
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new Refusal(400, "De 1 à 5 étoiles.");
    const house = (await this.shop.list().catch(() => [])).some((item) => item.id === id);
    if (!house) {
      const item = this.#listing(id);
      if (item.seller === user) throw new Refusal(403, "On ne note pas sa propre application.");
      if (!this.#owns(user, item)) throw new Refusal(403, "Il faut l'avoir pour la noter.");
    }
    this.#db.prepare(`INSERT INTO reviews VALUES (?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET stars = excluded.stars, text = excluded.text, at = excluded.at`)
      .run(id, user, stars, text, Date.now());
  }

  // --- Acheter ---

  async buy(user: number, id: string, host: string) {
    const item = this.#listing(id);
    if (!item.zip) throw new Refusal(404, "Cette application n'est pas dans la boutique.");
    if (this.#owns(user, item)) return { owned: true };
    if (!this.till) throw new Refusal(503, "Le paiement n'est pas encore ouvert.");
    // Un achat déjà payé, dont la réponse s'est perdue, ne se paie pas deux fois.
    const before = this.#db.prepare("SELECT * FROM orders WHERE app = ? AND user_id = ? AND status = 'attente' AND at > ?")
      .all(id, user, Date.now() - 2 * DAY) as Order[];
    for (const order of before) if (await this.settle(order.id) === "payee") return { owned: true };
    const order = randomUUID().replaceAll("-", "");
    const url = await this.till.start({
      order, amount: item.price, what: `Kora ${item.name}`,
      notify: `${host}/api/browser/shop/paid`, back: `${host}/api/browser/shop/thanks`,
    });
    this.#db.prepare("INSERT INTO orders VALUES (?, ?, ?, ?, 'attente', ?)").run(order, id, user, item.price, Date.now());
    return { owned: false, order, url };
  }

  /** On redemande toujours au fournisseur : n'importe qui peut nous écrire. */
  async settle(id: string): Promise<string> {
    const order = this.#db.prepare("SELECT * FROM orders WHERE id = ?").get(id) as Order | undefined;
    if (!order || !this.till) throw new Refusal(404, "Cet achat n'existe pas.");
    if (order.status !== "attente") return order.status;
    const status = await this.till.check(order.id, order.amount);
    if (status !== "attente") this.#db.prepare("UPDATE orders SET status = ? WHERE id = ? AND status = 'attente'").run(status, id);
    return status;
  }

  async order(user: number, id: string) {
    const known = this.#db.prepare("SELECT 1 FROM orders WHERE id = ? AND user_id = ?").get(id, user);
    if (!known) throw new Refusal(404, "Cet achat n'existe pas.");
    return { status: await this.settle(id) };
  }
}
