import { randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { print, token } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { MailService } from "../mail/mail.service.js";
import { isDuplicate, PrismaService } from "../prisma/prisma.service.js";

/** Ce qui va avec un abonnement : les places d'une entreprise, et le parrainage. */
@Injectable()
export class PerksService {
  constructor(private readonly prisma: PrismaService, private readonly mail: MailService, private readonly config: AppConfig) {}

  // --- Les places ---

  async team(ownerId: number) {
    const [sub, seats] = await Promise.all([
      this.prisma.subscription.findUnique({ where: { userId: ownerId } }),
      this.prisma.seat.findMany({ where: { ownerId }, include: { user: { select: { name: true } } }, orderBy: { id: "asc" } }),
    ]);
    return {
      seats: sub?.seats ?? 1,
      members: seats.map(({ id, email, user, joinedAt }) => ({ id, email, name: user?.name ?? null, joined_at: joinedAt?.getTime() ?? null })),
    };
  }

  /** Rend le lien : il s'envoie aussi à la main, tant que les e-mails sont fermés. */
  async invite(ownerId: number, given: string) {
    const email = given.toLowerCase();
    const made = token();
    const owner = await this.prisma.$transaction(async (db) => {
      // Deux invitations à la fois ne dépassent pas le nombre de places.
      await db.$queryRaw`SELECT id FROM users WHERE id = ${ownerId} FOR UPDATE`;
      const user = await db.user.findUniqueOrThrow({ where: { id: ownerId }, include: { subscription: true } });
      if (user.email === email) throw new Refusal(409, "Vous occupez déjà votre propre place.");
      const taken = await db.seat.count({ where: { ownerId } });
      if (taken + 1 >= (user.subscription?.seats ?? 1)) throw new Refusal(409, "Toutes les places sont prises. Ajoutez-en depuis Abonnements.");
      await db.seat.create({ data: { ownerId, email, code: print(made) } });
      return user;
    }).catch((error: unknown) => {
      throw isDuplicate(error) ? new Refusal(409, "Cette personne est déjà invitée.") : error;
    });
    this.mail.later(email, `${owner.name} vous offre une place Zendaya`, [
      "Bonjour,", `${owner.name} vous invite à profiter de son abonnement Zendaya, avec votre propre compte. Vos données restent à vous.`,
    ], { label: "Prendre ma place", path: `/rejoindre#${made}` });
    return { url: `${this.config.dashboard}/rejoindre#${made}` };
  }

  async removeSeat(ownerId: number, id: number) {
    await this.prisma.seat.deleteMany({ where: { id, ownerId } });
  }

  async join(userId: number, given: string) {
    const seat = await this.prisma.seat.findUnique({ where: { code: print(given) }, include: { owner: { select: { name: true } } } });
    if (!seat) throw new Refusal(400, "Cette invitation a déjà servi, ou elle a été retirée.");
    if (seat.ownerId === userId) throw new Refusal(409, "Cette invitation est pour quelqu'un d'autre : vous êtes le titulaire.");
    try {
      const { count } = await this.prisma.seat.updateMany({ where: { id: seat.id, userId: null }, data: { userId, code: null, joinedAt: new Date() } });
      if (count === 0) throw new Refusal(400, "Cette invitation a déjà servi, ou elle a été retirée.");
    } catch (error) {
      if (isDuplicate(error)) throw new Refusal(409, "Vous occupez déjà une place offerte. Quittez-la d'abord.");
      throw error;
    }
    return { from: seat.owner.name };
  }

  async leave(userId: number) {
    await this.prisma.seat.deleteMany({ where: { userId } });
  }

  // --- Le parrainage ---

  async referral(userId: number) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { referralCode: true } });
    let code = user.referralCode;
    if (!code) {
      await this.prisma.user.updateMany({ where: { id: userId, referralCode: null }, data: { referralCode: randomBytes(5).toString("hex") } });
      code = (await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { referralCode: true } })).referralCode!;
    }
    const [joined, rewarded] = await Promise.all([
      this.prisma.user.count({ where: { referredById: userId } }),
      this.prisma.user.count({ where: { referredById: userId, referralAt: { not: null } } }),
    ]);
    return { url: `${this.config.dashboard}/inscription?parrain=${code}`, joined, rewarded };
  }
}
