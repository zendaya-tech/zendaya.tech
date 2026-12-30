import { createHash, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { Listing, User } from "../generated/prisma/client.js";
import { Prisma } from "../generated/prisma/client.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import { HouseService } from "./house.service.js";
import type { ProposalDto, VerdictDto } from "./shop.dto.js";
import { CashService } from "../payments/cash.service.js";
import type { Paid } from "../payments/till.js";

const MAX_WAITING = 10;
const DAY = 24 * 3_600_000;

type Offer = { name: string; about: string; price: number; version: string; types: string[]; color: string; icon: string };

const absent = () => new Refusal(404, "Cette application n'est pas dans la boutique.");
const taken = () => new Refusal(409, "Ce nom est déjà pris dans la boutique.");
/** Une fiche sans ses fichiers, qui pèsent jusqu'à 5 Mo chacun. */
const light = { zip: true, nextZip: true } as const;

/**
 * La boutique ouverte : chacun propose ses applications, Zendaya les vérifie
 * avant de les montrer, et elles se donnent ou se vendent. Les addons de la
 * maison restent, à côté.
 */
@Injectable()
export class ShopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfig,
    private readonly accounts: AccountsService,
    private readonly house: HouseService,
    private readonly cash: CashService,
  ) {}

  private async listing(id: string): Promise<Omit<Listing, "zip" | "nextZip">> {
    const row = await this.prisma.listing.findUnique({ where: { id }, omit: light });
    if (!row) throw absent();
    return row;
  }

  private async owns(userId: number, item: { id: string; price: number; sellerId: number }): Promise<boolean> {
    if (item.price === 0 || item.sellerId === userId || this.accounts.isAdmin(await this.accounts.user(userId))) return true;
    return await this.prisma.order.count({ where: { app: item.id, userId, status: "payee" } }) > 0;
  }

  /** Ce que l'équipe publie porte le nom de la maison. */
  private author(seller: User) {
    return this.accounts.isAdmin(seller) ? "Zendaya" : seller.name;
  }

  // --- Regarder. Une fiche se voit dès qu'elle a une empreinte : son fichier a été accepté. ---

  async list() {
    const [notes, house, people] = await Promise.all([
      this.prisma.review.groupBy({ by: ["app"], _avg: { stars: true }, _count: true }),
      this.house.list(),
      this.prisma.listing.findMany({
        where: { sha256: { not: null } }, orderBy: { at: "desc" }, take: 500, omit: light, include: { seller: true },
      }),
    ]);
    const known = new Map(notes.map((row) => [row.app, { stars: Math.round((row._avg.stars ?? 0) * 10) / 10, reviews: row._count }]));
    const told = (id: string) => known.get(id) ?? { stars: 0, reviews: 0 };
    return {
      addons: [
        ...house.map((item) => ({ ...item, price: 0, ...told(item.id) })),
        ...people.map(({ id, name, about, seller, version, sha256, price, types, color, icon }) => (
          { id, name, about, author: this.author(seller), version, sha256, price, types, color, icon, ...told(id) })),
      ],
      paying: (await this.cash.methods()).length > 0,
    };
  }

  async file(userId: number | null, id: string): Promise<Uint8Array> {
    if (await this.house.has(id)) return this.house.file(id);
    const item = await this.listing(id);
    if (!item.sha256) throw absent();
    if (item.price > 0 && (userId === null || !(await this.owns(userId, item)))) throw new Refusal(402, "Cette application s'achète d'abord.");
    const { zip } = await this.prisma.listing.findUniqueOrThrow({ where: { id }, select: { zip: true } });
    return zip!;
  }

  // --- Proposer ---

  /** Rien de neuf ne se voit, ni le prix ni le texte, avant la vérification. */
  async submit(userId: number, { id, zip, ...offer }: ProposalDto) {
    if (await this.house.has(id)) throw taken();
    const old = await this.prisma.listing.findUnique({ where: { id }, select: { sellerId: true } });
    if (old && old.sellerId !== userId) throw taken();
    const waiting = await this.prisma.listing.count({ where: { sellerId: userId, nextSha256: { not: null }, id: { not: id } } });
    if (waiting >= MAX_WAITING) throw new Refusal(409, "Attends qu'on ait vérifié tes autres applications.");
    const next = { next: { ...offer }, nextZip: zip, nextSha256: createHash("sha256").update(zip).digest("hex"), note: null };
    if (old) await this.prisma.listing.updateMany({ where: { id, sellerId: userId }, data: next });
    else {
      await this.prisma.listing.create({ data: { id, sellerId: userId, ...offer, ...next } }).catch((error: unknown) => {
        throw isDuplicate(error) ? taken() : error;
      });
    }
    return this.mine(userId);
  }

  /** `live` et `waiting` : 1 ou 0, comme Kora les attend. */
  async mine(userId: number) {
    const rows = await this.prisma.listing.findMany({ where: { sellerId: userId }, orderBy: { at: "desc" }, omit: light });
    const sold = await this.prisma.order.groupBy({
      by: ["app"], where: { app: { in: rows.map(({ id }) => id) }, status: "payee" }, _count: true, _sum: { amount: true },
    });
    const sales = new Map(sold.map((row) => [row.app, row]));
    return rows.map(({ id, name, price, version, note, sha256, nextSha256 }) => ({
      id, name, price, version, note, live: sha256 ? 1 : 0, waiting: nextSha256 ? 1 : 0,
      sales: sales.get(id)?._count ?? 0, earned: sales.get(id)?._sum.amount ?? 0,
    }));
  }

  /** On garde la fiche si elle a été vendue : ses acheteurs y ont droit. */
  async withdraw(userId: number, id: string) {
    const item = await this.listing(id);
    if (item.sellerId !== userId) throw new Refusal(403, "Cette application n'est pas à toi.");
    if (await this.prisma.order.count({ where: { app: id, status: "payee" } }) > 0)
      throw new Refusal(409, "Des gens l'ont achetée : elle reste. Écris-nous pour l'arrêter.");
    await this.prisma.listing.deleteMany({ where: { id } });
  }

  // --- Vérifier, pour l'équipe de Zendaya ---

  async waiting() {
    const rows = await this.prisma.listing.findMany({
      where: { nextSha256: { not: null } }, orderBy: { at: "asc" }, omit: light, include: { seller: { select: { name: true } } },
    });
    return rows.map(({ id, next, nextSha256, seller, sha256 }) => ({ id, author: seller.name, live: sha256 ? 1 : 0, ...(next as Offer), sha256: nextSha256 }));
  }

  async waitingFile(id: string): Promise<Uint8Array> {
    const row = await this.prisma.listing.findUnique({ where: { id }, select: { nextZip: true } });
    if (!row) throw absent();
    if (!row.nextZip) throw new Refusal(404, "Rien à vérifier ici.");
    return row.nextZip;
  }

  async judge(id: string, { accept, note, sha256 }: VerdictDto, db: Db = this.prisma) {
    const item = await db.listing.findUnique({ where: { id }, omit: { zip: true } });
    if (!item) throw absent();
    if (!item.nextZip || !item.next) throw new Refusal(404, "Rien à vérifier ici.");
    const cleared = { next: Prisma.DbNull, nextZip: null, nextSha256: null };
    if (!accept) {
      await db.listing.update({ where: { id }, data: { ...cleared, note: note || "Refusée." } });
      return;
    }
    // L'empreinte est aussi dans le `where` : une version arrivée entre-temps n'est pas acceptée à la place.
    const { count } = await db.listing.updateMany({
      where: { id, nextSha256: sha256.toLowerCase() },
      data: { ...(item.next as Offer), ...cleared, zip: item.nextZip, sha256: item.nextSha256, note: null },
    });
    if (count === 0) throw new Refusal(409, "Une autre version est arrivée : relis-la d'abord.");
  }

  // --- Les addons, gérés dans la console ---

  async published() {
    const [house, rows, sold] = await Promise.all([
      this.house.list(),
      this.prisma.listing.findMany({ where: { sha256: { not: null } }, orderBy: { at: "desc" }, omit: light, include: { seller: true } }),
      this.prisma.order.groupBy({ by: ["app"], where: { status: "payee" }, _count: true }),
    ]);
    const sales = new Map(sold.map((row) => [row.app, row._count]));
    return [
      ...rows.map((row) => ({ ...this.sheet(row), author: this.author(row.seller), ours: this.accounts.isAdmin(row.seller), fixed: false, sales: sales.get(row.id) ?? 0 })),
      // Ceux du dossier `boutique/` arrivent avec le serveur : la console les montre seulement.
      ...house.map((item) => ({ id: item.id, name: item.name, about: item.about, version: item.version, price: 0, types: item.types ?? ["app"], color: item.color ?? "", icon: item.icon ?? "", author: item.author, ours: true, fixed: true, sales: 0 })),
    ];
  }

  private sheet({ id, name, about, version, price, types, color, icon }: Omit<Listing, "zip" | "nextZip">) {
    return { id, name, about, version, price, types, color, icon };
  }

  /** L'équipe publie sans attendre de vérification. Rend vrai si c'est une nouvelle version. */
  async publish(userId: number, { id, zip, ...offer }: ProposalDto, db: Db) {
    if (await this.house.has(id)) throw taken();
    const old = await db.listing.findUnique({ where: { id }, omit: light, include: { seller: true } });
    if (old && !this.accounts.isAdmin(old.seller)) throw new Refusal(409, "Cette application est à quelqu'un d'autre : choisissez un autre identifiant.");
    const data = { ...offer, zip, sha256: createHash("sha256").update(zip).digest("hex"), next: Prisma.DbNull, nextZip: null, nextSha256: null, note: null };
    await db.listing.upsert({ where: { id }, create: { id, sellerId: userId, ...data }, update: data });
    return old !== null;
  }

  /** Vendue, elle reste : ses acheteurs y ont droit. */
  async unpublish(id: string, db: Db) {
    const item = await db.listing.findUnique({ where: { id }, select: { name: true } });
    if (!item) throw absent();
    if (await db.order.count({ where: { app: id, status: "payee" } }) > 0) throw new Refusal(409, "Des gens l'ont achetée : elle reste.");
    await db.listing.delete({ where: { id } });
    return item.name;
  }

  // --- Avis ---

  async reviews(app: string) {
    const rows = await this.prisma.review.findMany({
      where: { app }, orderBy: { at: "desc" }, take: 100, include: { user: { select: { name: true } } },
    });
    return rows.map(({ user, stars, text, at }) => ({ author: user.name, stars, text, at: at.getTime() }));
  }

  async review(userId: number, app: string, stars: number, text: string) {
    if (!(await this.house.has(app))) {
      const item = await this.listing(app);
      if (item.sellerId === userId) throw new Refusal(403, "On ne note pas sa propre application.");
      if (!(await this.owns(userId, item))) throw new Refusal(403, "Il faut l'avoir pour la noter.");
    }
    const data = { stars, text, at: new Date() };
    await this.prisma.review.upsert({ where: { app_userId: { app, userId } }, create: { app, userId, ...data }, update: data });
  }

  // --- Acheter ---

  async buy(userId: number, id: string) {
    const item = await this.listing(id);
    if (!item.sha256) throw absent();
    if (await this.owns(userId, item)) return { owned: true };
    // Un achat déjà payé, dont la réponse s'est perdue, ne se paie pas deux fois.
    const before = await this.prisma.order.findMany({
      where: { app: id, userId, status: "attente", at: { gt: new Date(Date.now() - 2 * DAY) } }, select: { id: true },
    });
    for (const order of before) if (await this.settle(order.id) === "payee") return { owned: true };
    const order = randomUUID().replaceAll("-", "");
    const { url, test: _, euros: __, ...trace } = await this.cash.start({
      order, amount: item.price, what: `Kora ${item.name}`,
      notify: `${this.config.host}/api/browser/shop/paid`, back: `${this.config.host}/api/browser/shop/thanks`,
    });
    await this.prisma.order.create({ data: { id: order, app: id, userId, amount: item.price, ...trace } });
    return { owned: false, order, url };
  }

  /** On redemande toujours au fournisseur : n'importe qui peut nous écrire. */
  async settle(id: string, insist = false, hint = ""): Promise<Paid> {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) throw new Refusal(404, "Cet achat n'existe pas.");
    // Refusé une fois, on peut avoir réessayé sur la même page : le service nous le redit.
    if (order.status === "payee" || (order.status === "refusee" && !insist)) return order.status;
    const status = await this.cash.check(order.id, order.amount, order, hint);
    if (status !== "attente") await this.prisma.order.updateMany({ where: { id, status: { not: "payee" } }, data: { status } });
    return status;
  }

  async order(userId: number, id: string) {
    if (await this.prisma.order.count({ where: { id, userId } }) === 0) throw new Refusal(404, "Cet achat n'existe pas.");
    return { status: await this.settle(id) };
  }
}
