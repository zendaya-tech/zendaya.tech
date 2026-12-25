import { Injectable } from "@nestjs/common";
import { challengeOf, print, token } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { type Db, isMissing, PrismaService } from "../prisma/prisma.service.js";
import { AccountsService, profile } from "./accounts.service.js";
import type { SignedIn } from "./session.guard.js";

const HOUR = 3_600_000;
const ACCESS = HOUR;
const REFRESH = 60 * 24 * HOUR;
const CODE = 2 * 60_000;

/** Une application externe : son jeton ne vaut que pour les droits accordés. */
export type Outside = { clientId: string; redirect: string; scopes: string[] };

const gone = () => new Refusal(401, "Reconnecte-toi à ton compte Zendaya.");
const later = (ms: number) => new Date(Date.now() + ms);

/** Les appareils et les applications reliés à un compte, et leurs jetons. */
@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService, private readonly accounts: AccountsService) {}

  /** Le code que la page rend à Kora, inutile à qui n'a pas le secret de départ. */
  async code(userId: number, challenge: string, device: string, outside?: Outside, db: Db = this.prisma): Promise<string> {
    const code = token();
    await db.loginCode.deleteMany({ where: { until: { lt: new Date() } } });
    await db.loginCode.create({ data: { code: print(code), userId, challenge, device, until: later(CODE), ...outside } });
    return code;
  }

  /**
   * Ouvre une session et rend ses jetons. Kora y arrive par un code (PKCE),
   * le tableau de bord directement : une seule façon de créer une session.
   */
  async open(userId: number, device: string, clientId: string | null = null, scopes: string[] = []) {
    const user = await this.accounts.user(userId);
    if (user.suspendedAt) throw new Refusal(403, "Ce compte est suspendu : contact@zendaya.tech.");
    const [access, refresh] = [token(), token()];
    await this.prisma.session.create({
      data: {
        userId, device, clientId, scopes,
        access: print(access), accessUntil: later(ACCESS), refresh: print(refresh), refreshUntil: later(REFRESH),
      },
    });
    return { access, refresh, expires_in: ACCESS / 1000, account: profile(user) };
  }

  /** Un code demandé par une application ne s'échange que par elle, vers la même adresse. */
  async exchange(code: string, verifier: string, clientId: string | null = null, redirect: string | null = null) {
    // Effacé en le lisant : deux échanges lancés ensemble n'en ouvrent qu'un.
    const row = await this.prisma.loginCode.delete({ where: { code: print(code) } }).catch((error: unknown) => {
      if (isMissing(error)) return null;
      throw error;
    });
    if (!row || row.until < new Date() || row.challenge !== challengeOf(verifier)
      || row.clientId !== clientId || row.redirect !== redirect)
      throw new Refusal(400, "Cette connexion a expiré. Recommence.");
    return this.open(row.userId, row.device, row.clientId, row.scopes);
  }

  async refresh(given: string, clientId: string | null = null) {
    const hash = print(given);
    const [access, refresh] = [token(), token()];
    const userId = await this.prisma.$transaction(async (db) => {
      const found = await db.session.findFirst({ where: { clientId, OR: [{ refresh: hash }, { oldRefresh: hash }] } });
      if (!found) return null;
      // Deux demandes avec le même jeton passent l'une après l'autre.
      await db.$queryRaw`SELECT id FROM sessions WHERE id = ${found.id} FOR UPDATE`;
      const row = await db.session.findUnique({ where: { id: found.id } });
      if (!row || row.refreshUntil < new Date() || (row.refresh !== hash && row.oldRefresh !== hash)) return null;
      // La réponse s'est peut-être perdue : l'ancien jeton sert tant que le
      // nouveau n'a pas servi. Après, s'il revient, c'est qu'on l'a copié.
      if (row.refresh !== hash && row.confirmed) {
        await db.session.delete({ where: { id: row.id } });
        return null;
      }
      await db.session.update({
        where: { id: row.id },
        data: {
          access: print(access), accessUntil: later(ACCESS), refresh: print(refresh), refreshUntil: later(REFRESH),
          oldRefresh: hash, confirmed: false, seenAt: new Date(),
        },
      });
      return row.userId;
    });
    if (userId === null) throw gone();
    return { access, refresh, expires_in: ACCESS / 1000, account: profile(await this.accounts.user(userId)) };
  }

  /** À qui est ce jeton d'accès. */
  async bearer(authorization: string | undefined) {
    const given = /^Bearer ([0-9a-f]{64})$/.exec(authorization ?? "")?.[1];
    if (!given) throw gone();
    const [row] = await this.prisma.session.updateManyAndReturn({
      where: { access: print(given), accessUntil: { gt: new Date() } },
      data: { confirmed: true, seenAt: new Date() },
      select: { id: true, userId: true, clientId: true, scopes: true },
    });
    if (!row) throw gone();
    return row;
  }

  /** Les appareils de la personne ; les applications externes sont ailleurs. */
  async devices(current: SignedIn) {
    const rows = await this.prisma.session.findMany({
      where: { userId: current.userId, clientId: null, refreshUntil: { gt: new Date() } },
      orderBy: { seenAt: "desc" },
      select: { id: true, device: true, createdAt: true, seenAt: true },
    });
    return rows.map((row) => ({
      id: row.id, device: row.device, created_at: row.createdAt.getTime(), seen_at: row.seenAt.getTime(),
      current: row.id === current.id,
    }));
  }

  async leave(userId: number, id: number) {
    await this.prisma.session.deleteMany({ where: { id, userId } });
  }

  /** Les applications externes ne sont pas des appareils : elles se retirent une à une. */
  async leaveOthers({ id, userId }: SignedIn) {
    await this.prisma.session.deleteMany({ where: { userId, clientId: null, id: { not: id } } });
  }
}
