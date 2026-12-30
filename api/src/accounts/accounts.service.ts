import { Injectable } from "@nestjs/common";
import { checkPassword, hashPassword } from "../common/crypto.js";
import { Limit } from "../common/limit.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { TeamRole, User } from "../generated/prisma/client.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import type { SignedIn } from "./session.guard.js";
import { type Rights, withImplied } from "./team.js";
import { TwoFactorService } from "./two-factor.service.js";

export const MIN_PASSWORD = 10;

/** Ce que Kora et le tableau de bord savent du compte. */
export const profile = (user: User) => ({
  name: user.name,
  bio: user.bio,
  email: user.email,
  email_verified: user.emailVerifiedAt !== null,
  avatar: user.avatar,
  phone: user.phone,
  created_at: user.createdAt.getTime(),
  password_at: user.passwordAt?.getTime() ?? null,
  two_factor: user.totp !== null,
});

export function readEmail(value: string): string {
  const email = value.trim().toLowerCase();
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Refusal(400, "Cette adresse e-mail n'est pas valable.");
  return email;
}

/** Ce que tout le monde essaie d'abord, une fois les chiffres et les signes de la fin retirés. */
const COMMON = /^(mot\s?de\s?passe|password|passw0rd|azerty(uiop)?|qwerty(uiop)?|zendaya|kora|bonjour|cameroun|admin|iloveyou|jetaime)[\d\W_]*$/i;

/** `email` : le mot de passe ne doit pas s'en déduire. Les mêmes règles s'affichent sur les pages (RULES dans pages.ts, form.tsx). */
export function readNewPassword(value: string, email = ""): string {
  if (value.length < MIN_PASSWORD) throw new Refusal(400, `Le mot de passe : au moins ${MIN_PASSWORD} caractères.`);
  if (value.length > 200) throw new Refusal(400, "Ce mot de passe est trop long.");
  if (!/\p{L}/u.test(value)) throw new Refusal(400, "Le mot de passe : au moins une lettre.");
  if (!/[^\p{L}]/u.test(value)) throw new Refusal(400, "Le mot de passe : au moins un chiffre, un signe ou un espace.");
  const name = email.split("@")[0]!.toLowerCase();
  if (COMMON.test(value) || new Set(value.toLowerCase()).size < 4 || (name.length >= 4 && value.toLowerCase().includes(name)))
    throw new Refusal(400, "Ce mot de passe est trop facile à deviner.");
  return value;
}

/** Les comptes Zendaya. */
@Injectable()
export class AccountsService {
  private readonly byAddress = new Limit(30);
  private readonly byEmail = new Limit(8);
  private readonly byCode = new Limit(8);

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

  /** Ce que ce compte peut faire dans la console : ses rôles, et ce qu'on lui a donné en plus. */
  rightsOf(user: Pick<User, "id" | "role" | "permissions"> & { teamRoles: Pick<TeamRole, "permissions">[] }): Rights {
    return this.isAdmin(user) ? "tout" : withImplied([...user.permissions, ...user.teamRoles.flatMap(({ permissions }) => permissions)]);
  }

  async rights(id: number, db: Db = this.prisma): Promise<Rights> {
    const user = await db.user.findUnique({ where: { id }, select: { id: true, role: true, permissions: true, teamRoles: { select: { permissions: true } } } });
    if (!user) throw new Refusal(401, "Ce compte n'existe plus.");
    return this.rightsOf(user);
  }

  async inTeam(id: number) {
    return (await this.rights(id)).length > 0;
  }

  /** Les conditions d'utilisation sont déjà acceptées : le formulaire ou SignUpDto l'exigent. */
  async signUp(ip: string, name: string, address: string, password: string, referral = ""): Promise<number> {
    this.byAddress.use(ip);
    const email = readEmail(address);
    const hash = await hashPassword(readNewPassword(password, email));
    // Un code de parrainage inconnu n'empêche personne de s'inscrire.
    const sponsor = referral ? await this.prisma.user.findUnique({ where: { referralCode: referral }, select: { id: true } }) : null;
    try {
      const { id } = await this.prisma.user.create({
        data: { email, name, password: hash, passwordAt: new Date(), termsAt: new Date(), referredById: sponsor?.id ?? null },
      });
      return id;
    } catch (error) {
      if (isDuplicate(error)) throw new Refusal(409, "Un compte existe déjà avec cette adresse.");
      throw error;
    }
  }

  /** L'adresse et le mot de passe. Le second facteur reste à demander si `user.totp`. */
  async knock(ip: string, address: string, password: string): Promise<User> {
    const email = address.trim().toLowerCase();
    // Compté avant la réponse : des essais lancés ensemble comptent tous.
    this.byAddress.use(ip);
    this.byEmail.use(email);
    const user = await this.prisma.user.findUnique({ where: { email } });
    const right = await checkPassword(password.slice(0, 200), user?.password ?? null);
    if (!user || !right) throw new Refusal(401, "Adresse ou mot de passe incorrect.");
    this.byEmail.clear(email);
    this.refuseSuspended(user);
    return user;
  }

  refuseSuspended(user: Pick<User, "suspendedAt">) {
    if (user.suspendedAt) throw new Refusal(403, "Ce compte est suspendu : contact@zendaya.tech.");
  }

  /** Les six chiffres, ou un code de secours : huit essais par quart d'heure. */
  async code(user: User, otp: string) {
    if (otp) this.byCode.use(user.email);
    await this.twoFactor.check(user, otp);
    this.byCode.clear(user.email);
  }

  /** Tout d'un coup. `strong` : un second facteur vient d'être donné, pas seulement retenu par l'appareil. */
  async signIn(ip: string, address: string, password: string, otp = "", trusted: (id: number) => Promise<boolean> = async () => false) {
    const user = await this.knock(ip, address, password);
    const strong = user.totp !== null && !(!otp && await trusted(user.id));
    if (strong) await this.code(user, otp);
    return { userId: user.id, strong };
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

  async setPhone(id: number, phone: string) {
    return profile(await this.prisma.user.update({ where: { id }, data: { phone } }));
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
      this.prisma.browserLogin.deleteMany({ where: { userId: current.userId } }),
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
