import type { Prisma } from "../generated/prisma/client.js";
import type { AuditQuery } from "./console.dto.js";

/** « % » et « _ » ont un sens dans une recherche SQL : ici, ce sont des lettres. */
export const like = (q: string) => ({ contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const });
export function auditWhere({ q, before }: AuditQuery): Prisma.AuditEntryWhereInput {
  const contains = like(q);
  return {
    ...(before ? { id: { lt: before } } : {}),
    ...(q ? { OR: [{ actorEmail: contains }, { action: contains }, { target: contains }, { detail: contains }] } : {}),
  };
}
