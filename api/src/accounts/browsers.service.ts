import { Injectable } from "@nestjs/common";
import type { Request, Response } from "express";
import { print, token } from "../common/crypto.js";
import { AppConfig } from "../config/config.js";
import { PrismaService } from "../prisma/prisma.service.js";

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
  constructor(private readonly prisma: PrismaService, private readonly config: AppConfig) {}

  private read(request: Request): string | null {
    return new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.cookie ?? "")?.[1] ?? null;
  }

  async known(request: Request): Promise<Known[]> {
    const given = this.read(request);
    if (!given) return [];
    const rows = await this.prisma.browserLogin.findMany({
      where: { browser: print(given), until: { gt: new Date() }, user: { suspendedAt: null } }, orderBy: { until: "desc" }, take: MAX,
      select: { user: { select: { id: true, name: true, email: true, avatar: true } } },
    });
    return rows.map(({ user }) => user);
  }

  /** Sur la page de connexion : `session` évite le mot de passe, `trust` évite le code. */
  async remember(request: Request, response: Response, userId: number, name: string, { session, trust }: { session: boolean; trust: boolean }) {
    if (!session && !trust) return;
    const given = this.read(request) ?? token();
    await this.save(given, userId, name, { session, trust });
    response.cookie(COOKIE, given, {
      httpOnly: true, sameSite: "lax", secure: this.config.host.startsWith("https:"), path: "/api", maxAge: LASTS,
    });
  }

  private async save(given: string, userId: number, name: string, { session, trust }: { session: boolean; trust: boolean }) {
    const until = new Date(Date.now() + LASTS);
    const data = { name, ...(session ? { until } : {}), ...(trust ? { trustUntil: until } : {}) };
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
    return rows.map((row) => ({
      name: row.name, created_at: row.createdAt.getTime(),
      signed_in: row.until !== null && row.until > now, trusted: row.trustUntil !== null && row.trustUntil > now,
    }));
  }
  async forgetAll(userId: number) {
    await this.prisma.browserLogin.deleteMany({ where: { userId } });
  }
}
