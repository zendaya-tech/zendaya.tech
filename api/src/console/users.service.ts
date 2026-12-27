import { Injectable } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { areasOf } from "../accounts/team.js";
import { ClientsService } from "../clients/clients.service.js";
import { Refusal } from "../common/refusal.js";
import type { Prisma, Role, Subscription, User } from "../generated/prisma/client.js";
import { PlansService } from "../plans/plans.service.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "./audit.service.js";
import { like } from "./text.js";
import { type EditUserDto, PAGE, type SubscriptionDto, type UsersQuery } from "./console.dto.js";

const DAY = 86_400_000;
const ROLES: Record<Role, string> = { member: "membre", support: "support", comptable: "comptabilité", boutique: "boutique", admin: "administrateur" };

export function usersWhere({ q, state, plan }: UsersQuery): Prisma.UserWhereInput {
  const contains = like(q);
  const now = new Date();
  const running = { OR: [{ renewsAt: null }, { renewsAt: { gt: now } }] };
  const wanted: Record<NonNullable<UsersQuery["state"]>, Prisma.UserWhereInput> = {
    abonnes: { subscription: { ...running, trial: false } }, essais: { subscription: { ...running, trial: true } },
    expires: { subscription: { renewsAt: { lte: now } } }, suspendus: { suspendedAt: { not: null } }, equipe: { role: { not: "member" } },
  };
  return {
    AND: [
      q ? { OR: [{ email: contains }, { name: contains }, { phone: contains }] } : {},
      state ? wanted[state] : {}, plan ? { subscription: { planSlug: plan } } : {},
    ],
  };
}

/** Les comptes, vus et changés par la console. */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
    private readonly clients: ClientsService,
    private readonly plans: PlansService,
    private readonly audit: AuditService,
  ) {}

  private card(user: User & { subscription: Subscription | null }) {
    const { subscription: sub } = user;
    return {
      id: user.id, name: user.name, email: user.email, phone: user.phone, created_at: user.createdAt.getTime(),
      role: this.accounts.roleOf(user), owner: this.accounts.isOwner(user.id),
      suspended: user.suspendedAt !== null, two_factor: user.totp !== null, email_verified: user.emailVerifiedAt !== null,
      subscription: sub && { plan: sub.planSlug, started_at: sub.startedAt.getTime(), renews_at: sub.renewsAt?.getTime() ?? null, seats: sub.seats, trial: sub.trial },
    };
  }

  private async known(id: number, db: Db = this.prisma) {
    const user = await db.user.findUnique({ where: { id }, include: { subscription: true } });
    if (!user) throw new Refusal(404, "Ce compte n'existe pas.");
    return user;
  }

  /** Moi, et les parties de la console que mon rôle ouvre. */
  async me(id: number) {
    const user = await this.known(id);
    return { ...this.card(user), areas: areasOf(this.accounts.roleOf(user)) };
  }

  async detail(id: number) {
    const [user, sessions, apps] = await Promise.all([
      this.known(id),
      this.prisma.session.count({ where: { userId: id, clientId: null, refreshUntil: { gt: new Date() } } }),
      this.clients.granted(id),
    ]);
    return { ...this.card(user), sessions, apps };
  }

  async search(query: UsersQuery) {
    const { page } = query;
    const where = usersWhere(query);
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({ where, include: { subscription: true }, orderBy: { id: "desc" }, take: PAGE, skip: page * PAGE }),
      this.prisma.user.count({ where }),
    ]);
    return { users: rows.map((row) => this.card(row)), total, page, size: PAGE };
  }

  async metrics() {
    const ago = (days: number) => ({ gt: new Date(Date.now() - days * DAY) });
    const { user, client, subscription, listing, payment } = this.prisma;
    const [accounts, new_accounts, suspended, active, clients, subscriptions, overdue, waiting, paid] = await Promise.all([
      user.count(),
      user.count({ where: { createdAt: ago(7) } }),
      user.count({ where: { suspendedAt: { not: null } } }),
      user.count({ where: { sessions: { some: { seenAt: ago(1) } } } }),
      client.count({ where: { disabledAt: null } }),
      subscription.count(),
      subscription.count({ where: { renewsAt: { lt: new Date() } } }),
      listing.count({ where: { nextSha256: { not: null } } }),
      payment.aggregate({ where: { status: "payee", test: false, paidAt: ago(30) }, _sum: { amount: true } }),
    ]);
    return { accounts, new_accounts, suspended, active, clients, subscriptions, overdue, waiting, revenue: paid._sum.amount ?? 0 };
  }

  async edit(who: number, id: number, wanted: EditUserDto) {
    await this.audit.record(who, async (db, note) => {
      const user = await this.known(id, db);
      // Personne ne peut donc s'enfermer dehors, ni fermer la porte derrière tous.
      if (id === who) throw new Refusal(409, "Seul un autre administrateur peut changer ce compte : c'est le vôtre.");
      if (this.accounts.isOwner(id)) throw new Refusal(409, "Ce compte est nommé dans ZENDAYA_ADMINS : il se change sur le serveur.");

      if (wanted.role !== undefined && wanted.role !== user.role) {
        await db.user.update({ where: { id }, data: { role: wanted.role } });
        await note("Rôle changé", user.email, `${ROLES[user.role]} → ${ROLES[wanted.role]}`);
      }
      if (wanted.suspended !== undefined && wanted.suspended !== (user.suspendedAt !== null)) {
        await db.user.update({ where: { id }, data: { suspendedAt: wanted.suspended ? new Date() : null } });
        if (wanted.suspended) {
          // Tout de suite, pas à la fin du jeton. Les applications externes aussi.
          await db.session.deleteMany({ where: { userId: id } });
          await db.loginCode.deleteMany({ where: { userId: id } });
          await db.browserLogin.deleteMany({ where: { userId: id } });
        }
        await note(wanted.suspended ? "Compte suspendu" : "Compte rétabli", user.email);
      }
    });
    return this.detail(id);
  }

  async disconnect(who: number, id: number) {
    await this.audit.record(who, async (db, note) => {
      const { email } = await this.known(id, db);
      if (id !== who && this.accounts.isOwner(id)) throw new Refusal(409, "Ce compte est nommé dans ZENDAYA_ADMINS : lui seul peut se déconnecter.");
      await db.loginCode.deleteMany({ where: { userId: id } });
      await db.browserLogin.deleteMany({ where: { userId: id } });
      const { count } = await db.session.deleteMany({ where: { userId: id } });
      await note("Compte déconnecté partout", email, `${count} session${count > 1 ? "s" : ""}`);
    });
    return this.detail(id);
  }

  async subscribe(who: number, id: number, { plan, renews }: SubscriptionDto) {
    await this.audit.record(who, async (db, note) => {
      const { email } = await this.known(id, db);
      await this.plans.subscribe(id, plan, renews ? new Date(`${renews}T12:00:00Z`) : null, db);
      await note("Abonnement enregistré", email, `${plan}${renews ? `, échéance ${renews}` : ""}`);
    });
    return this.detail(id);
  }

  async unsubscribe(who: number, id: number) {
    await this.audit.record(who, async (db, note) => {
      const { email } = await this.known(id, db);
      await note("Abonnement arrêté", email, await this.plans.unsubscribe(id, db));
    });
    return this.detail(id);
  }
}
