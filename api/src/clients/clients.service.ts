import { Injectable } from "@nestjs/common";
import { Refusal } from "../common/refusal.js";
import type { Client } from "../generated/prisma/client.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";

/** Les droits qu'une application peut demander, et ce qu'ils disent en clair. */
export const SCOPES: Record<string, string> = {
  openid: "Savoir que c'est vous",
  profile: "Voir votre nom et votre photo",
  email: "Voir votre adresse e-mail",
};

export type ClientFields = Pick<Client, "name" | "about" | "logo" | "redirects" | "scopes">;

const told = ({ id, name, about, logo, redirects, scopes, createdAt, disabledAt }: Client) => ({
  id, name, about, logo, redirects, scopes, created_at: createdAt.getTime(), disabled: disabledAt !== null,
});

/** Les applications externes déclarées, et ce que chaque compte leur a accordé. */
@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  async all() {
    const rows = await this.prisma.client.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { grants: true } } } });
    return rows.map((row) => ({ ...told(row), accounts: row._count.grants }));
  }

  async get(id: string, db: Db = this.prisma): Promise<Client> {
    const client = await db.client.findUnique({ where: { id } });
    if (!client) throw new Refusal(404, "Cette application n'est pas déclarée.");
    return client;
  }

  async add(id: string, fields: ClientFields, db: Db) {
    try {
      return told(await db.client.create({ data: { id, ...fields } }));
    } catch (error) {
      if (isDuplicate(error)) throw new Refusal(409, "Une application porte déjà cet identifiant.");
      throw error;
    }
  }

  async edit(id: string, { disabled, ...fields }: ClientFields & { disabled: boolean }, db: Db) {
    const { disabledAt } = await this.get(id, db);
    if (disabled) await db.session.deleteMany({ where: { clientId: id } });
    return told(await db.client.update({ where: { id }, data: { ...fields, disabledAt: disabled ? disabledAt ?? new Date() : null } }));
  }

  /** Ses sessions, ses codes et ses autorisations partent avec elle. */
  async remove(id: string, db: Db) {
    await this.get(id, db);
    await db.client.delete({ where: { id } });
  }

  /** L'application qui demande une connexion. L'adresse de retour est comparée en entier. */
  async asking(id: string, redirect: string, scopes: string[]): Promise<Client> {
    const client = await this.get(id);
    if (client.disabledAt) throw new Refusal(403, "Cette application est désactivée.");
    if (!client.redirects.includes(URL.parse(redirect)?.href ?? "")) throw new Refusal(400, "Cette adresse de retour n'est pas déclarée.");
    if (scopes.some((one) => !client.scopes.includes(one)))
      throw new Refusal(400, "Cette application demande plus que ce qui lui est permis.");
    return client;
  }

  // --- Ce qu'un compte a accordé ---

  async grant(userId: number, clientId: string, scopes: string[], db: Db) {
    await db.grant.upsert({
      where: { userId_clientId: { userId, clientId } }, create: { userId, clientId, scopes }, update: { scopes },
    });
  }

  async granted(userId: number, db: Db = this.prisma) {
    const rows = await db.grant.findMany({ where: { userId }, include: { client: true }, orderBy: { createdAt: "desc" } });
    return rows.map(({ client, scopes, createdAt }) => ({
      id: client.id, name: client.name, about: client.about, logo: client.logo, scopes, created_at: createdAt.getTime(),
    }));
  }

  /** L'application est déconnectée tout de suite. */
  async revoke(userId: number, clientId: string) {
    const where = { userId, clientId };
    await this.prisma.$transaction([
      this.prisma.loginCode.deleteMany({ where }),
      this.prisma.session.deleteMany({ where }),
      this.prisma.grant.deleteMany({ where }),
    ]);
  }
}
