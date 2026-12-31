import { Injectable } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { AiService } from "../ai/ai.service.js";
import { may, within } from "../accounts/team.js";
import { ClientsService } from "../clients/clients.service.js";
import { Refusal } from "../common/refusal.js";
import type { Prisma, Subscription, TeamRole, User } from "../generated/prisma/client.js";
import { PlansService } from "../plans/plans.service.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "./audit.service.js";
import { like } from "./text.js";
import { PAGE, type SubscriptionDto, type UsersQuery } from "./console.dto.js";

const DAY = 86_400_000;
export const inTeam: Prisma.UserWhereInput = { OR: [{ role: "admin" }, { teamRoles: { some: {} } }, { permissions: { isEmpty: false } }] };
/** Ce qu'il faut lire d'un compte pour en faire une fiche. */
export const CARD = { subscription: true, teamRoles: { orderBy: { name: "asc" } } } as const;

export function usersWhere({ q, state, plan }: UsersQuery): Prisma.UserWhereInput {
  const contains = like(q);
  const now = new Date();
  const running = { OR: [{ renewsAt: null }, { renewsAt: { gt: now } }] };
  const wanted: Record<NonNullable<UsersQuery["state"]>, Prisma.UserWhereInput> = {
    abonnes: { subscription: { ...running, trial: false } }, essais: { subscription: { ...running, trial: true } },
    expires: { subscription: { renewsAt: { lte: now } } }, suspendus: { suspendedAt: { not: null } }, equipe: inTeam,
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
    private readonly ai: AiService,
  ) {}

  card(user: User & { subscription: Subscription | null; teamRoles: TeamRole[] }) {
    const { subscription: sub } = user;
    return {
      id: user.id, name: user.name, email: user.email, phone: user.phone, created_at: user.createdAt.getTime(),
      admin: this.accounts.isAdmin(user), owner: this.accounts.isOwner(user.id),
      roles: user.teamRoles.map(({ id, name }) => ({ id, name })), permissions: user.permissions,
      suspended: user.suspendedAt !== null, two_factor: user.totp !== null, email_verified: user.emailVerifiedAt !== null,
      subscription: sub && { plan: sub.planSlug, started_at: sub.startedAt.getTime(), renews_at: sub.renewsAt?.getTime() ?? null, seats: sub.seats, trial: sub.trial },
    };
  }

  async known(id: number, db: Db = this.prisma) {
    const user = await db.user.findUnique({ where: { id }, include: CARD });
    if (!user) throw new Refusal(404, "Ce compte n'existe pas.");
    return user;
  }

  /** Moi, et ce que je peux faire dans la console. */
  async me(id: number) {
    const user = await this.known(id);
    return { ...this.card(user), rights: this.accounts.rightsOf(user) };
  }

  async detail(id: number) {
    const [user, sessions, apps, ai] = await Promise.all([
      this.known(id),
      this.prisma.session.count({ where: { userId: id, clientId: null, refreshUntil: { gt: new Date() } } }),
      this.clients.granted(id), this.ai.usage(id),
    ]);
    return { ...this.card(user), sessions, apps, ai: { used: ai.used, limit: ai.limit } };
  }

  async search(query: UsersQuery) {
    const { page } = query;
    const where = usersWhere(query);
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({ where, include: CARD, orderBy: { id: "desc" }, take: PAGE, skip: page * PAGE }),
      this.prisma.user.count({ where }),
    ]);
    return { users: rows.map((row) => this.card(row)), total, page, size: PAGE };
  }

  /** Seulement les chiffres des parties que cette personne ouvre ; zéro ailleurs. */
  async metrics(who: number) {
    const rights = await this.accounts.rights(who);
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
    const seen = may(rights, "comptes.voir") ? { accounts, new_accounts, suspended, active } : { accounts: 0, new_accounts: 0, suspended: 0, active: 0 };
    const sold = may(rights, "offres.voir") ? { subscriptions, overdue } : { subscriptions: 0, overdue: 0 };
    return {
      ...seen, ...sold, clients: may(rights, "applications.gerer") ? clients : 0, waiting: may(rights, "kora.verifier") ? waiting : 0,
      revenue: may(rights, "paiements.voir") ? paid._sum.amount ?? 0 : 0,
    };
  }

  /** On ne touche ni à son propre compte, ni au propriétaire, ni à quelqu'un qui a plus de droits que soi. */
  async guard(who: number, id: number, db: Db) {
    const user = await this.known(id, db);
    // Personne ne peut donc s'enfermer dehors, ni fermer la porte derrière tous.
    if (id === who) throw new Refusal(409, "C'est votre compte : seule une autre personne peut le changer ici.");
    if (this.accounts.isOwner(id)) throw new Refusal(409, "Ce compte est nommé dans ZENDAYA_ADMINS : il se change sur le serveur.");
    const mine = await this.accounts.rights(who, db);
    if (!within(mine, this.accounts.rightsOf(user))) throw new Refusal(403, "Cette personne a des droits que vous n'avez pas : demandez à un administrateur.");
    return { user, mine };
  }

  async suspend(who: number, id: number, suspended: boolean) {
    await this.audit.record(who, async (db, note) => {
      const { user } = await this.guard(who, id, db);
      if (suspended === (user.suspendedAt !== null)) return;
      await db.user.update({ where: { id }, data: { suspendedAt: suspended ? new Date() : null } });
      if (suspended) {
        // Tout de suite, pas à la fin du jeton. Les applications externes aussi.
        await db.session.deleteMany({ where: { userId: id } });
        await db.loginCode.deleteMany({ where: { userId: id } });
        await db.browserLogin.deleteMany({ where: { userId: id } });
      }
      await note(suspended ? "Compte suspendu" : "Compte rétabli", user.email);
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
