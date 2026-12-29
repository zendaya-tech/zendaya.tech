import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { MailService } from "../mail/mail.service.js";
import { NoticesService } from "../notices/notices.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { SalesService } from "../store/sales.service.js";
import { PaymentsService } from "./payments.service.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Rien n'est prélevé tout seul : on prévient une semaine avant l'échéance, puis la veille. Et les paiements en attente sont redemandés. */
@Injectable()
export class RemindersService implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger("Rappels");
  private timers: NodeJS.Timeout[] = [];
  constructor(
    private readonly prisma: PrismaService, private readonly mail: MailService,
    private readonly notices: NoticesService, private readonly payments: PaymentsService,
    private readonly sales: SalesService,
  ) {}

  onModuleInit() {
    const every = (time: number, job: () => Promise<void>) =>
      this.timers.push(setInterval(() => void job().catch((error: unknown) => this.log.error(String(error))), time).unref());
    // Souvent pour les paiements de l'heure, puis de moins en moins : beaucoup de pages sont ouvertes sans rien payer.
    every(5 * 60_000, () => this.payments.sweep(HOUR));
    every(HOUR, () => this.payments.sweep(2 * DAY));
    every(5 * 60_000, () => this.sales.sweep());
    every(HOUR, () => this.send());
  }
  onApplicationShutdown() {
    this.timers.forEach(clearInterval);
  }

  async send(now = new Date()) {
    for (const { days, before } of [{ days: 1, before: [0, 7] }, { days: 7, before: [0] }]) {
      const rows = await this.prisma.subscription.findMany({
        where: { renewsAt: { gt: now, lte: new Date(now.getTime() + days * DAY) }, reminded: { in: before }, user: { suspendedAt: null } },
        include: { plan: true, user: true }, take: 500,
      });
      for (const { userId, renewsAt, plan, user, trial } of rows) {
        // Noté d'abord : deux passages n'envoient qu'un e-mail.
        const { count } = await this.prisma.subscription.updateMany({ where: { userId, renewsAt, reminded: { in: before } }, data: { reminded: days } });
        if (count === 0) continue;
        const end = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Douala" }).format(renewsAt!);
        this.notices.tell(user.id, trial ? "Votre essai se termine bientôt" : "Votre abonnement arrive à échéance",
          `${plan.name}, jusqu'au ${end}. Rien n'est prélevé automatiquement : pour continuer, prolongez-le vous-même.`, "/abonnements");
        this.mail.later(user.email, trial ? "Votre essai se termine bientôt" : "Votre abonnement arrive à échéance", [
          `Bonjour ${user.name},`,
          `${trial ? "Votre essai de" : "Votre abonnement"} ${plan.name} va jusqu'au ${end}.`,
          "Rien n'est prélevé automatiquement : pour continuer, prolongez-le vous-même.",
        ], { label: trial ? "Choisir un abonnement" : "Prolonger", path: "/abonnements" });
      }
    }
  }
}
