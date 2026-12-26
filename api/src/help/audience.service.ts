import { createHmac, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const today = () => new Date(Math.floor((Date.now() + HOUR) / DAY) * DAY);
const ROBOT = /bot|crawl|spider|slurp|preview|monitor|headless|curl|wget|python|node/i;
/** Des adresses inventées ne remplissent pas la base. */
const NAMES = 400;
const VISITORS = 200_000;

/**
 * L'audience de zendaya.tech, sans cookie et sans rien garder de personne. Pour
 * ne compter un visiteur qu'une fois par jour, on retient en mémoire une
 * empreinte faite avec une clé tirée au hasard, oubliée chaque nuit : elle ne
 * peut plus être rattachée à une adresse.
 *
 * Trois sortes de lignes : le jour entier ("", ""), une page (page, ""), une
 * provenance ("", site).
 */
@Injectable()
export class AudienceService {
  private day = 0;
  private salt = randomBytes(32);
  private readonly seen = new Set<string>();
  private readonly names = new Set<string>();
  constructor(private readonly prisma: PrismaService) {}

  async visit(ip: string, agent: string, path: string, source: string) {
    if (!agent || ROBOT.test(agent)) return;
    const day = today();
    if (day.getTime() !== this.day) {
      this.day = day.getTime();
      this.salt = randomBytes(32);
      this.seen.clear();
      this.names.clear();
    }
    const lines = [["", ""], [path.replace(/(.)\/$/, "$1"), ""], ...(source ? [["", source]] : [])] as [string, string][];
    for (const [page, from] of lines) {
      const name = `${page} ${from}`;
      if (!this.names.has(name) && this.names.size >= NAMES) continue;
      this.names.add(name);
      const visitors = this.isNew(`${ip}\n${agent}\n${name}`) ? 1 : 0;
      await this.prisma.visit.upsert({
        where: { day_path_source: { day, path: page, source: from } },
        create: { day, path: page, source: from, views: 1, visitors }, update: { views: { increment: 1 }, visitors: { increment: visitors } },
      });
    }
  }

  private isNew(who: string) {
    const mark = createHmac("sha256", this.salt).update(who).digest("base64");
    if (this.seen.has(mark) || this.seen.size >= VISITORS) return false;
    this.seen.add(mark);
    return true;
  }

  /** Trente jours, jour par jour ; puis les pages et les provenances les plus vues. */
  async report() {
    const from = new Date(today().getTime() - 29 * DAY);
    const where = { day: { gte: from } };
    const top = (by: "path" | "source") => this.prisma.visit.groupBy({
      by: [by], where: { ...where, [by]: { not: "" } }, _sum: { views: true, visitors: true }, orderBy: { _sum: { views: "desc" } }, take: 10,
    });
    const [rows, pages, sources] = await Promise.all([
      this.prisma.visit.findMany({ where: { ...where, path: "", source: "" } }), top("path"), top("source"),
    ]);
    const known = new Map(rows.map((row) => [row.day.getTime(), row]));
    const line = (name: string, sum: { views: number | null; visitors: number | null }) => ({ name, views: sum.views ?? 0, visitors: sum.visitors ?? 0 });
    return {
      days: Array.from({ length: 30 }, (_, index) => {
        const at = from.getTime() + index * DAY;
        return { day: new Date(at).toISOString().slice(0, 10), views: known.get(at)?.views ?? 0, visitors: known.get(at)?.visitors ?? 0 };
      }),
      pages: pages.map((one) => line(one.path as string, one._sum)), sources: sources.map((one) => line(one.source as string, one._sum)),
    };
  }
}
