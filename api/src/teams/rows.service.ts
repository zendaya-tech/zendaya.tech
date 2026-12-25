import { Injectable } from "@nestjs/common";
import { open, seal } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { AppRow, Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { NewsService } from "./news.service.js";
import { CAN, type Can, type Change, type SyncRowsDto } from "./teams.dto.js";
import { TeamsService } from "./teams.service.js";

const MAX_ROWS = 100_000;
const MAX_ROW = 1_600_000;
/** Par application, pour une personne ou une équipe. */
const MAX_SPACE = 200_000_000;
const BATCH = 500;
const BATCH_BYTES = 4_000_000;

type Key = { kind: string; id: string };
const keyOf = ({ kind, id }: Key) => JSON.stringify([kind, id]);
// Une horloge en avance ne doit pas gagner pour toujours.
const time = (value: number) => new Date(Math.min(value, Date.now()));

/**
 * Les données des applications Kora : les lignes de chacun d'un appareil à
 * l'autre, et celles qu'une équipe partage. Les rôles sont vérifiés ici :
 * une application modifiée sur un PC n'y change rien.
 */
@Injectable()
export class RowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfig,
    private readonly teams: TeamsService,
    private readonly news: NewsService,
  ) {}

  /** Prend ce qui a changé là-bas, et rend ce qui a changé ailleurs. */
  async sync(userId: number, { app, team, after, changes }: SyncRowsDto) {
    const member = team === null ? null : await this.teams.member(userId, team);
    if (member && member.team.app !== app) throw new Refusal(409, "Cette équipe est celle d'une autre application.");
    const can = member?.can ?? new Set<Can>(CAN);
    const { id: spaceId } = team === null
      ? await this.prisma.space.upsert({ where: { userId_app: { userId, app } }, create: { userId, app }, update: {} })
      : await this.prisma.space.upsert({ where: { teamId: team }, create: { teamId: team }, update: {} });

    const { refused, again, wrote } = changes.length > 0
      ? await this.write(spaceId, userId, can, member !== null, changes) : { refused: [], again: [], wrote: false };
    if (wrote && team !== null) this.news.tell(team);

    // Sans « lire », on ne voit que ce qu'on a écrit.
    const seen: Prisma.AppRowWhereInput = { spaceId, ...(can.has("lire") ? {} : { authorId: userId }) };
    const { rows, more } = await this.read(seen, after);
    const seq = rows.at(-1)?.seq ?? after;
    const back = again.length === 0 ? [] : await this.prisma.appRow.findMany({ where: { ...seen, OR: again }, include: { author: { select: { name: true } } } });
    const known = new Set(rows.map(keyOf));
    return {
      seq, more, refused,
      rows: [...rows, ...back.filter((row) => !known.has(keyOf(row)))].map((row) => ({
        kind: row.kind, id: row.id, made: row.made.getTime(), changed: row.changed.getTime(),
        by: member ? row.author?.name ?? null : undefined,
        value: row.content === null ? null : JSON.parse(open(this.config.dataKey, row.content)) as unknown,
      })),
      ...(member ? { role: member.role, can: [...can] } : {}),
    };
  }

  /** Les lignes écrites après `after`, sans dépasser une réponse raisonnable. */
  private async read(where: Prisma.AppRowWhereInput, after: number) {
    const next = { ...where, seq: { gt: after } };
    // Leur taille d'abord : inutile de lire cinq cents grosses lignes pour en rendre deux.
    const sizes = await this.prisma.appRow.findMany({ where: next, orderBy: { seq: "asc" }, take: BATCH + 1, select: { size: true } });
    let [take, total] = [0, 0];
    for (const { size } of sizes) {
      total += size;
      if (take === BATCH || (total > BATCH_BYTES && take > 0)) break;
      take += 1;
    }
    const rows = await this.prisma.appRow.findMany({ where: next, orderBy: { seq: "asc" }, take, include: { author: { select: { name: true } } } });
    return { rows, more: sizes.length > take };
  }

  private write(spaceId: number, userId: number, can: Set<Can>, shared: boolean, changes: Change[]) {
    return this.prisma.$transaction(async (db) => {
      // Un seul appareil écrit à la fois ici : les numéros se suivent, et aucun lecteur n'en saute.
      const [space] = await db.$queryRaw<{ seq: number }[]>`SELECT seq FROM spaces WHERE id = ${spaceId} FOR UPDATE`;
      if (!space) throw new Refusal(404, "Cette équipe n'existe plus.");
      const used = await db.appRow.aggregate({ where: { spaceId }, _count: true, _sum: { size: true } });
      if (used._count + changes.length > MAX_ROWS || (used._sum.size ?? 0) > MAX_SPACE)
        throw new Refusal(413, "Cette application garde trop de données en ligne.");

      const keys = changes.map(({ kind, id }) => ({ kind, id }));
      const found = await db.appRow.findMany({ where: { spaceId, OR: keys } });
      const rows = new Map<string, AppRow>(found.map((row) => [keyOf(row), row]));
      const written = new Map<string, AppRow>();
      const refused: Key[] = [];
      // Celles d'ici valent mieux que la sienne : on les lui renvoie, même vieilles.
      const again: Key[] = [];
      let { seq } = space;

      for (const { kind, id, made, changed, value } of changes) {
        const key = keyOf({ kind, id });
        const old = rows.get(key);
        const lives = old !== undefined && old.content !== null;
        const wanted: Can = value === null ? "supprimer" : lives ? "modifier" : "ajouter";
        if (!can.has(wanted) || (value === null && !lives && shared)) {
          if (value === null && !lives) continue;
          refused.push({ kind, id });
          if (lives) again.push({ kind, id });
          continue;
        }
        if (old && old.changed > time(changed)) {
          again.push({ kind, id });
          continue;
        }
        const text = value === null ? null : JSON.stringify(value);
        if (text !== null && text.length > MAX_ROW) throw new Refusal(413, "Une ligne est trop grosse.");
        const content = text === null ? null : seal(this.config.dataKey, text);
        const row = {
          spaceId, kind, id, seq: ++seq, made: old?.made ?? time(made), changed: time(changed),
          authorId: old ? old.authorId ?? userId : userId, size: content?.length ?? 0, content,
        };
        rows.set(key, row);
        written.set(key, row);
      }

      if (written.size > 0) {
        await db.appRow.deleteMany({ where: { spaceId, OR: [...written.values()].map(({ kind, id }) => ({ kind, id })) } });
        await db.appRow.createMany({ data: [...written.values()] });
        await db.space.update({ where: { id: spaceId }, data: { seq } });
      }
      return { refused, again, wrote: written.size > 0 };
    }, { timeout: 20_000, maxWait: 10_000 });
  }

  async wait(userId: number, teamId: number, after: number, ms: number, left: AbortSignal) {
    await this.teams.member(userId, teamId);
    const news = await this.news.wait(userId, teamId, ms, left, async () => {
      const space = await this.prisma.space.findUnique({ where: { teamId } });
      return (space?.seq ?? 0) > after;
    });
    return { news };
  }
}
