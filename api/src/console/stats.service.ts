import { Injectable } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { may } from "../accounts/team.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AuditQuery, PaymentsQuery, UsersQuery } from "./console.dto.js";
import { auditWhere } from "./text.js";
import { usersWhere } from "./users.service.js";

const ROWS = 10_000;

/** Un tableur lit « =… » comme une formule, et l'exécute : ce texte-là vient d'inconnus. */
const cell = (value: unknown) => {
  const text = value instanceof Date ? value.toISOString() : String(value ?? "");
  const safe = typeof value !== "number" && /^[\s]*[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};
/** Point-virgule et marque d'ordre : c'est ce qu'attend Excel en français. */
const csv = (head: string[], rows: unknown[][]) => `\uFEFF${[head, ...rows].map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;

/** Les courbes, les pastilles et les exports de la console. */
@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService, private readonly accounts: AccountsService) {}

  /**
   * Douze mois, à l'heure de Douala. « Perdus » : les abonnements arrivés à
   * échéance ce mois-là et jamais repris ; un essai terminé n'en est pas un.
   */
  async months() {
    const month = (column: Prisma.Sql) => Prisma.sql`to_char(${column} AT TIME ZONE 'Africa/Douala', 'YYYY-MM')`;
    type Row = { month: string; total: bigint };
    const [joined, paid, lost] = await Promise.all([
      this.prisma.$queryRaw<Row[]>`SELECT ${month(Prisma.sql`created_at`)} AS month, count(*) AS total FROM users GROUP BY 1`,
      this.prisma.$queryRaw<Row[]>`SELECT ${month(Prisma.sql`paid_at`)} AS month, sum(amount)::bigint AS total FROM payments WHERE status = 'payee' AND NOT test AND paid_at IS NOT NULL GROUP BY 1`,
      this.prisma.$queryRaw<Row[]>`SELECT ${month(Prisma.sql`renews_at`)} AS month, count(*) AS total FROM subscriptions WHERE renews_at < now() AND NOT trial GROUP BY 1`,
    ]);
    const now = new Date(Date.now() + 3_600_000);
    const find = (rows: Row[], name: string) => Number(rows.find((row) => row.month === name)?.total ?? 0);
    return Array.from({ length: 12 }, (_, index) => {
      const name = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1)).toISOString().slice(0, 7);
      return { month: name, accounts: find(joined, name), revenue: find(paid, name), lost: find(lost, name) };
    });
  }

  /** Ce qui attend quelqu'un, pour les seules parties que cette personne ouvre. */
  async inbox(userId: number) {
    const rights = await this.accounts.rights(userId);
    const count = (open: boolean, job: () => Promise<number>) => (open ? job() : Promise.resolve(0));
    const [shop, orders, tickets, leads, overdue, asking, payouts] = await Promise.all([
      count(may(rights, "kora.verifier"), () => this.prisma.listing.count({ where: { nextSha256: { not: null } } })),
      count(may(rights, "boutique.gerer"), () => this.prisma.purchase.count({ where: { status: "nouvelle", pay: "sans" } })),
      count(may(rights, "aide.repondre"), () => this.prisma.ticket.count({ where: { waiting: true, closedAt: null } })),
      count(may(rights, "aide.repondre"), () => this.prisma.lead.count({ where: { doneAt: null } })),
      count(may(rights, "abonnements.gerer"), () => this.prisma.subscription.count({ where: { renewsAt: { lt: new Date() }, trial: false } })),
      count(may(rights, "revendeurs.verifier"), () => this.prisma.reseller.count({ where: { state: "attente" } })),
      count(may(rights, "revendeurs.payer"), () => this.prisma.payout.count({ where: { state: "demande" } })),
    ]);
    return { shop, orders, tickets, leads, overdue, resellers: asking + payouts };
  }

  // --- Exports ---

  async users(query: UsersQuery) {
    const rows = await this.prisma.user.findMany({ where: usersWhere(query), include: { subscription: true, teamRoles: true }, orderBy: { id: "desc" }, take: ROWS });
    return csv(["Numéro", "Nom", "E-mail", "Téléphone", "Inscrit le", "Rôle", "Suspendu", "Abonnement", "Échéance"], rows.map((row) => [
      row.id, row.name, row.email, row.phone, row.createdAt, this.accounts.isAdmin(row) ? "Administrateur" : row.teamRoles.map(({ name }) => name).join(", "), row.suspendedAt ? "oui" : "non",
      row.subscription?.planSlug, row.subscription?.renewsAt,
    ]));
  }

  async payments({ status, method, provider }: PaymentsQuery) {
    const where = { ...(status ? { status } : {}), ...(method ? { method } : {}), ...(provider ? { provider } : {}) };
    const rows = await this.prisma.payment.findMany({ where, include: { user: true }, orderBy: { at: "desc" }, take: ROWS });
    return csv(["Référence", "Demandé le", "Payé le", "État", "Offre", "Mois", "Personnes", "Montant (FCFA)", "Encaissé (€)", "Tarif", "Moyen", "Service", "Essai", "Compte", "E-mail"], rows.map((row) => [
      row.id, row.at, row.paidAt, row.status, row.planSlug, row.months, row.seats, row.amount, row.euros === null ? "" : row.euros / 100, row.zone, row.method, row.provider, row.test ? "oui" : "non", row.userId, row.user?.email,
    ]));
  }

  async audit(query: AuditQuery) {
    const rows = await this.prisma.auditEntry.findMany({ where: auditWhere(query), orderBy: { id: "desc" }, take: ROWS });
    return csv(["Numéro", "Date", "Qui", "Action", "Sur quoi", "Détail"], rows.map((row) => [row.id, row.at, row.actorEmail, row.action, row.target, row.detail]));
  }
}
