import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { euroCents } from "../common/money.js";
import { Refusal } from "../common/refusal.js";
import type { Product, Purchase, PurchaseStatus, StoreFile } from "../generated/prisma/client.js";
import { AppConfig } from "../config/config.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import { FilesService, shownFile } from "./files.service.js";
import { quote, quoted, reduced } from "./prices.js";
import type { CartLine, ProductDto, PurchaseDto } from "./store.dto.js";

/** `before` : le prix sans la réduction du revendeur. */
export type Line = { id: number; name: string; option: string; count: number; price: number; before?: number };
type Row = Omit<Product, "photo"> & { file: StoreFile | null };

const SHOWN = 100;
const light = { photo: true } as const;
const include = { file: true } as const;
const card = ({ id, name, nameEn, about, aboutEn, category, price, options, stock, state, photoTag, file, resaleOff }: Row) => ({
  id, name, name_en: nameEn, about, about_en: aboutEn, category, price, options, stock, state, file: shownFile(file), resale_off: resaleOff,
  photo: photoTag ? `/api/store/photos/${id}?v=${photoTag}` : "",
});
const told = ({ id, name, contact, place, note, lines, total, euros, status, pay, method, test, userId, resellerId, saved, commission, at }: Purchase) => (
  { id, name, contact, place, note, lines: lines as Line[], total, euros, status, paid: pay === "payee", method, test, account: userId, reseller: resellerId, saved, commission, at: at.getTime() });
const columns = ({ name_en, about_en, photo, file, resale_off, resale_cut, ...fields }: ProductDto, digital: boolean) => ({
  ...fields, resaleOff: resale_off, resaleCut: resale_cut, ...(digital ? { options: [], stock: null } : {}), ...(file ? { fileId: file } : {}), nameEn: name_en, aboutEn: about_en,
  ...(photo ? { photo, photoTag: createHash("sha256").update(photo).digest("hex").slice(0, 12) } : {}),
});
const absent = () => new Refusal(404, "Cet article n'existe pas.");

function priced({ price, state }: ProductDto) {
  if (price === 0 && state !== "bientot") throw new Refusal(400, "Le prix : à partir de 1 FCFA pour un article en vente.");
}

/** La boutique de Zendaya : vêtements, objets et fichiers, vendus depuis zendaya.tech. */
@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService, private readonly files: FilesService, private readonly config: AppConfig) {}

  // --- Le site ---

  async list() {
    const rows = await this.prisma.product.findMany({ where: { hidden: false }, orderBy: { id: "desc" }, take: 500, omit: light, include });
    // `quote` : le prix d'aujourd'hui, signé. Le panier le garde pour le faire valoir plus tard. Rien n'est promis sur ce qui ne se vend pas.
    return { products: rows.map((row) => ({ ...card(row), quote: row.state === "vente" ? quote(this.config.dataKey, row.id, row.price) : "" })) };
  }

  /** Celle d'un article caché reste : une commande passée peut la montrer. */
  async photo(id: number): Promise<Uint8Array> {
    const row = await this.prisma.product.findUnique({ where: { id }, select: { photo: true } });
    if (!row?.photo) throw absent();
    return row.photo;
  }

  /**
   * Le panier, aux prix de la base, ou à celui du jour où l'article y est
   * entré s'il était plus bas. `resale` : avec le code d'un revendeur.
   * `files` : les articles qui se téléchargent.
   */
  async read(cart: CartLine[], currency: "xaf" | "eur", resale = false) {
    let commission = 0;
    const rows = new Map((await this.prisma.product.findMany({ where: { id: { in: cart.map(({ id }) => id) }, hidden: false }, omit: light, include })).map((row) => [row.id, row]));
    const lines = cart.map(({ id, option, count, quote: kept }): Line => {
      const row = rows.get(id);
      if (!row) throw new Refusal(409, "Un article de votre panier n'est plus en vente. Retirez-le pour continuer.");
      if (row.state !== "vente") throw new Refusal(409, row.state === "fini" ? `${row.name} est épuisé.` : `${row.name} n'est pas encore en vente.`);
      if (row.options.length > 0 ? !row.options.includes(option) : option !== "") throw new Refusal(409, `${row.name} : ce choix n'existe plus.`);
      if (row.file && count > 1) throw new Refusal(409, `${row.name} : un seul suffit, il se télécharge.`);
      const full = Math.min(row.price, quoted(this.config.dataKey, id, kept) ?? row.price);
      if (!resale || (row.resaleOff === 0 && row.resaleCut === 0)) return { id, name: row.name, option, count, price: full };
      const price = reduced(full, row.resaleOff);
      commission += Math.floor((price * row.resaleCut) / 100) * count;
      return { id, name: row.name, option, count, price, before: full };
    });
    for (const [id, { name: article, stock }] of rows) {
      const wanted = lines.reduce((sum, line) => sum + (line.id === id ? line.count : 0), 0);
      if (stock !== null && wanted > stock) throw new Refusal(409, stock === 0 ? `${article} est épuisé.` : `${article} : il en reste ${stock}.`);
    }
    const sum = (of: (price: number) => number) => lines.reduce((total, line) => total + of(line.price) * line.count, 0);
    const files = new Set([...rows.values()].filter(({ file }) => file).map(({ id }) => id));
    const saved = lines.reduce((total, { before, price, count }) => total + ((before ?? price) - price) * count, 0);
    return { lines, total: sum((price) => price), euros: currency === "eur" ? sum(euroCents) : null, files, saved, commission };
  }

  /** Sans compte, rien n'est encaissé : l'équipe rappelle pour la livraison et le paiement. */
  async order({ key, cart, name, contact, place, note, currency, reseller }: PurchaseDto) {
    if (reseller) throw new Refusal(409, "Un code de revendeur sert avec un compte Zendaya : continuez avec votre compte.");
    const { files, ...bill } = await this.read(cart, currency);
    if (files.size > 0) throw new Refusal(409, "Un article de votre panier se télécharge : commandez-le avec votre compte Zendaya.");
    const data = { key, name, contact, place, note, ...bill };
    const made = await this.prisma.purchase.create({ data }).catch(async (error: unknown) => {
      if (!isDuplicate(error)) throw error;
      return this.prisma.purchase.findUniqueOrThrow({ where: { key } });
    });
    return { number: made.id };
  }

  // --- La console ---

  async all() {
    const [products, purchases] = await Promise.all([
      this.prisma.product.findMany({ orderBy: { id: "desc" }, omit: light, include: { ...include, prices: { orderBy: { id: "desc" }, take: 50 } } }),
      // Une page de paiement ouverte puis laissée n'est pas une commande.
      this.prisma.purchase.findMany({ where: { pay: { in: ["sans", "payee"] } }, orderBy: { id: "desc" }, take: SHOWN }),
    ]);
    return { products: products.map((row) => ({
      ...card(row), hidden: row.hidden, resale_cut: row.resaleCut, prices: row.prices.map(({ price, at }) => ({ price, at: at.getTime() })),
    })), purchases: purchases.map(told) };
  }

  async add(fields: ProductDto, db: Db) {
    if (!fields.photo) throw new Refusal(400, "Il manque : la photo.");
    priced(fields);
    if (fields.file) await this.files.ready(fields.file, db);
    return card(await db.product.create({ data: { ...columns(fields, fields.file !== undefined), ...(fields.price > 0 ? { prices: { create: { price: fields.price } } } : {}) }, omit: light, include }));
  }

  async edit(id: number, fields: ProductDto, db: Db) {
    const before = await db.product.findUnique({ where: { id }, select: { fileId: true, price: true, state: true } });
    if (!before) throw absent();
    priced(fields);
    // Annoncé avant que son fichier soit prêt : il le reçoit au moment de se vendre.
    if (fields.file && !before.fileId && before.state !== "bientot") throw new Refusal(409, "Cet article se livre. Pour vendre un fichier, ajoutez un nouvel article.");
    if (fields.file) await this.files.ready(fields.file, db);
    // L'ancien fichier n'est plus à personne : le ménage l'emporte. Les acheteurs reçoivent le nouveau.
    await db.product.update({ where: { id }, data: { ...columns(fields, before.fileId !== null || fields.file !== undefined), ...(fields.price === before.price || fields.price === 0 ? {} : { prices: { create: { price: fields.price } } }) } });
    return { was: before.price };
  }

  /** Les commandes gardent le nom et le prix de l'article. */
  async remove(id: number, db: Db) {
    const known = await db.product.findUnique({ where: { id }, select: { name: true, fileId: true } });
    if (!known) throw absent();
    const sold = known.fileId && await db.purchase.count({ where: { lines: { array_contains: [{ id }] }, status: { not: "annulee" }, pay: { not: "refusee" } } }) > 0;
    if (sold) throw new Refusal(409, "Des personnes ont acheté ce fichier et doivent pouvoir le télécharger. Cachez-le du site à la place.");
    await db.product.delete({ where: { id } });
    return known.name;
  }

  /** Le stock baisse à la confirmation, pas à la commande : un farceur ne vide pas la boutique. */
  async move(id: number, status: PurchaseStatus, db: Db) {
    const known = await db.purchase.findUnique({ where: { id } });
    if (!known) throw new Refusal(404, "Cette commande n'existe pas.");
    const next: Record<PurchaseStatus, PurchaseStatus[]> = { nouvelle: ["confirmee", "annulee"], confirmee: ["livree", "annulee"], livree: [], annulee: [] };
    if (!next[known.status].includes(status)) throw new Refusal(409, "Cette commande a déjà changé d'état.");
    // L'état lu est aussi dans le `where` : deux personnes à la fois ne la confirment qu'une fois.
    const { count } = await db.purchase.updateMany({ where: { id, status: known.status }, data: { status } });
    if (count === 0) throw new Refusal(409, "Cette commande a déjà changé d'état.");
    for (const line of status === "livree" || (status === "annulee" && known.status === "nouvelle") ? [] : known.lines as Line[]) {
      const where = { id: line.id, stock: { not: null } };
      if (status === "annulee") await db.product.updateMany({ where, data: { stock: { increment: line.count } } });
      else {
        const taken = await db.product.updateMany({ where: { id: line.id, stock: { gte: line.count } }, data: { stock: { decrement: line.count } } });
        if (taken.count === 0 && await db.product.count({ where }) > 0) throw new Refusal(409, `${line.name} : il n'en reste pas assez.`);
      }
    }
  }
}
