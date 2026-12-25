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
    const [user, sessions, apps, subscription, payments, devices, backups, memberships, teams, listings, orders, reviews] = await Promise.all([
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
    ]);
    return {
      exported_at: new Date(), account: { id: userId, ...profile(user) }, sessions, apps, subscription, payments,
      kora: { devices, backups, memberships, teams, listings, orders, reviews },
    };
  }
}
