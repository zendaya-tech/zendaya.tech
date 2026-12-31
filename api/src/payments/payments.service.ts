import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { Injectable } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { euroCents, francsOf, written } from "../common/money.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { Payment, Plan, Subscription } from "../generated/prisma/client.js";
import { MailService } from "../mail/mail.service.js";
import { NoticesService } from "../notices/notices.service.js";
import { PlansService, worldOf } from "../plans/plans.service.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";
import { CashService } from "./cash.service.js";
import { receipt } from "./receipt.js";
import type { Method, Paid } from "./till.js";

const DAY = 86_400_000;
const PAGE = 50;
/** Au-delà, aucun service ne confirmera plus rien. */
const PENDING = 2 * DAY;

const longDay = (at: Date) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Douala" }).format(at);
const told = ({ id, planSlug, months, seats, amount, euros, zone, status, method, provider, test, at, paidAt }: Payment) => ({
  id, plan: planSlug, months, seats, amount, euros, zone, status, method, provider, test, at: at.getTime(), paid_at: paidAt?.getTime() ?? null,
});

function addMonths(from: Date, months: number): Date {
  const to = new Date(from);
  to.setUTCMonth(to.getUTCMonth() + months);
  // Le 31 janvier plus un mois : le dernier jour de février, pas le 3 mars.
  if (to.getUTCDate() !== from.getUTCDate()) to.setUTCDate(0);
  return to;
}

/** « cfa » : le prix d'Afrique en FCFA ; « afrique » : le même en euros ; « monde » : le tarif international. */
export const ZONES = ["cfa", "afrique", "monde"] as const;
export type Zone = (typeof ZONES)[number];

/** Douze mois au prix de dix. */
const share = (months: number, seats: number) => seats * (months === 12 ? 10 : months);
export const priceOf = (plan: Pick<Plan, "price">, months: number, seats: number) => plan.price * share(months, seats);
/** Le prix en euros, et le même en FCFA pour un service qui n'encaisse que ça. */
export function quote(plan: Pick<Plan, "price" | "world">, zone: Zone, months: number, seats: number): { amount: number; euros?: number } {
  const count = share(months, seats);
  if (zone === "monde") return { amount: francsOf(worldOf(plan) * count), euros: worldOf(plan) * count };
  return { amount: plan.price * count, ...(zone === "afrique" ? { euros: euroCents(plan.price) * count } : {}) };
}

type Mine = Subscription & { plan: Plan };
type Gift = { user: { id: number; name: string; email: string }; plan: string; months: number; until: Date };
const rate = (plan: Pick<Plan, "price">, seats: number) => plan.price * seats;

/**
 * Jusqu'à quand va l'abonnement après ce paiement. Le même se prolonge ; un
 * plus cher (une autre offre, ou plus de places) commence tout de suite, et
 * les jours déjà payés sont convertis à son prix. Un essai n'a rien coûté :
 * ses jours ne se convertissent pas.
 */
export function renewal(now: Date, mine: Mine | null, plan: Plan, months: number, seats = 1): Date {
  const left = mine?.renewsAt && mine.renewsAt > now ? mine.renewsAt.getTime() - now.getTime() : 0;
  if (mine && left > 0 && mine.planSlug === plan.slug && (mine.seats ?? 1) === seats) return addMonths(mine.renewsAt!, months);
  const kept = mine && !mine.trial && plan.price > 0 ? Math.floor(left * Math.min(1, rate(mine.plan, mine.seats ?? 1) / rate(plan, seats))) : 0;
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
    private readonly notices: NoticesService,
    private readonly accounts: AccountsService,
    private readonly cash: CashService,
  ) {}

  private mine(userId: number, db: Db = this.prisma) {
    return db.subscription.findUnique({ where: { userId }, include: { plan: true } });
  }

  async buy(userId: number, slug: string, months: number, seats: number, method: Method | undefined, zone: Zone, phone = "") {
    const [plan, mine, team] = await Promise.all([this.plans.get(slug), this.mine(userId), this.accounts.inTeam(userId)]);
    const same = mine?.planSlug === slug;
    if (plan.price === 0) throw new Refusal(409, "Cette offre est gratuite : écrivez-nous pour l'activer.");
    if (plan.retiredAt && !same) throw new Refusal(409, "Cette offre n'est plus au catalogue.");
    const running = mine && (!mine.renewsAt || mine.renewsAt > new Date());
    if (running && !mine.renewsAt) throw new Refusal(409, "Votre abonnement n'a pas d'échéance : écrivez-nous pour le changer.");
    if (running && !mine.trial && rate(plan, seats) < rate(mine.plan, mine.seats))
      throw new Refusal(409, same ? "Vous pourrez réduire le nombre de places à la fin de votre abonnement."
        : `Vous pourrez passer à ${plan.name} à la fin de votre abonnement ${mine.plan.name}.`);

    const id = randomUUID().replaceAll("-", "");
    const price = quote(plan, zone, months, seats);
    // Écrit avant d'ouvrir la page : un paiement ne peut pas arriver sans que l'on sache pour qui.
    await this.prisma.payment.create({ data: { id, userId, planSlug: slug, months, seats, amount: price.amount, zone } });
    const bill = {
      order: id, ...price, ...(method ? { method } : {}), what: `${plan.name} ${months} mois${seats > 1 ? ` ${seats} personnes` : ""}`,
      notify: `${this.config.host}/api/payments/paid`, back: `${this.config.host}/api/payments/back`,
    };
    const { url, ussd, ...trace } = await (phone ? this.cash.collect(bill, phone, userId, team) : this.cash.start(bill, team).then((made) => ({ ...made, ussd: "" }))).catch(async (error: unknown) => {
      await this.prisma.payment.deleteMany({ where: { id } });
      throw error;
    });
    await this.prisma.payment.update({ where: { id }, data: trace });
    return { payment: id, url, ussd };
  }

  /** Où en est ce paiement, pour la page qui attend. Une panne du service n'est pas un refus. */
  async state(userId: number, id: string): Promise<{ status: Paid }> {
    if (await this.prisma.payment.count({ where: { id, userId } }) === 0) throw new Refusal(404, "Ce paiement n'existe pas.");
    return { status: await this.settle(id).catch(() => "attente" as const) };
  }

  /** On redemande toujours au fournisseur : n'importe qui peut nous écrire. */
  async settle(id: string, insist = false, hint = ""): Promise<Paid> {
    const payment = await this.prisma.payment.findUnique({ where: { id }, include: { plan: true, user: true } });
    if (!payment) throw new Refusal(404, "Ce paiement n'existe pas.");
    // Refusé une fois, on peut avoir réessayé sur la même page : le service nous le redit.
    if (payment.status === "payee" || (payment.status === "refusee" && !insist)) return payment.status;
    const status = await this.cash.check(id, payment.amount, payment, hint);
    if (status === "attente" || status === payment.status) return status;

    const now = new Date();
    const until = await this.prisma.$transaction(async (db) => {
      // Deux confirmations en même temps ne prolongent qu'une fois.
      const { count } = await db.payment.updateMany({
        where: { id, status: payment.status }, data: { status, paidAt: status === "payee" ? now : null },
      });
      if (count === 0 || status !== "payee" || payment.userId === null) return null;
      // Deux paiements différents du même compte s'ajoutent, l'un après l'autre.
      await db.$queryRaw`SELECT id FROM users WHERE id = ${payment.userId} FOR UPDATE`;
      const mine = await this.mine(payment.userId, db);
      const paidUntil = renewal(now, mine, payment.plan, payment.months, payment.seats);
      const renewsAt = await this.thankSponsor(payment.userId, now, db) ? addMonths(paidUntil, 1) : paidUntil;
      const data = {
        planSlug: payment.planSlug, renewsAt, seats: payment.seats, trial: false, reminded: 0,
        startedAt: mine?.planSlug === payment.planSlug && !mine.trial ? mine.startedAt : now,
      };
      await db.subscription.upsert({ where: { userId: payment.userId }, create: { userId: payment.userId, ...data }, update: data });
      return renewsAt;
    });
    if (until && payment.user) {
      this.notices.tell(payment.user.id, `Paiement reçu : ${payment.plan.name}`,
        `${written(payment)}. Votre abonnement va jusqu'au ${longDay(until)}.`, "/paiements");
      this.mail.later(payment.user.email, `Paiement reçu : ${payment.plan.name}`, [
        `Bonjour ${payment.user.name},`,
        `Nous avons reçu ${written(payment)} pour ${payment.plan.name}, ${payment.months} mois. Référence : ${id}.`,
        `Votre abonnement va jusqu'au ${longDay(until)}.`,
      ], { label: "Voir mon abonnement", path: "/abonnements" });
    }
    return status;
  }

  /**
   * Un abonnement offert par l'équipe, sans paiement. Le même se prolonge ;
   * personne ne perd une meilleure offre qu'il a payée.
   */
  async offer(email: string, slug: string, months: number, db: Db): Promise<Gift> {
    const plan = await this.plans.get(slug, db);
    if (plan.retiredAt) throw new Refusal(409, "Cette offre n'est plus au catalogue.");
    const user = await db.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });
    if (!user) throw new Refusal(404, `Aucun compte n'a l'adresse ${email}. Rien n'a été offert.`);
    await db.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
    const now = new Date();
    const mine = await this.mine(user.id, db);
    const running = mine && (!mine.renewsAt || mine.renewsAt > now);
    if (running && !mine.renewsAt) throw new Refusal(409, `L'abonnement de ${email} n'a déjà pas d'échéance. Rien n'a été offert.`);
    const same = running && !mine.trial && mine.planSlug === slug;
    if (running && !mine.trial && !same && rate(plan, 1) < rate(mine.plan, mine.seats))
      throw new Refusal(409, `${email} a déjà mieux : ${mine.plan.name}. Rien n'a été offert.`);
    const seats = same ? mine.seats : 1;
    const renewsAt = renewal(now, mine, plan, months, seats);
    const data = { planSlug: slug, renewsAt, seats, trial: false, reminded: 0, startedAt: same ? mine.startedAt : now };
    await db.subscription.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    return { user, plan: plan.name, months, until: renewsAt };
  }

  /** Une fois l'abonnement bien enregistré. */
  tellGift({ user, plan, months, until }: Gift) {
    this.notices.tell(user.id, `${plan} vous est offert`, `${months} mois offerts par l'équipe Zendaya. Votre abonnement va jusqu'au ${longDay(until)}.`, "/abonnements");
    this.mail.later(user.email, `${plan} vous est offert`, [
      `Bonjour ${user.name},`,
      `L'équipe Zendaya vous offre ${plan} pendant ${months} mois. Votre abonnement va jusqu'au ${longDay(until)}. Vous n'avez rien à payer.`,
    ], { label: "Voir mon abonnement", path: "/abonnements" });
  }

  /** Au premier paiement d'une personne parrainée : un mois offert aux deux. Dit si elle y a droit. */
  private async thankSponsor(userId: number, now: Date, db: Db): Promise<boolean> {
    const { count } = await db.user.updateMany({ where: { id: userId, referredById: { not: null }, referralAt: null }, data: { referralAt: now } });
    if (count === 0) return false;
    const { referredBy: sponsor } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { referredBy: true } });
    if (!sponsor || sponsor.suspendedAt) return true;
    const theirs = await this.mine(sponsor.id, db);
    if (theirs && !theirs.renewsAt) return true;
    const running = theirs && theirs.renewsAt! > now;
    const smallest = running ? null : await db.plan.findFirst({ where: { retiredAt: null, price: { gt: 0 } }, orderBy: { rank: "asc" } });
    if (!running && !smallest) return true;
    const data = running ? { renewsAt: addMonths(theirs.renewsAt!, 1), reminded: 0 }
      : { planSlug: smallest!.slug, startedAt: now, renewsAt: addMonths(now, 1), seats: 1, trial: false, reminded: 0 };
    if (running) await db.subscription.update({ where: { userId: sponsor.id }, data });
    else await db.subscription.upsert({ where: { userId: sponsor.id }, create: { userId: sponsor.id, ...data } as Subscription, update: data });
    this.notices.tell(sponsor.id, "Un mois offert, merci !", "Une personne que vous avez parrainée vient de s'abonner. Un mois est ajouté à votre abonnement.", "/abonnements");
    this.mail.later(sponsor.email, "Un mois offert, merci !", [
      `Bonjour ${sponsor.name},`,
      "Une personne que vous avez parrainée vient de s'abonner à Zendaya. Un mois est ajouté à votre abonnement.",
    ], { label: "Voir mon abonnement", path: "/abonnements" });
    return true;
  }

  /** Le reçu d'un paiement confirmé, en PDF. */
  async receipt(userId: number, id: string): Promise<Buffer> {
    const payment = await this.prisma.payment.findFirst({ where: { id, userId, status: "payee" }, include: { plan: true, user: true } });
    if (!payment?.user) throw new Refusal(404, "Ce paiement n'a pas de reçu.");
    return receipt({ ...payment, user: payment.user });
  }

  /** Les paiements encore en attente sont redemandés : la notification a pu se perdre. */
  async of(userId: number) {
    const pending = await this.prisma.payment.findMany({
      where: { userId, status: "attente", at: { gt: new Date(Date.now() - PENDING) } }, orderBy: { at: "desc" }, take: 3, select: { id: true },
    });
    // Quatre secondes au plus : la page ne reste pas bloquée si le service traîne.
    const asked = Promise.allSettled(pending.map(({ id }) => this.settle(id)));
    await Promise.race([asked, setTimeout(4_000, null, { ref: false })]);
    const rows = await this.prisma.payment.findMany({
      // Une page de paiement ouverte puis laissée n'est pas un paiement.
      where: { userId, OR: [{ status: { not: "attente" } }, { at: { gt: new Date(Date.now() - PENDING) } }] },
      orderBy: { at: "desc" }, take: 100, include: { plan: true },
    });
    const methods = await this.cash.methods(await this.accounts.inTeam(userId));
    return { open: methods.length > 0, methods, payments: rows.map((row) => ({ ...told(row), name: row.plan.name })) };
  }

  /** CamPay ne prévient qu'une fois, et la personne peut fermer la page : on redemande donc nous-mêmes. */
  async sweep(since: number) {
    const rows = await this.prisma.payment.findMany({
      where: { status: "attente", at: { gt: new Date(Date.now() - Math.min(since, PENDING)) } }, orderBy: { at: "desc" }, take: 100, select: { id: true },
    });
    for (const { id } of rows) await this.settle(id).catch(() => null);
  }

  // --- Pour la console ---

  async all(page: number, where: Partial<Pick<Payment, "status" | "method" | "provider">>) {
    const [rows, total] = await Promise.all([
      this.prisma.payment.findMany({
        where, orderBy: { at: "desc" }, take: PAGE, skip: page * PAGE, include: { plan: true, user: { select: { id: true, name: true, email: true } } },
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { payments: rows.map((row) => ({ ...told(row), name: row.plan.name, user: row.user })), total, page, size: PAGE };
  }
}
