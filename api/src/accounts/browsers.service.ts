import { Injectable } from "@nestjs/common";
import type { Request, Response } from "express";
import { print, token } from "../common/crypto.js";
import { Pending } from "../common/pending.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { isOrphan, PrismaService } from "../prisma/prisma.service.js";
import type { SignedIn } from "./session.guard.js";

const COOKIE = "zendaya_navigateur";
const LASTS = 30 * 24 * 3_600_000;
/** Au-delà, la liste de choix ne sert plus à rien. */
const MAX = 5;

export type Known = { id: number; name: string; email: string; avatar: string | null };

/**
 * Les navigateurs qui se souviennent d'un compte : « Continuer en tant que… »
 * et « Ne plus demander de code ». Le cookie ne porte qu'un jeton au hasard ;
 * la base n'en garde que l'empreinte.
 */
@Injectable()
export class BrowsersService {
  private readonly tickets = new Pending<SignedIn>(60_000);
  constructor(private readonly prisma: PrismaService, private readonly config: AppConfig) {}

  private read(request: Request): string | null {
    return new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.cookie ?? "")?.[1] ?? null;
  }

  /** `chosen` : seulement là où la personne a coché « Rester connecté ». */
  async known(request: Request, chosen = false): Promise<Known[]> {
    const given = this.read(request);
    if (!given) return [];
    const rows = await this.prisma.browserLogin.findMany({
      where: { browser: print(given), until: { gt: new Date() }, user: { suspendedAt: null }, ...(chosen ? { sessionId: null } : {}) }, orderBy: { until: "desc" }, take: MAX,
      select: { user: { select: { id: true, name: true, email: true, avatar: true } } },
    });
    return rows.map(({ user }) => user);
  }

  /** Sur la page de connexion : `session` évite le mot de passe, `trust` évite le code. */
  async remember(request: Request, response: Response, userId: number, name: string, { session, trust }: { session: boolean; trust: boolean }) {
    if (!session && !trust) return;
    await this.save(this.give(request, response), userId, name, { session, trust });
  }

  private give(request: Request, response: Response): string {
    const given = this.read(request) ?? token();
    response.cookie(COOKIE, given, {
      httpOnly: true, sameSite: "lax", secure: this.config.host.startsWith("https:"), path: "/api", maxAge: LASTS,
    });
    return given;
  }

  /**
   * Un compte ouvert dans le tableau de bord se propose aussi ici, pour Kora et
   * les applications. Le tableau de bord ne peut pas poser notre cookie : il
   * donne au navigateur un billet, valable une minute et une fois, que
   * celui-ci rapporte lui-même.
   */
  ticket(me: SignedIn) {
    return this.tickets.put(me);
  }
  async redeem(request: Request, response: Response, ticket: string, name: string) {
    const me = this.tickets.take(ticket);
    if (!me) throw new Refusal(400, "Ce billet a expiré.");
    // La session a pu se fermer entre-temps : la base refuse alors la ligne.
    await this.save(this.give(request, response), me.userId, name, { session: true, trust: false, sessionId: me.id }).catch((error: unknown) => {
      throw isOrphan(error) ? new Refusal(400, "Ce billet a expiré.") : error;
    });
  }

  private async save(given: string, userId: number, name: string, { session, trust, sessionId }: { session: boolean; trust: boolean; sessionId?: number }) {
    const until = new Date(Date.now() + LASTS);
    const data = { name, ...(session ? { until } : {}), ...(trust ? { trustUntil: until } : {}), ...(sessionId ? { sessionId } : {}) };
    const now = new Date();
    await this.prisma.browserLogin.deleteMany({
      where: { userId, AND: [{ OR: [{ until: null }, { until: { lt: now } }] }, { OR: [{ trustUntil: null }, { trustUntil: { lt: now } }] }] },
    });
    const browser = print(given);
    await this.prisma.browserLogin.upsert({
      where: { browser_userId: { browser, userId } }, create: { browser, userId, ...data }, update: data,
    });
  }

  /** Pour le tableau de bord, qui garde ce jeton dans son propre cookie. */
  async trust(userId: number, name: string): Promise<string> {
    const made = token();
    await this.save(made, userId, name, { session: false, trust: true });
    return made;
  }

  async isTrusted(given: string | null, userId: number): Promise<boolean> {
    if (!given) return false;
    return await this.prisma.browserLogin.count({ where: { browser: print(given), userId, trustUntil: { gt: new Date() } } }) > 0;
  }
  trusts(request: Request, userId: number) {
    return this.isTrusted(this.read(request), userId);
  }

  /** Le retirer de cette liste, sans toucher aux autres navigateurs. */
  async forget(request: Request, userId: number) {
    const given = this.read(request);
    if (given) await this.prisma.browserLogin.deleteMany({ where: { browser: print(given), userId } });
  }

  // --- Vu du compte ---

  async of(userId: number) {
    const now = new Date();
    const rows = await this.prisma.browserLogin.findMany({
      where: { userId, OR: [{ until: { gt: now } }, { trustUntil: { gt: now } }] }, orderBy: { createdAt: "desc" },
    });
    // Celui du tableau de bord est déjà dans la liste des appareils.
    return rows.map((row) => ({
      name: row.name, created_at: row.createdAt.getTime(),
      signed_in: row.sessionId === null && row.until !== null && row.until > now, trusted: row.trustUntil !== null && row.trustUntil > now,
    })).filter((row) => row.signed_in || row.trusted);
  }
  async forgetAll(userId: number) {
    await this.prisma.browserLogin.deleteMany({ where: { userId } });
  }
}
