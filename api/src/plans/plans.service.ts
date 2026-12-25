import { Injectable } from "@nestjs/common";
import { Refusal } from "../common/refusal.js";
import type { Plan } from "../generated/prisma/client.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";

export type PlanFields = Pick<Plan, "code" | "name" | "summary" | "benefits" | "price">;

const told = ({ slug, code, name, summary, benefits, price, retiredAt }: Plan) => ({
  slug, code, name, summary, benefits, price, retired: retiredAt !== null,
});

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
    try {
      return told(await db.plan.create({ data: { slug, ...fields, rank: (_max.rank ?? 0) + 1 } }));
    } catch (error) {
      if (isDuplicate(error)) throw new Refusal(409, "Une offre porte déjà cet identifiant.");
      throw error;
    }
  }

  /** Retirée, une offre quitte le catalogue mais reste à ceux qui l'ont. */
  async edit(before: Plan, { retired, ...fields }: PlanFields & { retired: boolean }, db: Db) {
    const retiredAt = retired ? before.retiredAt ?? new Date() : null;
    return told(await db.plan.update({ where: { slug: before.slug }, data: { ...fields, retiredAt } }));
  }

  // --- L'abonnement d'un compte ---

  async subscription(userId: number, db: Db = this.prisma) {
    const row = await db.subscription.findUnique({ where: { userId } });
    return row && { plan: row.planSlug, started_at: row.startedAt.getTime(), renews_at: row.renewsAt?.getTime() ?? null };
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
    return { subscription: mine, plans: plans.map(told) };
  }

  /** Ouvre, change ou renouvelle. Renouveler la même offre garde sa date de début. */
  async subscribe(userId: number, slug: string, renewsAt: Date | null, db: Db) {
    const [plan, mine] = [await this.get(slug, db), await db.subscription.findUnique({ where: { userId } })];
    const same = mine?.planSlug === slug;
    if (plan.retiredAt && !same) throw new Refusal(409, "Cette offre n'est plus au catalogue.");
    const data = { planSlug: slug, renewsAt, startedAt: same ? mine.startedAt : new Date() };
    await db.subscription.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  }

  /** Rend l'offre arrêtée. */
  async unsubscribe(userId: number, db: Db): Promise<string> {
    const mine = await db.subscription.findUnique({ where: { userId } });
    if (!mine) throw new Refusal(404, "Ce compte n'a pas d'abonnement.");
    await db.subscription.deleteMany({ where: { userId } });
    return mine.planSlug;
  }
}
