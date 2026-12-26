import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { MailService } from "../mail/mail.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Rien n'est prélevé tout seul : on prévient une semaine avant l'échéance, puis la veille. */
@Injectable()
export class RemindersService implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger("Rappels");
  private timer: NodeJS.Timeout | undefined;
  constructor(private readonly prisma: PrismaService, private readonly mail: MailService) {}

  onModuleInit() {
    const run = () => void this.send().catch((error: unknown) => this.log.error(String(error)));
    this.timer = setInterval(run, HOUR).unref();
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async send(now = new Date()) {
    if (!this.mail.open) return;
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
        this.mail.later(user.email, trial ? "Votre essai se termine bientôt" : "Votre abonnement arrive à échéance", [
          `Bonjour ${user.name},`,
          `${trial ? "Votre essai de" : "Votre abonnement"} ${plan.name} va jusqu'au ${end}.`,
          "Rien n'est prélevé automatiquement : pour continuer, prolongez-le vous-même.",
        ], { label: trial ? "Choisir un abonnement" : "Prolonger", path: "/abonnements" });
      }
    }
  }
}
