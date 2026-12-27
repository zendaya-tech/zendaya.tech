import { Injectable, Logger } from "@nestjs/common";
import { Refusal } from "../common/refusal.js";
import type { Notice, Prisma } from "../generated/prisma/client.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";

const SHOWN = 50;
const card = ({ id, title, text, path, at }: Notice) => ({ id, title, text, path, at: at.getTime() });

/** Les messages du tableau de bord : ceux qui partent tout seuls, et ceux que l'administrateur écrit à tous. */
@Injectable()
export class NoticesService {
  private readonly log = new Logger("Messages");
  constructor(private readonly prisma: PrismaService) {}

  /** Ne fait jamais échouer ce qu'il annonce. */
  tell(userId: number, title: string, text: string, path = "") {
    this.prisma.notice.create({ data: { userId, title, text, path } })
      .catch((error: unknown) => this.log.error(`« ${title} » : ${(error as { code?: string }).code ?? "échec"}`));
  }

  /** Les siens, et ceux envoyés à tous depuis qu'il a ouvert son compte. */
  private async where(userId: number): Promise<{ seen: Date; where: Prisma.NoticeWhereInput }> {
    const { createdAt, noticesSeenAt: seen } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId }, select: { createdAt: true, noticesSeenAt: true },
    });
    return { seen, where: { OR: [{ userId }, { userId: null, at: { gte: createdAt } }] } };
  }

  async of(userId: number) {
    const { seen, where } = await this.where(userId);
    const rows = await this.prisma.notice.findMany({ where, orderBy: [{ at: "desc" }, { id: "desc" }], take: SHOWN });
    return { notices: rows.map((row) => ({ ...card(row), team: row.userId === null, fresh: row.at > seen })) };
  }

  async fresh(userId: number) {
    const { seen, where } = await this.where(userId);
    return { fresh: await this.prisma.notice.count({ where: { AND: [where, { at: { gt: seen } }] } }) };
  }

  async seen(userId: number) {
    await this.prisma.user.update({ where: { id: userId }, data: { noticesSeenAt: new Date() } });
  }

  // --- La console ---

  async sent() {
    const rows = await this.prisma.notice.findMany({ where: { userId: null }, orderBy: { id: "desc" }, take: SHOWN });
    const [accounts, ...read] = await Promise.all([
      this.prisma.user.count({ where: { suspendedAt: null } }),
      ...rows.map(({ at }) => this.prisma.user.count({ where: { createdAt: { lte: at }, noticesSeenAt: { gt: at } } })),
    ]);
    return { accounts, messages: rows.map((row, index) => ({ ...card(row), read: read[index]! })) };
  }

  async send(title: string, text: string, path: string, db: Db) {
    return card(await db.notice.create({ data: { title, text, path } }));
  }

  async withdraw(id: number, db: Db) {
    const row = await db.notice.findFirst({ where: { id, userId: null } });
    if (!row) throw new Refusal(404, "Ce message n'existe pas.");
    await db.notice.delete({ where: { id } });
    return row.title;
  }
}
