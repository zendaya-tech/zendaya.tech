import { Injectable } from "@nestjs/common";
import {
  type AuthenticationResponseJSON, generateAuthenticationOptions, generateRegistrationOptions, type RegistrationResponseJSON,
  verifyAuthenticationResponse, verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { Pending } from "../common/pending.js";
import { Limit } from "../common/limit.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import { AccountsService } from "./accounts.service.js";

const MAX = 10;
const wrong = () => new Refusal(401, "Cette clé d'accès n'a pas été reconnue. Le mot de passe marche toujours.");

/** Entrer avec son empreinte, son visage ou le code de son appareil. Elle compte pour deux facteurs. */
@Injectable()
export class PasskeysService {
  private readonly asked = new Pending<{ userId: number | null }>(5 * 60_000);
  private readonly byAddress = new Limit(60);

  constructor(private readonly prisma: PrismaService, private readonly accounts: AccountsService, private readonly config: AppConfig) {}

  async of(userId: number) {
    const rows = await this.prisma.passkey.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
    return rows.map((row) => ({ id: row.id, name: row.name, created_at: row.createdAt.getTime(), used_at: row.usedAt?.getTime() ?? null }));
  }

  // --- En ajouter une ---

  async start(userId: number, password: string) {
    await this.accounts.confirm(userId, password);
    const user = await this.accounts.user(userId);
    const mine = await this.prisma.passkey.findMany({ where: { userId }, select: { id: true } });
    if (mine.length >= MAX) throw new Refusal(409, "Trop de clés d'accès : il faut d'abord en retirer une.");
    const options = await generateRegistrationOptions({
      rpName: "Zendaya", rpID: this.config.passkeys.domain,
      userID: new TextEncoder().encode(String(userId)), userName: user.email, userDisplayName: user.name,
      attestationType: "none", excludeCredentials: mine.map(({ id }) => ({ id })),
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    this.asked.put({ userId }, options.challenge);
    return options;
  }

  async add(userId: number, name: string, answer: unknown) {
    const { verified, registrationInfo: made } = await verifyRegistrationResponse({
      response: answer as RegistrationResponseJSON, ...this.expected((one) => one?.userId === userId),
    }).catch(() => { throw new Refusal(400, "L'appareil n'a pas pu créer cette clé. Recommencez."); });
    if (!verified) throw wrong();
    const { id, publicKey, counter, transports } = made.credential;
    try {
      await this.prisma.passkey.create({
        data: { id, userId, name, publicKey: Buffer.from(publicKey), counter, transports: transports ?? [] },
      });
    } catch (error) {
      if (isDuplicate(error)) throw new Refusal(409, "Cette clé est déjà enregistrée.");
      throw error;
    }
    return this.of(userId);
  }

  async remove(userId: number, id: string) {
    await this.prisma.passkey.deleteMany({ where: { id, userId } });
  }

  // --- Entrer ---

  /** Sans dire qui : l'appareil propose les comptes qu'il connaît. */
  async challenge() {
    const options = await generateAuthenticationOptions({ rpID: this.config.passkeys.domain, userVerification: "required" });
    this.asked.put({ userId: null }, options.challenge);
    return options;
  }

  async enter(ip: string, answer: unknown): Promise<number> {
    this.byAddress.use(ip);
    const id = (answer as { id?: unknown } | null)?.id;
    const row = typeof id === "string" && id.length <= 1_500 ? await this.prisma.passkey.findUnique({ where: { id }, include: { user: true } }) : null;
    if (!row) throw wrong();
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response: answer as AuthenticationResponseJSON, ...this.expected((one) => one !== null && one.userId === null),
      credential: { id: row.id, publicKey: new Uint8Array(row.publicKey), counter: Number(row.counter) },
    }).catch(() => { throw wrong(); });
    if (!verified) throw wrong();
    this.accounts.refuseSuspended(row.user);
    await this.prisma.passkey.update({ where: { id: row.id }, data: { counter: authenticationInfo.newCounter, usedAt: new Date() } });
    return row.userId;
  }

  /** Une question posée par nous, il y a peu, qui n'a pas encore servi. */
  private expected(right: (asked: { userId: number | null } | null) => boolean) {
    return {
      expectedChallenge: (given: string) => right(this.asked.take(given)),
      expectedOrigin: this.config.passkeys.origins, expectedRPID: this.config.passkeys.domain, requireUserVerification: true,
    };
  }
}
