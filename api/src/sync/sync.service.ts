import { Injectable } from "@nestjs/common";
import { open, print, seal } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { PrismaService } from "../prisma/prisma.service.js";

const MAX_DEVICES = 20;
/** Une copie par jour et par PC, les trente dernières. */
const KEPT = 30;
const DAY = 24 * 3_600_000;

/** Ce que chaque PC dépose, et ses copies des jours d'avant. */
@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService, private readonly config: AppConfig) {}

  private read(content: Uint8Array): unknown {
    return JSON.parse(open(this.config.dataKey, content));
  }

  async put(userId: number, device: string, name: string, value: object) {
    const others = await this.prisma.device.count({ where: { userId, device: { not: device } } });
    if (others >= MAX_DEVICES) throw new Refusal(409, "Trop d'appareils : retires-en un d'abord.");
    const [at, content] = [new Date(), seal(this.config.dataKey, JSON.stringify(value))];
    await this.prisma.$transaction(async (db) => {
      await db.device.upsert({
        where: { userId_device: { userId, device } },
        create: { userId, device, name, at, content }, update: { name, at, content },
      });
      const last = await db.backup.findFirst({
        where: { userId, device }, orderBy: { at: "desc" }, select: { id: true, at: true },
      });
      const data = { name, at, content, size: content.length };
      // Celle du jour suit les changements ; celles d'avant ne bougent plus.
      if (last && Math.floor(last.at.getTime() / DAY) === Math.floor(at.getTime() / DAY))
        await db.backup.update({ where: { id: last.id }, data });
      else await db.backup.create({ data: { userId, device, ...data } });
      const old = await db.backup.findMany({ where: { userId, device }, orderBy: { at: "desc" }, skip: KEPT, select: { id: true } });
      if (old.length > 0) await db.backup.deleteMany({ where: { id: { in: old.map(({ id }) => id) } } });
    });
    return { at: at.getTime() };
  }

  /** Ceux des autres PC ; `null` si rien n'a changé depuis `tag`, pour ne pas tout renvoyer. */
  async others(userId: number, device: string, tag: string) {
    const where = { userId, device: { not: device } };
    const seen = await this.prisma.device.findMany({ where, orderBy: { device: "asc" }, select: { device: true, at: true } });
    const now = print(JSON.stringify(seen.map((row) => [row.device, row.at.getTime()])));
    if (now === tag) return { tag: now, devices: null };
    const rows = await this.prisma.device.findMany({ where, orderBy: { at: "desc" } });
    return { tag: now, devices: rows.map((row) => ({ id: row.device, name: row.name, at: row.at.getTime(), content: this.read(row.content) })) };
  }

  async forget(userId: number, device: string) {
    await this.prisma.$transaction([
      this.prisma.device.deleteMany({ where: { userId, device } }),
      this.prisma.backup.deleteMany({ where: { userId, device } }),
    ]);
  }

  async backups(userId: number) {
    const rows = await this.prisma.backup.findMany({
      where: { userId }, orderBy: { at: "desc" }, select: { id: true, device: true, name: true, at: true, size: true },
    });
    return rows.map((row) => ({ ...row, at: row.at.getTime() }));
  }

  async backup(userId: number, id: number) {
    const row = await this.prisma.backup.findFirst({ where: { id, userId } });
    if (!row) throw new Refusal(404, "Cette sauvegarde n'existe plus.");
    return { id: row.id, name: row.name, at: row.at.getTime(), content: this.read(row.content) };
  }
}
