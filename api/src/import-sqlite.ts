/**
 * Reprend une seule fois la base SQLite de la première API, puis ne fait plus
 * rien. Lancé avant l'API au démarrage du conteneur. Le fichier SQLite n'est
 * pas modifié : il reste là si l'on doit revenir en arrière.
 *
 *   ANCIENNE_BASE=/donnees/zendaya.db node dist/import-sqlite.js
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { type OrderStatus, Prisma, PrismaClient, type Role } from "./generated/prisma/client.js";

const DONE = "Données reprises de SQLite";
const CHUNK = 100;

type Row = Record<string, any>;
const day = (value: unknown) => new Date(Number(value));
const maybeDay = (value: unknown) => (value === null || value === undefined ? null : day(value));
const bytes = (value: Uint8Array | null | undefined) => (value ? new Uint8Array(value) : null);
const words = (value: unknown) => String(value ?? "").split(" ").filter(Boolean);

export async function importSqlite(file: string, prisma: PrismaClient): Promise<Record<string, number> | null> {
  if (!existsSync(file) || await prisma.auditEntry.count({ where: { action: DONE } }) > 0) return null;
  if (await prisma.user.count() > 0)
    throw new Error(`PostgreSQL contient déjà des comptes, et ${file} n'a jamais été repris. Rien n'est mélangé : à vérifier à la main.`);

  const old = new DatabaseSync(file, { readOnly: true });
  const counts: Record<string, number> = {};
  try {
    await prisma.$transaction(async (db) => {
      const known = new Set(old.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));

      /** Copie une table par paquets : certaines lignes pèsent des mégaoctets. */
      async function copy<T>(table: string, to: (row: Row) => T | null, write: (data: T[]) => Promise<unknown>) {
        if (!known.has(table)) return;
        let batch: T[] = [];
        counts[table] = 0;
        const flush = async () => {
          if (batch.length > 0) await write(batch);
          counts[table]! += batch.length;
          batch = [];
        };
        for (const raw of old.prepare(`SELECT * FROM ${table}`).iterate()) {
          // PostgreSQL refuse le caractère nul dans un texte.
          const row = Object.fromEntries(Object.entries(raw).map(([name, value]) =>
            [name, typeof value === "string" ? value.replaceAll("\0", "") : value]));
          const made = to(row);
          if (made !== null) batch.push(made);
          if (batch.length === CHUNK) await flush();
        }
        await flush();
      }

      const recovery: Prisma.RecoveryCodeCreateManyInput[] = [];
      await copy("users", (row): Prisma.UserCreateManyInput => {
        for (const code of words(row.recovery)) recovery.push({ userId: row.id, code });
        return {
          id: row.id, email: row.email, name: row.name, password: row.password, avatar: row.avatar,
          createdAt: day(row.created_at), passwordAt: maybeDay(row.password_at), suspendedAt: maybeDay(row.suspended_at),
          role: (row.role ?? "member") as Role, totp: bytes(row.totp), totpNext: bytes(row.totp_next), totpStep: row.totp_step ?? 0,
        };
      }, (data) => db.user.createMany({ data }));
      await db.recoveryCode.createMany({ data: recovery });

      await copy("clients", (row): Prisma.ClientCreateManyInput => ({
        id: row.id, name: row.name, about: row.about, redirects: words(row.redirects), scopes: words(row.scopes),
        createdAt: day(row.created_at), disabledAt: maybeDay(row.disabled_at),
      }), (data) => db.client.createMany({ data }));
      await copy("grants", (row): Prisma.GrantCreateManyInput => ({
        userId: row.user_id, clientId: row.client, scopes: words(row.scopes), createdAt: day(row.created_at),
      }), (data) => db.grant.createMany({ data }));
      // Les codes de connexion ne durent que deux minutes : on ne les reprend pas.
      await copy("sessions", (row): Prisma.SessionCreateManyInput => ({
        id: row.id, userId: row.user_id, device: row.device, createdAt: day(row.created_at), seenAt: day(row.seen_at),
        access: row.access, accessUntil: day(row.access_until), refresh: row.refresh, refreshUntil: day(row.refresh_until),
        oldRefresh: row.old_refresh, confirmed: row.confirmed === 1, clientId: row.client ?? null, scopes: words(row.scopes),
      }), (data) => db.session.createMany({ data }));

      await copy("devices", (row): Prisma.DeviceCreateManyInput => ({
        userId: row.user_id, device: row.device, name: row.name, at: day(row.at), content: bytes(row.content)!,
      }), (data) => db.device.createMany({ data }));
      await copy("backups", (row): Prisma.BackupCreateManyInput => ({
        id: row.id, userId: row.user_id, device: row.device, name: row.name, at: day(row.at),
        size: row.content.length, content: bytes(row.content)!,
      }), (data) => db.backup.createMany({ data }));

      await copy("teams", (row): Prisma.TeamCreateManyInput => ({
        id: row.id, ownerId: row.owner, app: row.app, name: row.name, roles: JSON.parse(row.roles), createdAt: day(row.created_at),
      }), (data) => db.team.createMany({ data }));
      await copy("members", (row): Prisma.MemberCreateManyInput => ({ teamId: row.team, userId: row.user_id, role: row.role }),
        (data) => db.member.createMany({ data }));
      await copy("invites", (row): Prisma.InviteCreateManyInput => ({ code: row.code, teamId: row.team, role: row.role, until: day(row.until) }),
        (data) => db.invite.createMany({ data }));

      // « u<compte>/<application> » ou « t<équipe> » : chacun devient une ligne de `spaces`.
      const spaces = new Map<string, number>();
      if (known.has("app_rows")) {
        for (const { space, seq } of old.prepare("SELECT space, max(seq) AS seq FROM app_rows GROUP BY space").all() as Row[]) {
          const [, user, app] = /^u(\d+)\/([^]+)$/.exec(space) ?? [];
          const data = user ? { userId: Number(user), app: app!, seq } : { teamId: Number(space.slice(1)), seq };
          spaces.set(space, (await db.space.create({ data })).id);
        }
      }
      await copy("app_rows", (row): Prisma.AppRowCreateManyInput => ({
        spaceId: spaces.get(row.space)!, kind: row.kind, id: row.id, seq: row.seq, made: day(row.made), changed: day(row.changed),
        authorId: row.author, size: row.content?.length ?? 0, content: bytes(row.content),
      }), (data) => db.appRow.createMany({ data }));
      await copy("packages", (row): Prisma.PackageCreateManyInput => ({
        userId: row.user_id, app: row.app, name: row.name, at: day(row.at), content: bytes(row.content)!,
      }), (data) => db.package.createMany({ data }));

      await copy("listings", (row): Prisma.ListingCreateManyInput => ({
        id: row.id, sellerId: row.seller, name: row.name, about: row.about, price: row.price, version: row.version,
        sha256: row.sha256, zip: bytes(row.zip), note: row.note, at: day(row.at),
        next: row.next ? JSON.parse(row.next) : Prisma.DbNull, nextZip: bytes(row.next_zip),
        nextSha256: row.next_zip ? createHash("sha256").update(row.next_zip).digest("hex") : null,
      }), (data) => db.listing.createMany({ data }));
      await copy("reviews", (row): Prisma.ReviewCreateManyInput => ({
        app: row.app, userId: row.user_id, stars: row.stars, text: row.text, at: day(row.at),
      }), (data) => db.review.createMany({ data }));
      await copy("orders", (row): Prisma.OrderCreateManyInput => ({
        id: row.id, app: row.app, userId: row.user_id, amount: row.amount, status: row.status as OrderStatus, at: day(row.at),
      }), (data) => db.order.createMany({ data }));

      // Les offres de départ sont déjà là ; celles de l'ancienne base les remplacent.
      await copy("plans", (row) => ({
        slug: String(row.slug), code: row.code, name: row.name, summary: row.summary, benefits: JSON.parse(row.benefits) as string[],
        price: row.price, rank: row.rank, retiredAt: maybeDay(row.retired_at),
      }), async (data) => {
        for (const plan of data) await db.plan.upsert({ where: { slug: plan.slug }, create: plan, update: plan });
      });
      await copy("subscriptions", (row): Prisma.SubscriptionCreateManyInput => ({
        userId: row.user_id, planSlug: row.plan, startedAt: day(row.started_at), renewsAt: maybeDay(row.renews_at),
      }), (data) => db.subscription.createMany({ data }));
      await copy("audit", (row): Prisma.AuditEntryCreateManyInput => ({
        id: row.id, at: day(row.at), actorId: row.actor, actorEmail: row.actor_email, action: row.action, target: row.target, detail: row.detail,
      }), (data) => db.auditEntry.createMany({ data }));

      // Les prochains numéros suivent les anciens.
      for (const table of ["users", "sessions", "backups", "teams", "audit"])
        await db.$queryRawUnsafe(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), (SELECT max(id) FROM ${table}))::text`);
      const detail = Object.entries(counts).map(([table, count]) => `${table} ${count}`).join(", ");
      await db.auditEntry.create({ data: { actorEmail: "système", action: DONE, target: "PostgreSQL", detail } });
    }, { timeout: 600_000 });
  } finally {
    old.close();
  }
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.env.ANCIENNE_BASE;
  if (file) {
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
    try {
      const counts = await importSqlite(file, prisma);
      if (counts) console.log("Reprise de SQLite :", counts);
    } finally {
      await prisma.$disconnect();
    }
  }
}
