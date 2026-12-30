import { randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { open, seal } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { Prisma } from "../generated/prisma/client.js";
import { MailService } from "../mail/mail.service.js";
import { NoticesService } from "../notices/notices.service.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import { reduced } from "../store/prices.js";
import type { ApplyDto, DecideDto, PayoutDto, SettlePayoutDto } from "./resellers.dto.js";

/** Un compte achète trois fois au plus avec un code de revendeur, quel que soit le revendeur. */
export const MAX_USES = 3;
/** On ne se fait pas envoyer moins : les frais mangeraient la commission. */
export const MIN_PAYOUT = 1_000;
/** Un paiement commencé puis laissé libère le code au bout d'une heure. */
const PENDING = 3_600_000;
/** Sans O, 0, I, 1 ni L : un code se dicte au téléphone. */
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 7 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
const francs = (amount: number) => `${amount.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;
/** Gagnée une fois la commande livrée, ou payée en ligne ; jamais sur un compte d'essai. */
const earned = { status: "livree", test: false } as const;

/** Le programme revendeur : l'inscription, le code, les commissions et leur paiement. */
@Injectable()
export class ResellersService {
  constructor(
    private readonly prisma: PrismaService, private readonly config: AppConfig, private readonly notices: NoticesService, private readonly mail: MailService,
  ) {}

  // --- Le client ---

  private uses(userId: number, db: Db) {
    return db.purchase.count({
      where: {
        userId, resellerId: { not: null }, status: { not: "annulee" },
        OR: [{ pay: { in: ["sans", "payee"] } }, { pay: "attente", at: { gt: new Date(Date.now() - PENDING) } }],
      },
    });
  }
  async usesLeft(userId: number) {
    return Math.max(0, MAX_USES - await this.uses(userId, this.prisma));
  }

  async exists(code: string) {
    return await this.prisma.reseller.count({ where: { code, state: "valide", user: { suspendedAt: null } } }) > 0;
  }

  /** Le revendeur de ce code, si cette personne peut encore s'en servir. À appeler dans la transaction qui écrit la commande. */
  async use(buyer: number, code: string, db: Db): Promise<number> {
    await db.$queryRaw`SELECT id FROM users WHERE id = ${buyer} FOR UPDATE`;
    return this.find(buyer, code, db);
  }
  async refusal(buyer: number, code: string): Promise<string> {
    return this.find(buyer, code, this.prisma).then(() => "", (error: unknown) => {
      if (error instanceof Refusal) return error.message;
      throw error;
    });
  }
  private async find(buyer: number, code: string, db: Db): Promise<number> {
    const reseller = await db.reseller.findFirst({ where: { code, state: "valide", user: { suspendedAt: null } } });
    if (!reseller) throw new Refusal(409, "Ce code de revendeur n'existe pas, ou il ne sert plus.");
    if (reseller.userId === buyer) throw new Refusal(409, "C'est votre propre code : il sert à vos clients, pas à vos achats.");
    if (await this.uses(buyer, db) >= MAX_USES) throw new Refusal(409, `Vous avez déjà acheté ${MAX_USES} fois avec un code de revendeur. Retirez le code pour continuer.`);
    return reseller.userId;
  }

  /** Une vente vient de rapporter : le revendeur l'apprend, sans savoir qui a acheté. */
  async earned(purchase: number) {
    const sale = await this.prisma.purchase.findFirst({ where: { id: purchase, resellerId: { not: null }, commission: { gt: 0 }, ...earned } });
    if (sale) this.notices.tell(sale.resellerId!, "Une vente avec votre code", `Vous gagnez ${francs(sale.commission)}.`, "/revendeur");
  }

  // --- Le revendeur ---

  /** Il faut avoir déjà acheté quelque chose à Zendaya, pour de vrai. */
  private async bought(userId: number) {
    const [store, plans, apps] = await Promise.all([
      this.prisma.purchase.count({ where: { userId, status: { in: ["confirmee", "livree"] }, test: false } }),
      this.prisma.payment.count({ where: { userId, status: "payee", test: false } }),
      this.prisma.order.count({ where: { userId, status: "payee" } }),
    ]);
    return store + plans + apps > 0;
  }

  private async balance(userId: number, db: Db) {
    const [won, coming, out] = await Promise.all([
      db.purchase.aggregate({ where: { resellerId: userId, ...earned }, _sum: { commission: true } }),
      db.purchase.aggregate({ where: { resellerId: userId, pay: "sans", status: { in: ["nouvelle", "confirmee"] } }, _sum: { commission: true } }),
      db.payout.groupBy({ by: ["state"], where: { userId }, _sum: { amount: true } }),
    ]);
    const paid = (state: string) => out.find((one) => one.state === state)?._sum.amount ?? 0;
    const total = won._sum.commission ?? 0;
    return { earned: total, coming: coming._sum.commission ?? 0, paid: paid("paye"), asked: paid("demande"), available: total - paid("paye") - paid("demande") };
  }

  async mine(userId: number) {
    const row = await this.prisma.reseller.findUnique({ where: { userId } });
    const base = { state: row?.state ?? null, note: row?.note ?? "", rules: { uses: MAX_USES, payout: MIN_PAYOUT }, eligible: await this.bought(userId) };
    if (!row?.code) return { ...base, code: null, phone: row?.phone ?? "", balance: null, products: [], sales: [], payouts: [] };
    const [balance, products, sales, payouts] = await Promise.all([
      this.balance(userId, this.prisma),
      this.prisma.product.findMany({ where: { hidden: false, state: "vente", OR: [{ stock: null }, { stock: { gt: 0 } }], resaleCut: { gt: 0 } }, orderBy: { id: "desc" }, take: 500, omit: { photo: true } }),
      this.prisma.purchase.findMany({ where: { resellerId: userId, pay: { in: ["sans", "payee"] } }, orderBy: { id: "desc" }, take: 100 }),
      this.prisma.payout.findMany({ where: { userId }, orderBy: { id: "desc" }, take: 50 }),
    ]);
    return {
      ...base, code: row.code, phone: row.phone, balance,
      products: products.map(({ id, name, nameEn, price, resaleOff, resaleCut, photoTag }) => {
        const client = reduced(price, resaleOff);
        return { id, name, name_en: nameEn, price, client, gain: Math.floor((client * resaleCut) / 100), photo: photoTag ? `/api/store/photos/${id}?v=${photoTag}` : "" };
      }),
      sales: sales.map(({ id, lines, total, commission, status, test, at }) => (
        { id, items: (lines as { name: string; count: number }[]).map(({ name, count }) => (count > 1 ? `${count} × ${name}` : name)).join(", "), total, commission, status, test, at: at.getTime() })),
      payouts: payouts.map(({ id, amount, phone, state, note, at }) => ({ id, amount, phone, state, note, at: at.getTime() })),
    };
  }

  async apply(userId: number, { name, city, phone, front, back, birth }: ApplyDto) {
    if (!await this.bought(userId)) throw new Refusal(409, "Le programme s'ouvre après un premier achat sur Zendaya.");
    const papers = Object.entries({ recto: front, verso: back, naissance: birth }).flatMap(([kind, paper]) => (paper ? [{ kind, type: paper.type, content: seal(this.config.dataKey, paper.data) }] : []));
    const data = { name, city, phone, state: "attente", note: "", askedAt: new Date(), decidedAt: null } as const;
    await this.prisma.$transaction(async (db) => {
      const { count } = await db.reseller.updateMany({ where: { userId, state: "refuse" }, data });
      if (count === 0) await db.reseller.create({ data: { userId, ...data } }).catch((error: unknown) => {
        throw isDuplicate(error) ? new Refusal(409, "Votre demande est déjà chez nous.") : error;
      });
      await db.resellerDocument.deleteMany({ where: { userId } });
      await db.resellerDocument.createMany({ data: papers.map((one) => ({ userId, ...one })) });
    });
    return { ok: true };
  }

  async ask(userId: number, { amount, phone }: PayoutDto) {
    await this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT user_id FROM resellers WHERE user_id = ${userId} FOR UPDATE`;
      const row = await db.reseller.findUnique({ where: { userId } });
      if (row?.state !== "valide") throw new Refusal(403, "Votre compte revendeur n'est pas ouvert.");
      if (amount < MIN_PAYOUT) throw new Refusal(400, `Un retrait est de ${francs(MIN_PAYOUT)} au moins.`);
      const { available } = await this.balance(userId, db);
      if (amount > available) throw new Refusal(409, `Vous pouvez retirer ${francs(Math.max(0, available))} au plus.`);
      await db.payout.create({ data: { userId, amount, phone } });
    });
    return { ok: true };
  }

  // --- La console ---

  /** `papers` et `money` : ce que les permissions de la personne laissent voir. */
  async all(papers: boolean, money: boolean) {
    const who = { user: { select: { id: true, name: true, email: true } } } as const;
    const [rows, sold, out, payouts] = await Promise.all([
      this.prisma.reseller.findMany({ orderBy: { askedAt: "desc" }, take: 500, include: { ...who, documents: { select: { kind: true, type: true } } } }),
      this.prisma.purchase.groupBy({ by: ["resellerId"], where: { resellerId: { not: null }, ...earned }, _sum: { commission: true, total: true }, _count: true }),
      this.prisma.payout.groupBy({ by: ["userId"], where: { state: { not: "refuse" } }, _sum: { amount: true } }),
      money ? this.prisma.payout.findMany({ orderBy: { id: "desc" }, take: 200, include: who }) : [],
    ]);
    return {
      resellers: rows.map(({ userId, user, state, code, name, city, phone, note, askedAt, documents }) => {
        const sales = sold.find(({ resellerId }) => resellerId === userId);
        const won = sales?._sum.commission ?? 0;
        return {
          id: userId, account: user.name, email: user.email, state, code, name, city, phone, note, at: askedAt.getTime(), documents: papers ? documents : [],
          sales: sales?._count ?? 0, sold: sales?._sum.total ?? 0, earned: won, available: won - (out.find((one) => one.userId === userId)?._sum.amount ?? 0),
        };
      }),
      payouts: payouts.map(({ id, user, amount, phone, state, note, at }) => ({ id, account: user?.id ?? null, name: user?.name ?? "Compte supprimé", amount, phone, state, note, at: at.getTime() })),
    };
  }

  async paper(userId: number, kind: string, db: Db) {
    const row = await db.resellerDocument.findUnique({ where: { userId_kind: { userId, kind } }, include: { reseller: { select: { name: true } } } });
    if (!row) throw new Refusal(404, "Cette pièce n'est plus gardée.");
    return { name: row.reseller.name, type: row.type, data: open(this.config.dataKey, row.content) };
  }

  /** Les pièces d'identité ne servent qu'à décider : elles s'effacent avec la décision. */
  async decide(userId: number, { state, note }: DecideDto, db: Db) {
    const row = await db.reseller.findUnique({ where: { userId } });
    if (!row) throw new Refusal(404, "Ce revendeur n'existe pas.");
    const next: Record<typeof row.state, DecideDto["state"][]> = { attente: ["valide", "refuse"], valide: ["suspendu"], suspendu: ["valide"], refuse: [] };
    if (!next[row.state].includes(state)) throw new Refusal(409, "Cette demande a déjà changé d'état.");
    if (state !== "valide" && !note) throw new Refusal(400, "Il manque : la raison. La personne la lira.");
    const data: Prisma.ResellerUpdateManyMutationInput = { state, note: state === "valide" ? "" : note, decidedAt: new Date(), ...(state === "valide" && !row.code ? { code: await this.freeCode(db) } : {}) };
    const { count } = await db.reseller.updateMany({ where: { userId, state: row.state }, data });
    if (count === 0) throw new Refusal(409, "Cette demande a déjà changé d'état.");
    await db.resellerDocument.deleteMany({ where: { userId } });
    return row.name;
  }
  private async freeCode(db: Db): Promise<string> {
    const code = newCode();
    return await db.reseller.count({ where: { code } }) > 0 ? this.freeCode(db) : code;
  }

  async tellDecision(userId: number) {
    const { state, note, code, user } = await this.prisma.reseller.findUniqueOrThrow({ where: { userId }, include: { user: true } });
    const [title, text] = state === "valide" ? ["Vous êtes revendeur Zendaya", `Votre code : ${code}. Vos liens à partager vous attendent dans Revendeur.`]
      : state === "refuse" ? ["Votre demande de revendeur", `Elle n'a pas été acceptée : ${note} Vous pouvez la refaire.`]
      : ["Votre compte revendeur est suspendu", note];
    this.notices.tell(userId, title!, text!, "/revendeur");
    this.mail.later(user.email, title!, [`Bonjour ${user.name},`, text!], { label: "Ouvrir Revendeur", path: "/revendeur" });
  }

  /** L'argent part à la main, du téléphone de l'équipe : ici, on note seulement qu'il est parti. */
  async settle(id: number, { state, note }: SettlePayoutDto, db: Db) {
    const row = await db.payout.findUnique({ where: { id }, include: { user: { select: { name: true } } } });
    if (!row) throw new Refusal(404, "Ce retrait n'existe pas.");
    if (state === "refuse" && !note) throw new Refusal(400, "Il manque : la raison. La personne la lira.");
    const { count } = await db.payout.updateMany({ where: { id, state: "demande" }, data: { state, note, decidedAt: new Date() } });
    if (count === 0) throw new Refusal(409, "Ce retrait a déjà une réponse.");
    return { userId: row.userId, name: row.user?.name ?? "", amount: row.amount };
  }
  tellPayout(userId: number | null, amount: number, { state, note }: SettlePayoutDto) {
    if (userId === null) return;
    if (state === "paye") this.notices.tell(userId, "Votre commission est envoyée", `${francs(amount)} sont partis vers votre Mobile Money.`, "/revendeur");
    else this.notices.tell(userId, "Votre retrait n'est pas passé", `${francs(amount)} : ${note} La somme est de nouveau disponible.`, "/revendeur");
  }
}
