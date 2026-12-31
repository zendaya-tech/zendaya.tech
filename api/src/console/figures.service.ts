import { Injectable } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { may } from "../accounts/team.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

export const PERIODS = [7, 30, 90, 365] as const;
export type Period = (typeof PERIODS)[number];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const { sql } = Prisma;
/** À l'heure de Douala : UTC+1, toute l'année. */
const local = (column: Prisma.Sql) => sql`(${column} AT TIME ZONE 'Africa/Douala')`;
const iso = (at: number) => new Date(at).toISOString();

/** `value` compte ; `extra` accompagne : une somme d'argent, des jetons. */
type Row = { at: string; value: bigint; extra: bigint | null };
type Slot = { day: number; hour: number; value: bigint };

/** Une période de la vie de Zendaya : les paiements, les inscriptions, les abonnements et l'IA. Les paiements d'essai n'y sont jamais. */
@Injectable()
export class FiguresService {
  constructor(private readonly prisma: PrismaService, private readonly accounts: AccountsService) {}

  async read(userId: number, days: Period) {
    const rights = await this.accounts.rights(userId);
    const span = spanOf(days);
    const [joined, paid, shop, failed, ai, site] = await Promise.all([
      this.count(span, sql`users`, sql`created_at`),
      this.count(span, sql`payments`, sql`paid_at`, sql`status = 'payee' AND NOT test`, sql`amount`),
      this.count(span, sql`purchases`, sql`paid_at`, sql`pay = 'payee' AND NOT test`, sql`total`),
      this.count(span, sql`payments`, sql`at`, sql`status = 'refusee' AND NOT test`),
      this.days(span, sql`ai_usage`, sql`requests`),
      this.days(span, sql`site_questions`, sql`asked`),
    ]);
    const [askers, before, methods, plans, dues, hours, models, top] = await Promise.all([
      this.askers(span), this.before(span), this.methods(span), this.plans(span), this.dues(), this.hours(span), this.models(span),
      may(rights, "comptes.voir") ? this.top(span) : null,
    ]);
    const at = (rows: Row[], name: string, what: "value" | "extra" = "value") => Number(rows.find((row) => row.at === name)?.[what] ?? 0);
    return {
      by: span.by,
      points: span.names.map((name) => ({
        at: name, accounts: at(joined, name),
        payments: at(paid, name), revenue: at(paid, name, "extra"), shop: at(shop, name, "extra"), refused: at(failed, name),
        requests: at(ai, name), tokens: at(ai, name, "extra"), questions: at(site, name),
      })),
      askers, before, methods, plans, dues, hours, models, top,
    };
  }

  /** Des lignes datées, rangées par jour ou par mois. */
  private count({ from, format }: Span, table: Prisma.Sql, column: Prisma.Sql, only = sql`true`, sum = sql`0`) {
    return this.prisma.$queryRaw<Row[]>`
      SELECT to_char(${local(column)}, ${format}) AS at, count(*) AS value, sum(${sum})::bigint AS extra
      FROM ${table} WHERE ${column} >= ${from} AND ${only} GROUP BY 1`;
  }

  /** L'IA est déjà comptée par jour : on additionne. */
  private days({ first, format }: Span, table: Prisma.Sql, column: Prisma.Sql) {
    return this.prisma.$queryRaw<Row[]>`
      SELECT to_char(day, ${format}) AS at, sum(${column})::bigint AS value, sum(tokens)::bigint AS extra FROM ${table} WHERE day >= ${first}::date GROUP BY 1`;
  }

  private async askers({ first }: Span) {
    const [row] = await this.prisma.$queryRaw<{ total: bigint }[]>`SELECT count(DISTINCT user_id) AS total FROM ai_usage WHERE day >= ${first}::date`;
    return Number(row!.total);
  }

  /** Les mêmes totaux, une période plus tôt et jusqu'au même moment : la journée en cours n'est pas comparée à une journée entière. */
  private async before({ past, until, pastDays }: Span) {
    const span = { gte: past, lt: until };
    const [accounts, paid, shop, ai] = await Promise.all([
      this.prisma.user.count({ where: { createdAt: span } }),
      this.prisma.payment.aggregate({ where: { status: "payee", test: false, paidAt: span }, _sum: { amount: true } }),
      this.prisma.purchase.aggregate({ where: { pay: "payee", test: false, paidAt: span }, _sum: { total: true } }),
      this.prisma.aiUsage.aggregate({ where: { day: pastDays }, _sum: { requests: true } }),
    ]);
    return { accounts, revenue: (paid._sum.amount ?? 0) + (shop._sum.total ?? 0), requests: ai._sum.requests ?? 0 };
  }

  /** Par moyen de paiement : les abonnements et la boutique ensemble. */
  private async methods({ from }: Span) {
    const rows = await this.prisma.$queryRaw<{ name: string; count: bigint; amount: bigint }[]>`
      SELECT method AS name, count(*) AS count, sum(amount)::bigint AS amount FROM (
        SELECT method, amount FROM payments WHERE status = 'payee' AND NOT test AND paid_at >= ${from}
        UNION ALL SELECT method, total FROM purchases WHERE pay = 'payee' AND NOT test AND paid_at >= ${from}
      ) AS every GROUP BY 1 ORDER BY 3 DESC, 1`;
    return rows.map((row) => ({ name: row.name, count: Number(row.count), amount: Number(row.amount) }));
  }

  /** Chaque offre : ce qu'elle a rapporté, et combien de personnes l'ont en ce moment. */
  private async plans({ from }: Span) {
    const now = new Date();
    const [plans, paid, active] = await Promise.all([
      this.prisma.plan.findMany({ orderBy: { rank: "asc" }, select: { slug: true, name: true, retiredAt: true } }),
      this.prisma.payment.groupBy({ by: ["planSlug"], where: { status: "payee", test: false, paidAt: { gte: from } }, _count: true, _sum: { amount: true } }),
      this.prisma.subscription.groupBy({ by: ["planSlug", "trial"], where: { OR: [{ renewsAt: null }, { renewsAt: { gt: now } }] }, _count: true }),
    ]);
    return plans.map(({ slug, name, retiredAt }) => {
      const sold = paid.find((one) => one.planSlug === slug);
      const held = (trial: boolean) => active.find((one) => one.planSlug === slug && one.trial === trial)?._count ?? 0;
      return { name, retired: retiredAt !== null, count: sold?._count ?? 0, amount: sold?._sum.amount ?? 0, active: held(false), trials: held(true) };
    }).filter((one) => !one.retired || one.count + one.active + one.trials > 0);
  }

  /** Les trente jours qui viennent : quand les abonnements arrivent à échéance. */
  private async dues() {
    const today = Math.floor((Date.now() + HOUR) / DAY) * DAY;
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT to_char(${local(sql`renews_at`)}, 'YYYY-MM-DD') AS at, count(*) AS value, 0::bigint AS extra
      FROM subscriptions WHERE NOT trial AND renews_at >= now() AND renews_at < ${new Date(today - HOUR + 30 * DAY)} GROUP BY 1`;
    return Array.from({ length: 30 }, (_, index) => {
      const at = iso(today + index * DAY).slice(0, 10);
      return { at, count: Number(rows.find((row) => row.at === at)?.value ?? 0) };
    });
  }

  /** Les moments de la semaine : sept jours, lundi d'abord, de vingt-quatre heures. */
  private async hours({ from }: Span) {
    const slots = async (table: Prisma.Sql, column: Prisma.Sql, only = sql`true`, value = sql`count(*)`) => {
      const rows = await this.prisma.$queryRaw<Slot[]>`
        SELECT extract(isodow FROM ${local(column)})::int AS day, extract(hour FROM ${local(column)})::int AS hour, ${value} AS value
        FROM ${table} WHERE ${column} >= ${from} AND ${only} GROUP BY 1, 2`;
      const week = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
      for (const { day, hour, value: total } of rows) week[day - 1]![hour] = Number(total);
      return week;
    };
    const [accounts, payments, ai, since] = await Promise.all([
      slots(sql`users`, sql`created_at`), slots(sql`payments`, sql`paid_at`, sql`status = 'payee' AND NOT test`),
      slots(sql`ai_hours`, sql`hour`, sql`true`, sql`sum(requests)::bigint`), this.prisma.aiHour.aggregate({ _min: { hour: true } }),
    ]);
    // Les heures de l'IA ne se comptent que depuis ce jour-là.
    return { accounts, payments, ai, since: since._min.hour?.getTime() ?? null };
  }

  private async models({ from }: Span) {
    const rows = await this.prisma.aiHour.groupBy({ by: ["model"], where: { hour: { gte: from } }, _sum: { requests: true, tokens: true } });
    return rows.map(({ model, _sum }) => ({ name: model, requests: _sum.requests ?? 0, tokens: Number(_sum.tokens ?? 0) })).sort((a, b) => b.requests - a.requests);
  }

  /** Ceux qui s'en servent le plus, pour qui a déjà le droit de voir les comptes. */
  private async top({ first }: Span) {
    const rows = await this.prisma.aiUsage.groupBy({
      by: ["userId"], where: { day: { gte: new Date(first) } }, _sum: { requests: true, tokens: true }, orderBy: { _sum: { tokens: "desc" } }, take: 8,
    });
    const people = await this.prisma.user.findMany({ where: { id: { in: rows.map(({ userId }) => userId) } }, select: { id: true, name: true, email: true } });
    return rows.map(({ userId, _sum }) => ({
      ...people.find(({ id }) => id === userId)!, requests: _sum.requests ?? 0, tokens: Number(_sum.tokens ?? 0),
    }));
  }
}

type Span = ReturnType<typeof spanOf>;
/** Une période finit aujourd'hui. L'année se lit par mois entiers, le reste par jour. */
function spanOf(days: Period) {
  const today = Math.floor((Date.now() + HOUR) / DAY) * DAY;
  const day = new Date(today);
  const month = (back: number) => Date.UTC(day.getUTCFullYear(), day.getUTCMonth() - back, 1);
  const yearly = days === 365;
  const first = yearly ? month(11) : today - (days - 1) * DAY;
  const past = yearly ? month(23) : first - days * DAY;
  const until = new Date();
  if (yearly) until.setUTCFullYear(until.getUTCFullYear() - 1);
  else until.setTime(until.getTime() - days * DAY);
  return {
    by: yearly ? "mois" as const : "jour" as const, format: yearly ? "YYYY-MM" : "YYYY-MM-DD",
    // Minuit à Douala, c'est une heure plus tôt en temps universel.
    first: iso(first).slice(0, 10), from: new Date(first - HOUR), past: new Date(past - HOUR), until,
    pastDays: { gte: new Date(past), lte: until },
    names: Array.from({ length: yearly ? 12 : days }, (_, index) => iso(yearly ? month(11 - index) : first + index * DAY).slice(0, yearly ? 7 : 10)),
  };
}
