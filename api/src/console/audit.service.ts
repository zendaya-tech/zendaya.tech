import { Injectable } from "@nestjs/common";
import { type Db, PrismaService } from "../prisma/prisma.service.js";
import { type AuditQuery, PAGE } from "./console.dto.js";
import { auditWhere } from "./text.js";

/** Le journal de la console : qui a fait quoi. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Fait une action et l'écrit au journal d'un seul bloc : l'une ne va pas
   * sans l'autre. `run` agit avec `db`, et note avec `note`.
   */
  record<T>(actorId: number, run: (db: Db, note: (action: string, target: string, detail?: string) => Promise<void>) => Promise<T>) {
    return this.prisma.$transaction((db) => run(db, async (action, target, detail = "") => {
      const { email } = await db.user.findUniqueOrThrow({ where: { id: actorId }, select: { email: true } });
      await db.auditEntry.create({ data: { actorId, actorEmail: email, action, target, detail } });
    }));
  }

  async list(query: AuditQuery) {
    const rows = await this.prisma.auditEntry.findMany({
      where: auditWhere(query), orderBy: { id: "desc" }, take: PAGE,
    });
    return rows.map(({ id, at, actorEmail, action, target, detail }) => ({ id, at: at.getTime(), actor: actorEmail, action, target, detail }));
  }
}
