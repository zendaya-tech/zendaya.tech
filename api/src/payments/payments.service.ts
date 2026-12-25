import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { Inject, Injectable } from "@nestjs/common";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { Payment, Plan, Subscription } from "../generated/prisma/client.js";
import { MailService } from "../mail/mail.service.js";
import { PlansService } from "../plans/plans.service.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";
import { type Paid, TILL, type Till } from "./till.js";

const DAY = 86_400_000;
const PAGE = 50;
/** Au-delà, CinetPay ne confirmera plus rien. */
const PENDING = 2 * DAY;

const told = ({ id, planSlug, months, amount, status, at, paidAt }: Payment) => ({
  id, plan: planSlug, months, amount, status, at: at.getTime(), paid_at: paidAt?.getTime() ?? null,
});

function addMonths(from: Date, months: number): Date {
  const to = new Date(from);
  to.setUTCMonth(to.getUTCMonth() + months);
  // Le 31 janvier plus un mois : le dernier jour de février, pas le 3 mars.
  if (to.getUTCDate() !== from.getUTCDate()) to.setUTCDate(0);
  return to;
}

/**
 * Jusqu'à quand va l'abonnement après ce paiement. La même offre se prolonge ;
 * une offre plus chère commence tout de suite, et les jours déjà payés sont
 * convertis à son prix.
 */
export function renewal(now: Date, mine: (Subscription & { plan: Plan }) | null, plan: Plan, months: number): Date {
  const left = mine?.renewsAt && mine.renewsAt > now ? mine.renewsAt.getTime() - now.getTime() : 0;
  if (mine && left > 0 && mine.planSlug === plan.slug) return addMonths(mine.renewsAt!, months);
  const kept = mine && plan.price > 0 ? Math.floor(left * Math.min(1, mine.plan.price / plan.price)) : 0;
  return new Date(addMonths(now, months).getTime() + kept);
}

/** Payer son abonnement en ligne, et l'historique. */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfig,
    private readonly plans: PlansService,
    private readonly mail: MailService,
    @Inject(TILL) private readonly till: Till | null,
  ) {}

  private mine(userId: number, db: Db = this.prisma) {
    return db.subscription.findUnique({ where: { userId }, include: { plan: true } });
  }

  async buy(userId: number, slug: string, months: number) {
    if (!this.till) throw new Refusal(503, "Le paiement en ligne n'est pas encore ouvert.");
    const [plan, mine] = await Promise.all([this.plans.get(slug), this.mine(userId)]);
    const same = mine?.planSlug === slug;
    if (plan.price === 0) throw new Refusal(409, "Cette offre est gratuite : écris-nous pour l'activer.");
    if (plan.retiredAt && !same) throw new Refusal(409, "Cette offre n'est plus au catalogue.");
    const running = mine && (!mine.renewsAt || mine.renewsAt > new Date());
    if (running && !mine.renewsAt) throw new Refusal(409, "Ton abonnement n'a pas d'échéance : écris-nous pour le changer.");
    if (running && !same && plan.price < mine.plan.price)
      throw new Refusal(409, `Tu pourras passer à ${plan.name} à la fin de ton abonnement ${mine.plan.name}.`);

    const id = randomUUID().replaceAll("-", "");
    const amount = plan.price * months;
    // Écrit avant d'ouvrir la page : un paiement ne peut pas arriver sans que l'on sache pour qui.
    await this.prisma.payment.create({ data: { id, userId, planSlug: slug, months, amount } });
    const url = await this.till.start({
      order: id, amount, what: `${plan.name} ${months} mois`,
      notify: `${this.config.host}/api/payments/paid`, back: `${this.config.host}/api/payments/back`,
    }).catch(async (error: unknown) => {
      await this.prisma.payment.deleteMany({ where: { id } });
      throw error;
    });
    return { payment: id, url };
  }

  /** On redemande toujours au fournisseur : n'importe qui peut nous écrire. */
  async settle(id: string): Promise<Paid> {
    const payment = await this.prisma.payment.findUnique({ where: { id }, include: { plan: true, user: true } });
    if (!payment || !this.till) throw new Refusal(404, "Ce paiement n'existe pas.");
    if (payment.status !== "attente") return payment.status;
    const status = await this.till.check(id, payment.amount);
    if (status === "attente") return status;

    const now = new Date();
    const until = await this.prisma.$transaction(async (db) => {
      // Deux confirmations en même temps ne prolongent qu'une fois.
      const { count } = await db.payment.updateMany({
        where: { id, status: "attente" }, data: { status, paidAt: status === "payee" ? now : null },
      });
      if (count === 0 || status !== "payee" || payment.userId === null) return null;
      // Deux paiements différents du même compte s'ajoutent, l'un après l'autre.
      await db.$queryRaw`SELECT id FROM users WHERE id = ${payment.userId} FOR UPDATE`;
      const mine = await this.mine(payment.userId, db);
      const renewsAt = renewal(now, mine, payment.plan, payment.months);
      const data = { planSlug: payment.planSlug, renewsAt, startedAt: mine?.planSlug === payment.planSlug ? mine.startedAt : now };
      await db.subscription.upsert({ where: { userId: payment.userId }, create: { userId: payment.userId, ...data }, update: data });
      return renewsAt;
    });
    if (until && payment.user)
      this.mail.later(payment.user.email, `Paiement reçu : ${payment.plan.name}`, [
        `Bonjour ${payment.user.name},`,
        `Nous avons reçu ${payment.amount} FCFA pour ${payment.plan.name}, ${payment.months} mois. Référence : ${id}.`,
        `Ton abonnement va jusqu'au ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Douala" }).format(until)}.`,
      ], { label: "Voir mon abonnement", path: "/abonnements" });
    return status;
  }

  /** Les paiements encore en attente sont redemandés : la notification a pu se perdre. */
  async of(userId: number) {
    if (this.till) {
      const pending = await this.prisma.payment.findMany({
        where: { userId, status: "attente", at: { gt: new Date(Date.now() - PENDING) } }, orderBy: { at: "desc" }, take: 3, select: { id: true },
      });
      // Quatre secondes au plus : la page ne reste pas bloquée si CinetPay traîne.
      const asked = Promise.allSettled(pending.map(({ id }) => this.settle(id)));
      await Promise.race([asked, setTimeout(4_000, null, { ref: false })]);
    }
    const rows = await this.prisma.payment.findMany({
      // Une page de paiement ouverte puis laissée n'est pas un paiement.
      where: { userId, OR: [{ status: { not: "attente" } }, { at: { gt: new Date(Date.now() - PENDING) } }] },
      orderBy: { at: "desc" }, take: 100, include: { plan: true },
    });
    return { open: this.till !== null, payments: rows.map((row) => ({ ...told(row), name: row.plan.name })) };
  }

  // --- Pour la console ---

  async all(page: number) {
    const [rows, total] = await Promise.all([
      this.prisma.payment.findMany({
        orderBy: { at: "desc" }, take: PAGE, skip: page * PAGE, include: { plan: true, user: { select: { id: true, name: true, email: true } } },
      }),
      this.prisma.payment.count(),
    ]);
    return { payments: rows.map((row) => ({ ...told(row), name: row.plan.name, user: row.user })), total, page, size: PAGE };
  }
}
