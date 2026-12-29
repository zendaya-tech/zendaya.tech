import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { Injectable } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { Purchase } from "../generated/prisma/client.js";
import { MailService } from "../mail/mail.service.js";
import { NoticesService } from "../notices/notices.service.js";
import { CashService } from "../payments/cash.service.js";
import type { Paid } from "../payments/till.js";
import { isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import { FilesService, shownFile } from "./files.service.js";
import type { MyPurchaseDto } from "./store.dto.js";
import { type Line, StoreService } from "./store.service.js";

const PENDING = 2 * 86_400_000;
const open = { in: ["confirmee", "livree"] } as { in: ("confirmee" | "livree")[] };

/**
 * Les achats d'un compte. Un panier de fichiers se paie en ligne dès qu'un
 * moyen de paiement est ouvert. Sinon, et dès qu'il y a une livraison,
 * l'équipe rappelle ; les fichiers s'ouvrent quand elle confirme.
 */
@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService, private readonly config: AppConfig, private readonly store: StoreService, private readonly files: FilesService,
    private readonly cash: CashService, private readonly accounts: AccountsService, private readonly notices: NoticesService, private readonly mail: MailService,
  ) {}

  private async inTeam(userId: number) {
    return this.accounts.roleOf(await this.accounts.user(userId)) !== "member";
  }

  async methods(userId: number) {
    return this.cash.methods(await this.inTeam(userId));
  }

  /** Une notification a pu se perdre : on redemande, quatre secondes au plus. */
  private async refresh(userId: number) {
    const rows = await this.prisma.purchase.findMany({
      where: { userId, pay: "attente", at: { gt: new Date(Date.now() - PENDING) } }, orderBy: { id: "desc" }, take: 3, select: { orderId: true },
    });
    await Promise.race([Promise.allSettled(rows.map(({ orderId }) => this.settle(orderId!))), setTimeout(4_000, null, { ref: false })]);
  }

  async buy(userId: number, { key, cart, contact, place, note, currency, method }: MyPurchaseDto): Promise<{ number: number; url: string | null }> {
    await this.refresh(userId);
    const [user, team] = await Promise.all([this.prisma.user.findUniqueOrThrow({ where: { id: userId } }), this.inTeam(userId)]);
    const { lines, total, euros, files } = await this.store.read(cart, currency);
    const delivery = lines.some(({ id }) => !files.has(id));
    if (delivery && !place) throw new Refusal(400, "Il manque : la ville et le quartier.");
    for (const { id, name } of lines) {
      if (files.has(id) && await this.prisma.purchase.count({ where: { userId, status: open, lines: { array_contains: [{ id }] } } }) > 0)
        throw new Refusal(409, `Vous avez déjà ${name} : il est dans Mes achats.`);
    }
    const online = !delivery && (await this.cash.methods(team)).length > 0;
    const orderId = online ? randomUUID().replaceAll("-", "") : null;
    const data = { key, userId, name: user.name, contact: contact || user.email, place, note, lines, total, euros, orderId, pay: online ? "attente" : "sans" } as const;
    const made = await this.prisma.purchase.create({ data }).catch(async (error: unknown) => {
      if (!isDuplicate(error)) throw error;
      const same = await this.prisma.purchase.findFirst({ where: { key, userId, pay: "sans" } });
      if (!same) throw new Refusal(409, "Cette commande est déjà partie. Regardez dans Mes achats.");
      return same;
    });
    if (!orderId) return { number: made.id, url: null };
    const { url, ...trace } = await this.cash.start({
      order: orderId, amount: total, ...(euros === null ? {} : { euros }), ...(method ? { method } : {}), what: `Boutique Zendaya ${made.id}`,
      notify: `${this.config.host}/api/payments/paid`, back: `${this.config.host}/api/payments/back/achats`,
    }, team).catch(async (error: unknown) => {
      await this.prisma.purchase.deleteMany({ where: { id: made.id } });
      throw error;
    });
    await this.prisma.purchase.update({ where: { id: made.id }, data: trace });
    return { number: made.id, url };
  }

  /** On redemande toujours au fournisseur : n'importe qui peut nous écrire. */
  async settle(orderId: string, insist = false): Promise<Paid> {
    const sale = await this.prisma.purchase.findUnique({ where: { orderId } });
    if (!sale || sale.pay === "sans") throw new Refusal(404, "Cet achat n'existe pas.");
    if (sale.pay === "payee" || (sale.pay === "refusee" && !insist)) return sale.pay;
    const status = await this.cash.check(orderId, sale.total, sale);
    if (status === "attente" || status === sale.pay) return status;
    const paid = status === "payee";
    const { count } = await this.prisma.purchase.updateMany({
      where: { orderId, pay: sale.pay }, data: { pay: status, ...(paid ? { paidAt: new Date(), status: "livree" } : {}) },
    });
    if (count > 0 && paid) await this.tell(sale.id);
    return status;
  }

  /** Les fichiers sont ouverts : la personne l'apprend. */
  async tell(id: number) {
    const sale = await this.prisma.purchase.findFirst({ where: { id, status: open }, include: { user: true } });
    if (!sale?.user) return;
    const digital = (await this.filesOf([sale])).size > 0;
    const [title, text] = digital ? ["Votre achat est prêt", "Vos fichiers vous attendent dans Mes achats. Vous pouvez les télécharger autant de fois que vous voulez."]
      : ["Votre commande est confirmée", `Commande n° ${id}. Retrouvez-la dans Mes achats.`];
    this.notices.tell(sale.user.id, title!, text!, "/achats");
    this.mail.later(sale.user.email, title!, [`Bonjour ${sale.user.name},`, text!], { label: "Voir mes achats", path: "/achats" });
  }

  private async filesOf(sales: Purchase[]) {
    const ids = [...new Set(sales.flatMap(({ lines }) => (lines as Line[]).map(({ id }) => id)))];
    const rows = await this.prisma.product.findMany({ where: { id: { in: ids }, fileId: { not: null } }, select: { id: true, file: true } });
    return new Map(rows.map(({ id, file }) => [id, file!]));
  }

  /** La boutique, et les applications de Kora achetées. Les abonnements sont dans Paiements. */
  async of(userId: number) {
    await this.refresh(userId);
    const [sales, orders] = await Promise.all([
      this.prisma.purchase.findMany({
        where: { userId, OR: [{ pay: { in: ["sans", "payee"] } }, { pay: "attente", at: { gt: new Date(Date.now() - PENDING) } }] }, orderBy: { id: "desc" }, take: 200,
      }),
      this.prisma.order.findMany({ where: { userId, status: "payee" }, orderBy: { at: "desc" }, take: 200 }),
    ]);
    const files = await this.filesOf(sales);
    const names = new Map((await this.prisma.listing.findMany({ where: { id: { in: orders.map(({ app }) => app) } }, select: { id: true, name: true } })).map(({ id, name }) => [id, name]));
    return {
      purchases: sales.map(({ id, lines, total, euros, status, pay, at }) => ({
        id, total, euros, status, pay, at: at.getTime(),
        lines: (lines as Line[]).map((line) => {
          const file = files.get(line.id);
          return { ...line, file: file ? { ...shownFile(file)!, url: open.in.includes(status as "livree") ? this.files.link(id, line.id) : null } : null };
        }),
      })),
      apps: orders.map(({ app, amount, at }) => ({ name: names.get(app) ?? app, amount, at: at.getTime() })),
    };
  }

  async sweep() {
    const rows = await this.prisma.purchase.findMany({
      where: { pay: "attente", at: { gt: new Date(Date.now() - PENDING) } }, orderBy: { id: "desc" }, take: 100, select: { orderId: true },
    });
    for (const { orderId } of rows) await this.settle(orderId!).catch(() => null);
  }
}
