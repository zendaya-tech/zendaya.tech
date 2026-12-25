import { Injectable } from "@nestjs/common";
import { checkPassword, hashPassword } from "../common/crypto.js";
import { Limit } from "../common/limit.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { User } from "../generated/prisma/client.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import type { SignedIn } from "./session.guard.js";
import { TwoFactorService } from "./two-factor.service.js";

export const MIN_PASSWORD = 10;

/** Ce que Kora et le tableau de bord savent du compte. */
export const profile = (user: User) => ({
  name: user.name,
  bio: user.bio,
  email: user.email,
  email_verified: user.emailVerifiedAt !== null,
  avatar: user.avatar,
  created_at: user.createdAt.getTime(),
  password_at: user.passwordAt?.getTime() ?? null,
  two_factor: user.totp !== null,
});

export function readEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Refusal(400, "Cette adresse e-mail n'est pas valable.");
  return email;
}

export function readNewPassword(value: string): string {
  if (value.length < MIN_PASSWORD) throw new Refusal(400, `Le mot de passe : au moins ${MIN_PASSWORD} caractères.`);
  if (value.length > 200) throw new Refusal(400, "Ce mot de passe est trop long.");
  return value;
}

/** Les comptes Zendaya. */
@Injectable()
export class AccountsService {
  private readonly byAddress = new Limit(30);
  private readonly byEmail = new Limit(8);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfig,
    private readonly twoFactor: TwoFactorService,
  ) {}

  async user(id: number, db: Db = this.prisma): Promise<User> {
    const user = await db.user.findUnique({ where: { id } });
    if (!user) throw new Refusal(401, "Ce compte n'existe plus.");
    return user;
  }

  /** Nommé dans ZENDAYA_ADMINS : la console ne peut ni le retirer ni le suspendre. */
  isOwner(id: number) {
    return this.config.owners.has(id);
  }

  isAdmin(user: Pick<User, "id" | "role">) {
    return this.isOwner(user.id) || user.role === "admin";
  }

  async signUp(ip: string, name: string, address: string, password: string): Promise<number> {
    this.byAddress.use(ip);
    const email = readEmail(address);
    const hash = await hashPassword(readNewPassword(password));
    try {
      const { id } = await this.prisma.user.create({ data: { email, name, password: hash, passwordAt: new Date() } });
      return id;
    } catch (error) {
      if (isDuplicate(error)) throw new Refusal(409, "Un compte existe déjà avec cette adresse.");
      throw error;
    }
  }

  async signIn(ip: string, address: string, password: string, otp = ""): Promise<number> {
    const email = address.trim().toLowerCase();
    // Compté avant la réponse : des essais lancés ensemble comptent tous.
    this.byAddress.use(ip);
    this.byEmail.use(email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    const right = await checkPassword(password.slice(0, 200), user?.password ?? null);
    if (!user || !right) throw new Refusal(401, "Adresse ou mot de passe incorrect.");
    await this.twoFactor.check(user, otp);
    this.byEmail.clear(email);
    if (user.suspendedAt) throw new Refusal(403, "Ce compte est suspendu : contact@zendaya.tech.");
    return user.id;
  }

  /** Redemande le mot de passe, avec les mêmes limites d'essais qu'à la connexion. */
  async confirm(id: number, password: string, wrong = "Ce mot de passe n'est pas le bon.") {
    const user = await this.user(id);
    this.byEmail.use(user.email);
    if (!(await checkPassword(password.slice(0, 200), user.password))) throw new Refusal(403, wrong);
    this.byEmail.clear(user.email);
  }

  async rename(id: number, name: string) {
    return profile(await this.prisma.user.update({ where: { id }, data: { name } }));
  }

  async setBio(id: number, bio: string) {
    return profile(await this.prisma.user.update({ where: { id }, data: { bio } }));
  }

  async setAvatar(id: number, avatar: string | null) {
    return profile(await this.prisma.user.update({ where: { id }, data: { avatar } }));
  }

  /** Les autres appareils sont déconnectés : c'est souvent pour cela qu'on en change. */
  async changePassword(current: SignedIn, old: string, wanted: string) {
    await this.confirm(current.userId, old, "Le mot de passe actuel n'est pas le bon.");
    const password = await hashPassword(readNewPassword(wanted));
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: current.userId }, data: { password, passwordAt: new Date() } }),
      this.prisma.session.deleteMany({ where: { userId: current.userId, id: { not: current.id } } }),
    ]);
  }

  async stopTwoFactor(id: number, password: string) {
    await this.confirm(id, password);
    await this.twoFactor.stop(id);
  }

  async remove(id: number, password: string) {
    await this.confirm(id, password);
    await this.prisma.user.deleteMany({ where: { id } });
  }
}
