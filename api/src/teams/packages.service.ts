import { Injectable } from "@nestjs/common";
import { open, seal } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { PackageDto } from "./teams.dto.js";

const MAX_PACKAGE = 4_000_000;
const MAX_PACKAGES = 40;

/** L'application elle-même, pour l'ouvrir ailleurs que sur ce PC. */
@Injectable()
export class PackagesService {
  constructor(private readonly prisma: PrismaService, private readonly config: AppConfig) {}

  async put(userId: number, app: string, { name, manifest, files }: PackageDto) {
    const text = JSON.stringify({ name, manifest, files });
    if (text.length > MAX_PACKAGE) throw new Refusal(413, "Cette application est trop grosse pour le téléphone.");
    const others = await this.prisma.package.count({ where: { userId, app: { not: app } } });
    if (others >= MAX_PACKAGES) throw new Refusal(409, `${MAX_PACKAGES} applications au plus sur le téléphone.`);
    const data = { name, at: new Date(), content: seal(this.config.dataKey, text) };
    await this.prisma.package.upsert({ where: { userId_app: { userId, app } }, create: { userId, app, ...data }, update: data });
  }

  async drop(userId: number, app: string) {
    await this.prisma.package.deleteMany({ where: { userId, app } });
  }

  /** Les propriétaires de mes équipes : ils partagent leur application avec moi. */
  private async shared(userId: number) {
    const teams = await this.prisma.team.findMany({ where: { members: { some: { userId } } }, select: { ownerId: true, app: true } });
    return teams.map(({ ownerId, app }) => ({ userId: ownerId, app }));
  }

  /** Les miennes, et celles que partage le propriétaire de mon équipe. `mine` : 1 ou 0, comme Kora l'attend. */
  async list(userId: number) {
    const rows = await this.prisma.package.findMany({
      where: { OR: [{ userId }, ...(await this.shared(userId))] },
      select: { userId: true, app: true, name: true, at: true }, orderBy: { name: "asc" },
    });
    const own = new Set(rows.filter((row) => row.userId === userId).map((row) => row.app));
    return rows.filter((row) => row.userId === userId || !own.has(row.app))
      .map((row) => ({ app: row.app, name: row.name, at: row.at.getTime(), mine: row.userId === userId ? 1 : 0 }));
  }

  async get(userId: number, app: string): Promise<unknown> {
    const owners = (await this.shared(userId)).filter((one) => one.app === app);
    const rows = await this.prisma.package.findMany({ where: { OR: [{ userId, app }, ...owners] } });
    const row = rows.find((one) => one.userId === userId) ?? rows[0];
    if (!row) throw new Refusal(404, "Cette application n'est pas sur ton téléphone.");
    return JSON.parse(open(this.config.dataKey, row.content));
  }
}
