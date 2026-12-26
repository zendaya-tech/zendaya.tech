import { Injectable, Logger } from "@nestjs/common";
import { hashPassword, print, token } from "../common/crypto.js";
import { Limit } from "../common/limit.js";
import { Refusal } from "../common/refusal.js";
import type { MailKind, User } from "../generated/prisma/client.js";
import { MailService } from "../mail/mail.service.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import { AccountsService, profile, readEmail, readNewPassword } from "./accounts.service.js";

const HOUR = 3_600_000;
const LASTS: Record<MailKind, number> = { adresse: 24 * HOUR, motdepasse: HOUR };

const expired = () => new Refusal(400, "Ce lien a expiré ou a déjà servi. Il faut en demander un autre.");
const taken = () => new Refusal(409, "Un compte existe déjà avec cette adresse.");

/**
 * Les liens reçus par e-mail : vérifier son adresse, en changer, choisir un
 * nouveau mot de passe. Chacun sert une seule fois. Le jeton voyage derrière
 * un « # » : il n'arrive ni dans les journaux des serveurs, ni chez un tiers.
 */
@Injectable()
export class MailLinksService {
  private readonly log = new Logger("MailLinks");
  private readonly byAddress = new Limit(20);
  private readonly byAccount = new Limit(4);

  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
    private readonly mail: MailService,
  ) {}

  private needsMail() {
    if (!this.mail.open) throw new Refusal(503, "L'envoi d'e-mails n'est pas encore ouvert.");
  }

  /** Un seul lien valable à la fois, par compte et par usage. */
  private async make(userId: number, kind: MailKind, email: string): Promise<string> {
    const made = token();
    await this.prisma.$transaction([
      this.prisma.mailToken.deleteMany({ where: { OR: [{ userId, kind }, { until: { lt: new Date() } }] } }),
      this.prisma.mailToken.create({ data: { token: print(made), userId, kind, email, until: new Date(Date.now() + LASTS[kind]) } }),
    ]);
    return made;
  }

  /** Effacé en le lisant : le même lien ouvert deux fois à la fois ne sert qu'une fois. */
  private async spend(given: string, kind: MailKind, db: Db) {
    const where = { token: print(given), kind };
    const row = await db.mailToken.findFirst({ where });
    if (!row || row.until < new Date() || (await db.mailToken.deleteMany({ where })).count === 0) throw expired();
    return row;
  }

  private async sendVerification(user: Pick<User, "id" | "name">, email: string) {
    const made = await this.make(user.id, "adresse", email);
    await this.mail.send(email, "Confirmez votre adresse e-mail", [
      `Bonjour ${user.name},`,
      "Ouvrez ce lien pour confirmer que cette adresse est bien celle de votre compte Zendaya. Il est valable 24 heures.",
      "Si vous n'avez rien demandé, ignorez ce message : rien ne changera.",
    ], { label: "Confirmer mon adresse", path: `/confirmer-adresse#${made}` });
  }

  /** À l'inscription. L'inscription réussit même si l'e-mail ne part pas. */
  welcome(userId: number) {
    if (!this.mail.open) return;
    this.accounts.user(userId).then((user) => this.sendVerification(user, user.email))
      .catch((error: unknown) => this.log.error(`Lien de bienvenue : ${(error as { code?: string }).code ?? "échec"}`));
  }

  async verify(userId: number) {
    this.needsMail();
    const user = await this.accounts.user(userId);
    if (user.emailVerifiedAt) throw new Refusal(409, "Cette adresse est déjà vérifiée.");
    this.byAccount.use(`adresse ${userId}`);
    await this.sendVerification(user, user.email);
  }

  async changeEmail(userId: number, wanted: string, password: string) {
    this.needsMail();
    const email = readEmail(wanted);
    await this.accounts.confirm(userId, password);
    const user = await this.accounts.user(userId);
    if (user.email === email) throw new Refusal(409, "C'est déjà l'adresse de ce compte.");
    if (await this.prisma.user.count({ where: { email } }) > 0) throw taken();
    this.byAccount.use(`adresse ${userId}`);
    await this.sendVerification(user, email);
  }

  async confirm(ip: string, given: string) {
    this.byAddress.use(ip);
    const { before, user } = await this.prisma.$transaction(async (db) => {
      const { userId, email } = await this.spend(given, "adresse", db);
      const before = await this.accounts.user(userId, db);
      const user = await db.user.update({ where: { id: userId }, data: { email, emailVerifiedAt: new Date() } });
      // Un lien de mot de passe parti à l'ancienne adresse ne doit plus ouvrir ce compte.
      if (before.email !== email) await db.mailToken.deleteMany({ where: { userId } });
      return { before, user };
    }).catch((error: unknown) => {
      throw isDuplicate(error) ? taken() : error;
    });
    if (before.email !== user.email)
      this.mail.later(before.email, "Votre adresse e-mail a changé", [
        `Bonjour ${user.name},`,
        "Votre compte Zendaya utilise maintenant une autre adresse e-mail.",
        "Si ce n'est pas vous, écrivez-nous vite à contact@zendaya.tech.",
      ]);
    return { email: profile(user).email };
  }

  /** Ne dit jamais si l'adresse existe : ni par sa réponse, ni par le temps qu'elle prend. */
  forgot(ip: string, address: string) {
    this.needsMail();
    this.byAddress.use(ip);
    const email = readEmail(address);
    this.byAccount.use(`motdepasse ${email}`);
    this.sendReset(email).catch((error: unknown) =>
      this.log.error(`Lien de mot de passe : ${(error as { code?: string }).code ?? "échec"}`));
  }

  private async sendReset(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.suspendedAt) return;
    const made = await this.make(user.id, "motdepasse", email);
    await this.mail.send(email, "Choisissez un nouveau mot de passe", [
      `Bonjour ${user.name},`,
      "Ouvrez ce lien pour choisir un nouveau mot de passe Zendaya. Il est valable une heure.",
      "Si vous n'avez rien demandé, ignorez ce message : votre mot de passe ne change pas.",
    ], { label: "Choisir un mot de passe", path: `/nouveau-mot-de-passe#${made}` });
  }

  /** Tous les appareils sont déconnectés. La double authentification, elle, reste demandée. */
  async reset(ip: string, given: string, wanted: string) {
    this.byAddress.use(ip);
    const password = await hashPassword(readNewPassword(wanted));
    const user = await this.prisma.$transaction(async (db) => {
      const { userId } = await this.spend(given, "motdepasse", db);
      await db.session.deleteMany({ where: { userId } });
      await db.loginCode.deleteMany({ where: { userId } });
      await db.browserLogin.deleteMany({ where: { userId } });
      const { emailVerifiedAt } = await this.accounts.user(userId, db);
      // Le lien est arrivé à cette adresse : elle est donc bien la sienne.
      return db.user.update({
        where: { id: userId }, data: { password, passwordAt: new Date(), emailVerifiedAt: emailVerifiedAt ?? new Date() },
      });
    });
    this.mail.later(user.email, "Votre mot de passe a changé", [
      `Bonjour ${user.name},`,
      "Le mot de passe de votre compte Zendaya vient d'être changé, et tous vos appareils ont été déconnectés.",
      "Si ce n'est pas vous, écrivez-nous vite à contact@zendaya.tech.",
    ]);
  }
}
