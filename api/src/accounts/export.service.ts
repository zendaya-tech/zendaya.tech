import { Injectable } from "@nestjs/common";
import { ClientsService } from "../clients/clients.service.js";
import { PlansService } from "../plans/plans.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AccountsService, profile } from "./accounts.service.js";

/** Ce que Zendaya garde sur une personne, pour elle. Aucun jeton, aucune clé, aucune empreinte. */
@Injectable()
export class ExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
    private readonly clients: ClientsService,
    private readonly plans: PlansService,
  ) {}

  async of(userId: number) {
    const mine = { where: { userId } };
    const [user, sessions, apps, subscription, payments, devices, backups, memberships, teams, listings, orders, reviews, ai, browsers, passkeys, tickets, seats, notices, linked, downloads] = await Promise.all([
      this.accounts.user(userId),
      this.prisma.session.findMany({ ...mine, select: { device: true, clientId: true, createdAt: true, seenAt: true } }),
      this.clients.granted(userId),
      this.plans.subscription(userId),
      this.prisma.payment.findMany({ ...mine, omit: { userId: true } }),
      this.prisma.device.findMany({ ...mine, select: { name: true, at: true } }),
      this.prisma.backup.findMany({ ...mine, select: { name: true, at: true, size: true } }),
      this.prisma.member.findMany({ ...mine, select: { role: true, team: { select: { name: true, app: true } } } }),
      this.prisma.team.findMany({ where: { ownerId: userId }, select: { name: true, app: true, createdAt: true } }),
      this.prisma.listing.findMany({ where: { sellerId: userId }, select: { id: true, name: true, about: true, price: true, version: true, at: true } }),
      this.prisma.order.findMany({ ...mine, omit: { userId: true } }),
      this.prisma.review.findMany({ ...mine, omit: { userId: true } }),
      this.prisma.aiUsage.findMany({ ...mine, omit: { userId: true } }),
      this.prisma.browserLogin.findMany({ ...mine, select: { name: true, createdAt: true, until: true, trustUntil: true } }),
      this.prisma.passkey.findMany({ ...mine, select: { name: true, createdAt: true, usedAt: true } }),
      this.prisma.ticket.findMany({ ...mine, select: { subject: true, createdAt: true, messages: { select: { team: true, text: true, at: true } } } }),
      this.prisma.seat.findMany({ where: { ownerId: userId }, select: { email: true, createdAt: true, joinedAt: true } }),
      this.prisma.notice.findMany({ ...mine, select: { title: true, text: true, at: true } }),
      this.prisma.koraAccount.findUnique({ ...mine, omit: { userId: true } }),
      this.prisma.koraDownload.findMany({ ...mine, omit: { id: true, userId: true } }),
    ]);
    return {
      exported_at: new Date(), account: { id: userId, ...profile(user), terms_at: user.termsAt }, sessions, apps, subscription, payments, browsers, passkeys, tickets, seats, notices,
      kora: { linked, downloads, devices, backups, memberships, teams, listings, orders, reviews },
      ai: ai.map((one) => ({ ...one, tokens: Number(one.tokens), forgiven: Number(one.forgiven) })),
    };
  }
}
