import { createHmac, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { PAGE } from "../console/console.dto.js";
import { like } from "../console/text.js";
import { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { DownloadDto } from "./kora.dto.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const DAYS = 30;
/** Le jour, à l'heure de Douala. */
const today = () => Math.floor((Date.now() + HOUR) / DAY) * DAY;
const ROBOT = /bot|crawl|spider|slurp|preview|monitor|headless|curl|wget|python|node/i;
/** Des adresses inventées ne remplissent ni la mémoire ni la base. */
const MOST = 20_000;

/** Les versions publiées, et combien de fois leur installateur a été téléchargé, vu de GitHub. */
export type Releases = () => Promise<{ version: string; count: number }[]>;
export const RELEASES = Symbol("RELEASES");

export const releases: Releases = async () => {
  const answer = await fetch("https://api.github.com/repos/zendaya-tech/zendaya.tech/releases?per_page=100", {
    headers: { accept: "application/vnd.github+json", "user-agent": "api" }, signal: AbortSignal.timeout(5_000),
  });
  if (!answer.ok) throw new Error(`GitHub a répondu ${answer.status}`);
  const rows = (await answer.json()) as { tag_name: string; assets: { name: string; download_count: number }[] }[];
  return rows.filter((row) => row.tag_name.startsWith("kora-")).map((row) => ({
    version: row.tag_name.slice(5),
    count: row.assets.filter((one) => one.name.endsWith(".exe")).reduce((sum, one) => sum + one.download_count, 0),
  }));
};

const systemOf = (agent: string) => /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iPhone ou iPad" : /Windows/.test(agent) ? "Windows"
  : /Mac OS/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";

const who = { select: { id: true, name: true, email: true } } as const;

/** Qui télécharge Kora, et qui y relie son compte. Pour l'administrateur. */
@Injectable()
export class KoraService {
  private day = 0;
  private salt = randomBytes(32);
  private readonly seen = new Set<string>();
  private published: { at: number; rows: Awaited<ReturnType<Releases>> | null } = { at: 0, rows: null };

  constructor(private readonly prisma: PrismaService, @Inject(RELEASES) private readonly releases: Releases) {}

  /** Une personne compte une fois par jour et par version. L'adresse n'est pas gardée ; le compte, s'il est connu. */
  async download(ip: string, agent: string, userId: number | null, { version, zone, source }: DownloadDto) {
    if (!agent || ROBOT.test(agent)) return;
    if (this.day !== today()) {
      this.day = today();
      this.salt = randomBytes(32);
      this.seen.clear();
    }
    const mark = createHmac("sha256", this.salt).update(`${ip}\n${agent}\n${version}`).digest("base64");
    if (this.seen.has(mark) || this.seen.size >= MOST) return;
    this.seen.add(mark);
    await this.prisma.koraDownload.create({ data: { version, zone, source, system: systemOf(agent), userId } });
  }

  async summary() {
    const from = new Date(today() - HOUR - (DAYS - 1) * DAY);
    const week = new Date(Date.now() - 7 * DAY);
    const linked = { user: { sessions: { some: { kora: true, refreshUntil: { gt: new Date() } } } } };
    const daily = (table: Prisma.Sql, column: Prisma.Sql) => this.prisma.$queryRaw<{ day: string; total: bigint }[]>`
      SELECT to_char(${column} AT TIME ZONE 'Africa/Douala', 'YYYY-MM-DD') AS day, count(*) AS total FROM ${table} WHERE ${column} >= ${from} GROUP BY 1`;
    const [downloads, recent, accounts, active, connected, got, joined, published] = await Promise.all([
      this.prisma.koraDownload.count(), this.prisma.koraDownload.count({ where: { at: { gte: from } } }),
      this.prisma.koraAccount.count(), this.prisma.koraAccount.count({ where: { lastAt: { gt: week } } }), this.prisma.koraAccount.count({ where: linked }),
      daily(Prisma.sql`kora_downloads`, Prisma.sql`at`), daily(Prisma.sql`kora_accounts`, Prisma.sql`first_at`), this.versions(),
    ]);
    const find = (rows: { day: string; total: bigint }[], day: string) => Number(rows.find((row) => row.day === day)?.total ?? 0);
    return {
      downloads, recent, accounts, active, connected, published,
      days: Array.from({ length: DAYS }, (_, index) => {
        const day = new Date(today() - (DAYS - 1 - index) * DAY).toISOString().slice(0, 10);
        return { day, downloads: find(got, day), accounts: find(joined, day) };
      }),
    };
  }

  /** Relu une fois par heure au plus. GitHub muet : la console le dit, et montre le reste. */
  private async versions() {
    if (Date.now() - this.published.at > HOUR) {
      const rows = await this.releases().catch(() => null);
      this.published = { at: Date.now(), rows: rows ?? this.published.rows };
    }
    return this.published.rows;
  }

  async downloads(q: string, page: number) {
    const contains = like(q);
    const where: Prisma.KoraDownloadWhereInput = q
      ? { OR: [{ version: contains }, { zone: contains }, { source: contains }, { user: { OR: [{ name: contains }, { email: contains }] } }] } : {};
    const [rows, total] = await Promise.all([
      this.prisma.koraDownload.findMany({ where, include: { user: who }, orderBy: { id: "desc" }, take: PAGE, skip: page * PAGE }),
      this.prisma.koraDownload.count({ where }),
    ]);
    return { total, size: PAGE, downloads: rows.map(({ id, at, version, system, zone, source, user }) => ({ id, at: at.getTime(), version, system, zone, source, user })) };
  }

  async accounts(q: string, page: number) {
    const contains = like(q);
    const where: Prisma.KoraAccountWhereInput = q ? { OR: [{ device: contains }, { user: { OR: [{ name: contains }, { email: contains }] } }] } : {};
    const [rows, total] = await Promise.all([
      this.prisma.koraAccount.findMany({
        where, orderBy: [{ lastAt: "desc" }, { userId: "desc" }], take: PAGE, skip: page * PAGE,
        include: { user: { select: { ...who.select, _count: { select: { sessions: { where: { kora: true, refreshUntil: { gt: new Date() } } } } } } } },
      }),
      this.prisma.koraAccount.count({ where }),
    ]);
    return {
      total, size: PAGE,
      accounts: rows.map(({ device, firstAt, lastAt, user: { _count, ...user } }) => ({
        user, device, first_at: firstAt.getTime(), last_at: lastAt.getTime(), devices: _count.sessions,
      })),
    };
  }
}
