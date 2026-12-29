import { Injectable } from "@nestjs/common";
import { euroCents } from "../common/money.js";
import { Refusal } from "../common/refusal.js";
import type { Plan } from "../generated/prisma/client.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";

export type PlanFields = Pick<Plan, "code" | "name" | "summary" | "benefits" | "price" | "featured"> & { ai_weekly: number; summary_en: string; benefits_en: string[]; world?: number };

/** Le prix international d'une offre, en centimes. */
export const worldOf = ({ price, world }: Pick<Plan, "price" | "world">) => (price === 0 ? 0 : world || euroCents(price));

const columns = ({ ai_weekly, summary_en, benefits_en, ...fields }: PlanFields) => ({ ...fields, aiWeekly: ai_weekly, summaryEn: summary_en, benefitsEn: benefits_en });
/** On n'en conseille qu'une. */
const alone = (slug: string, { featured }: PlanFields, db: Db) => (featured ? db.plan.updateMany({ where: { slug: { not: slug } }, data: { featured: false } }) : null);

const told = ({ slug, code, name, summary, summaryEn, benefits, benefitsEn, featured, price, world, aiWeekly, retiredAt }: Plan) => ({
  // `euros` : le prix d'Afrique, pour qui n'y compte pas en FCFA.
  euros: euroCents(price), world: worldOf({ price, world }),
  slug, code, name, summary, summary_en: summaryEn, benefits, benefits_en: benefitsEn, featured, price, ai_weekly: aiWeekly, retired: retiredAt !== null,
});

/** Deux semaines pour essayer, une seule fois par compte. */
export const TRIAL = { plan: "caracal", days: 14 } as const;

/** Les offres Zendaya, et l'abonnement de chaque compte. Les premières viennent de la migration de départ. */
@Injectable()
export class PlansService {
  constructor(private readonly prisma: PrismaService) {}

  /** Avec les offres retirées et leur nombre d'abonnés : pour la console. */
  async all() {
    const rows = await this.prisma.plan.findMany({ orderBy: { rank: "asc" }, include: { _count: { select: { subscriptions: true } } } });
    return rows.map((row) => ({ ...told(row), accounts: row._count.subscriptions }));
  }

  async get(slug: string, db: Db = this.prisma): Promise<Plan> {
    const plan = await db.plan.findUnique({ where: { slug } });
    if (!plan) throw new Refusal(404, "Cette offre n'existe pas.");
    return plan;
  }

  async add(slug: string, fields: PlanFields, db: Db) {
    const { _max } = await db.plan.aggregate({ _max: { rank: true } });
    await alone(slug, fields, db);
    try {
      return told(await db.plan.create({ data: { slug, ...columns(fields), rank: (_max.rank ?? 0) + 1 } }));
    } catch (error) {
      if (isDuplicate(error)) throw new Refusal(409, "Une offre porte déjà cet identifiant.");
      throw error;
    }
  }

  /** Retirée, une offre quitte le catalogue mais reste à ceux qui l'ont. */
  async edit(before: Plan, { retired, ...fields }: PlanFields & { retired: boolean }, db: Db) {
    const retiredAt = retired ? before.retiredAt ?? new Date() : null;
    await alone(before.slug, fields, db);
    return told(await db.plan.update({ where: { slug: before.slug }, data: { ...columns(fields), retiredAt } }));
  }

  // --- L'abonnement d'un compte ---

  async subscription(userId: number, db: Db = this.prisma) {
    const row = await db.subscription.findUnique({ where: { userId } });
    return row && {
      plan: row.planSlug, started_at: row.startedAt.getTime(), renews_at: row.renewsAt?.getTime() ?? null, seats: row.seats, trial: row.trial,
    };
  }

  /** Ce dont ce compte profite aujourd'hui : son abonnement, ou la place qu'on lui a offerte. */
  async enjoyed(userId: number, db: Db = this.prisma): Promise<{ plan: Plan; from: string | null } | null> {
    const include = { plan: true, user: { select: { name: true } } } as const;
    const running = { OR: [{ renewsAt: null }, { renewsAt: { gt: new Date() } }] };
    const [mine, seat] = await Promise.all([
      db.subscription.findFirst({ where: { userId, ...running }, include }),
      db.seat.findUnique({ where: { userId }, select: { id: true, ownerId: true } }),
    ]);
    // Le titulaire a la première place ; s'il en paie moins qu'avant, les derniers invités n'en ont plus.
    const before = seat ? await db.seat.count({ where: { ownerId: seat.ownerId, id: { lt: seat.id } } }) : 0;
    const shared = seat && await db.subscription.findFirst({ where: { userId: seat.ownerId, seats: { gt: before + 1 }, ...running }, include });
    if (shared && (!mine || shared.plan.rank > mine.plan.rank)) return { plan: shared.plan, from: shared.user.name };
    return mine && { plan: mine.plan, from: null };
  }

  async catalogue() {
    return (await this.prisma.plan.findMany({ where: { retiredAt: null }, orderBy: { rank: "asc" } })).map(told);
  }

  /** Le catalogue vu par ce compte. */
  async offered(userId: number) {
    const mine = await this.subscription(userId);
    const plans = await this.prisma.plan.findMany({
      where: { OR: [{ retiredAt: null }, { slug: mine?.plan ?? "" }] }, orderBy: { rank: "asc" },
    });
    const [{ trialAt }, enjoyed] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { trialAt: true } }), this.enjoyed(userId),
    ]);
    return {
      subscription: mine, plans: plans.map(told),
      shared: enjoyed?.from ? { plan: enjoyed.plan.slug, name: enjoyed.plan.name, from: enjoyed.from } : null,
      trial: trialAt === null && !enjoyed && plans.some(({ slug, retiredAt }) => slug === TRIAL.plan && !retiredAt) ? TRIAL : null,
    };
  }

  /** Ouvre, change ou renouvelle. Renouveler la même offre garde sa date de début. */
  async subscribe(userId: number, slug: string, renewsAt: Date | null, db: Db) {
    const [plan, mine] = [await this.get(slug, db), await db.subscription.findUnique({ where: { userId } })];
    const same = mine?.planSlug === slug;
    if (plan.retiredAt && !same) throw new Refusal(409, "Cette offre n'est plus au catalogue.");
    const data = { planSlug: slug, renewsAt, startedAt: same ? mine.startedAt : new Date(), trial: false, reminded: 0 };
    await db.subscription.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  }

  async startTrial(userId: number, needsAddress: boolean) {
    const plan = await this.get(TRIAL.plan);
    const now = new Date();
    await this.prisma.$transaction(async (db) => {
      const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
      if (needsAddress && !user.emailVerifiedAt) throw new Refusal(409, "Il faut d'abord vérifier votre adresse e-mail, dans Profil.");
      if (plan.retiredAt || await this.enjoyed(userId, db)) throw new Refusal(409, "L'essai est réservé aux comptes sans abonnement.");
      // Deux clics à la fois n'ouvrent qu'un essai.
      const { count } = await db.user.updateMany({ where: { id: userId, trialAt: null }, data: { trialAt: now } });
      if (count === 0) throw new Refusal(409, "L'essai gratuit a déjà servi sur ce compte.");
      const data = { planSlug: plan.slug, startedAt: now, renewsAt: new Date(now.getTime() + TRIAL.days * 86_400_000), seats: 1, trial: true, reminded: 0 };
      await db.subscription.upsert({ where: { userId }, create: { userId, ...data }, update: data });
    });
  }

  /** Rend l'offre arrêtée. */
  async unsubscribe(userId: number, db: Db): Promise<string> {
    const mine = await db.subscription.findUnique({ where: { userId } });
    if (!mine) throw new Refusal(404, "Ce compte n'a pas d'abonnement.");
    await db.subscription.deleteMany({ where: { userId } });
    return mine.planSlug;
  }
}
