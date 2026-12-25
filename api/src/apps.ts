/**
 * Les données des applications Kora : les lignes de chacun d'un appareil à
 * l'autre, et celles qu'une équipe partage. Les rôles sont vérifiés ici :
 * une application modifiée sur un PC n'y change rien.
 */

import { EventEmitter } from "node:events";
import { randomInt } from "node:crypto";
import { open, print, seal } from "./crypto.ts";
import { Limit, Refusal } from "./http.ts";
import type { Store } from "./store.ts";

const CAN = ["lire", "ajouter", "modifier", "supprimer"] as const;
type Can = (typeof CAN)[number];
export type Roles = Record<string, Can[]>;

const MAX_CHANGES = 500;
const MAX_ROWS = 100_000;
const MAX_ROW = 1_600_000;
/** Par application, pour une personne ou une équipe. */
const MAX_SPACE = 200_000_000;
const BATCH = 500;
const BATCH_BYTES = 4_000_000;
const MAX_TEAMS = 20;
const MAX_MEMBERS = 50;
const WEEK = 7 * 24 * 3_600_000;
const MAX_PACKAGE = 4_000_000;
const MAX_PACKAGES = 40;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export type Change = { kind: string; id: string; made: number; changed: number; value: unknown };
type RowRow = { kind: string; id: string; made: number; changed: number; author: number | null; name: string | null; seq: number; content: Uint8Array | null };
type TeamRow = { id: number; owner: number; app: string; name: string; roles: string };

export function appId(value: unknown): string {
  if (typeof value !== "string" || !/^[^/\\:\x00-\x1f]{1,80}$/.test(value)) throw new Refusal(400, "Il manque : app.");
  return value;
}

function word(value: unknown, max: number): string {
  if (typeof value !== "string" || !value || value.length > max) throw new Refusal(400, "Une ligne est mal écrite.");
  return value;
}

function time(value: unknown): number {
  // Une horloge en avance ne doit pas gagner pour toujours.
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Refusal(400, "Une ligne est mal écrite.");
  return Math.min(value, Date.now());
}

export function readChanges(value: unknown): Change[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_CHANGES) throw new Refusal(400, `${MAX_CHANGES} lignes au plus à la fois.`);
  return value.map((row) => ({
    kind: word(row?.kind, 60), id: word(row?.id, 200), made: time(row?.made), changed: time(row?.changed), value: row?.value ?? null,
  }));
}

export function readRoles(value: unknown): Roles {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Refusal(400, "Il manque : roles.");
  const roles = Object.entries(value);
  if (roles.length === 0 || roles.length > 20) throw new Refusal(400, "De 1 à 20 rôles.");
  return Object.fromEntries(roles.map(([name, can]) => {
    if (!name || name.length > 30 || !Array.isArray(can) || can.some((one) => !CAN.includes(one)))
      throw new Refusal(400, `Le rôle « ${name.slice(0, 30)} » est mal écrit.`);
    return [name, [...new Set(can as Can[])]];
  }));
}

export class Apps {
  store: Store;
  #news = new EventEmitter().setMaxListeners(0);
  #codes = new Limit(10);
  #waiting = new Map<number, number>();

  constructor(store: Store) {
    this.store = store;
  }

  get #db() {
    return this.store.db;
  }

  // --- Équipes ---

  #team(id: number): TeamRow {
    const team = this.#db.prepare("SELECT * FROM teams WHERE id = ?").get(id) as TeamRow | undefined;
    if (!team) throw new Refusal(404, "Cette équipe n'existe plus.");
    return team;
  }

  /** Le rôle de cette personne ; `null` : c'est l'équipe à elle. */
  #member(user: number, id: number): { team: TeamRow; role: string | null; can: Set<Can> } {
    const team = this.#team(id);
    if (team.owner === user) return { team, role: null, can: new Set(CAN) };
    const row = this.#db.prepare("SELECT role FROM members WHERE team = ? AND user_id = ?").get(id, user);
    if (!row) throw new Refusal(404, "Tu n'es plus dans cette équipe.");
    const role = String(row.role);
    return { team, role, can: new Set((JSON.parse(team.roles) as Roles)[role] ?? []) };
  }

  #owned(user: number, id: number): TeamRow {
    const team = this.#team(id);
    if (team.owner !== user) throw new Refusal(403, "Seul le propriétaire de l'équipe peut faire cela.");
    return team;
  }

  #teamOf(user: number, app: string): number | undefined {
    const row = this.#db.prepare(`SELECT id FROM teams WHERE app = ? AND (owner = ? OR id IN
      (SELECT team FROM members WHERE user_id = ?)) LIMIT 1`).get(app, user, user);
    return row && Number(row.id);
  }

  createTeam(user: number, app: string, name: string, roles: Roles) {
    if (this.#teamOf(user, app)) throw new Refusal(409, "Tu as déjà une équipe pour cette application.");
    const known = this.#db.prepare("SELECT count(*) AS n FROM teams WHERE owner = ?").get(user);
    if (Number(known?.n) >= MAX_TEAMS) throw new Refusal(409, `${MAX_TEAMS} équipes au plus.`);
    const made = this.#db.prepare("INSERT INTO teams (owner, app, name, roles, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(user, app, name, JSON.stringify(roles), Date.now());
    return this.tell(user, Number(made.lastInsertRowid));
  }

  mine(user: number, app: string) {
    const id = this.#teamOf(user, app);
    return id ? this.tell(user, id) : null;
  }

  tell(user: number, id: number) {
    const { team, role, can } = this.#member(user, id);
    const people = this.#db.prepare(`SELECT users.id, users.name, members.role FROM members
      JOIN users ON users.id = members.user_id WHERE team = ? ORDER BY users.name`).all(id);
    const owner = this.#db.prepare("SELECT id, name FROM users WHERE id = ?").get(team.owner)!;
    return {
      id: team.id, app: team.app, name: team.name, role, can: [...can], roles: JSON.parse(team.roles) as Roles,
      members: [{ ...owner, role: null, me: owner.id === user }, ...people.map((one) => ({ ...one, me: one.id === user }))],
    };
  }

  /** Une nouvelle version de l'application a changé ses rôles. */
  setRoles(user: number, id: number, roles: Roles) {
    this.#owned(user, id);
    const used = this.#db.prepare("SELECT DISTINCT role FROM members WHERE team = ?").all(id);
    const lost = used.find((row) => !Object.hasOwn(roles, String(row.role)));
    if (lost) throw new Refusal(409, `Quelqu'un a encore le rôle « ${lost.role} ».`);
    this.#db.prepare("UPDATE teams SET roles = ? WHERE id = ?").run(JSON.stringify(roles), id);
    return this.tell(user, id);
  }

  invite(user: number, id: number, role: string) {
    const team = this.#owned(user, id);
    if (!Object.hasOwn(JSON.parse(team.roles) as Roles, role)) throw new Refusal(400, "Ce rôle n'existe pas.");
    const code = Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
    this.#db.prepare("DELETE FROM invites WHERE until < ?").run(Date.now());
    this.#db.prepare("INSERT INTO invites VALUES (?, ?, ?, ?)").run(print(code), id, role, Date.now() + WEEK);
    return { code: `${code.slice(0, 5)}-${code.slice(5)}`, until: Date.now() + WEEK };
  }

  /** Au téléphone, on a le code avant l'application : `app` est `null`. */
  join(user: number, app: string | null, given: string) {
    this.#codes.check(String(user));
    this.#codes.count(String(user));
    const code = print(given.toUpperCase().replace(/[^A-Z0-9]/g, ""));
    const row = this.#db.prepare("SELECT team, role, until FROM invites WHERE code = ?").get(code);
    if (!row || Number(row.until) < Date.now()) throw new Refusal(404, "Ce code n'est pas bon, ou il a déjà servi.");
    const team = this.#team(Number(row.team));
    if (app !== null && team.app !== app) throw new Refusal(409, `Ce code est pour l'application « ${team.app} ».`);
    if (this.#teamOf(user, team.app)) throw new Refusal(409, "Tu as déjà une équipe pour cette application.");
    const count = this.#db.prepare("SELECT count(*) AS n FROM members WHERE team = ?").get(team.id);
    if (Number(count?.n) >= MAX_MEMBERS) throw new Refusal(409, `Une équipe a ${MAX_MEMBERS} membres au plus.`);
    this.#db.prepare("DELETE FROM invites WHERE code = ?").run(code);
    this.#db.prepare("INSERT INTO members VALUES (?, ?, ?)").run(team.id, user, String(row.role));
    this.#codes.clear(String(user));
    return this.tell(user, team.id);
  }

  setRole(user: number, id: number, who: number, role: string) {
    const team = this.#owned(user, id);
    if (!Object.hasOwn(JSON.parse(team.roles) as Roles, role)) throw new Refusal(400, "Ce rôle n'existe pas.");
    this.#db.prepare("UPDATE members SET role = ? WHERE team = ? AND user_id = ?").run(role, id, who);
    return this.tell(user, id);
  }

  /** Retirer quelqu'un, ou partir ; le propriétaire qui part ferme l'équipe. */
  leave(user: number, id: number, who: number) {
    const team = this.#team(id);
    if (who !== user) this.#owned(user, id);
    if (who === team.owner) this.#db.prepare("DELETE FROM teams WHERE id = ?").run(id);
    else this.#db.prepare("DELETE FROM members WHERE team = ? AND user_id = ?").run(id, who);
    this.#news.emit(`t${id}`);
  }

  // --- Lignes ---

  /** Prend ce qui a changé là-bas, et rend ce qui a changé ailleurs. */
  sync(user: number, app: string, team: number | null, after: number, changes: Change[]) {
    const member = team === null ? null : this.#member(user, team);
    if (member && member.team.app !== app) throw new Refusal(409, "Cette équipe est celle d'une autre application.");
    const can = member?.can ?? new Set<Can>(CAN);
    const space = team === null ? `u${user}/${app}` : `t${team}`;
    const { db } = this.store;
    const known = db.prepare("SELECT seq, changed, author, content IS NULL AS gone FROM app_rows WHERE space = ? AND kind = ? AND id = ?");
    const put = db.prepare(`INSERT INTO app_rows (space, kind, id, seq, made, changed, author, content) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET seq = excluded.seq, changed = excluded.changed, content = excluded.content`);
    const refused: { kind: string; id: string }[] = [];
    // Celles d'ici valent mieux que la sienne : on les lui renvoie, même vieilles.
    const again: { kind: string; id: string }[] = [];
    let wrote = false;
    db.exec("BEGIN IMMEDIATE");
    try {
      let seq = Number(db.prepare("SELECT coalesce(max(seq), 0) AS n FROM app_rows WHERE space = ?").get(space)?.n);
      if (changes.length > 0) {
        const used = db.prepare("SELECT count(*) AS n, coalesce(sum(length(content)), 0) AS size FROM app_rows WHERE space = ?").get(space)!;
        if (Number(used.n) + changes.length > MAX_ROWS || Number(used.size) > MAX_SPACE)
          throw new Refusal(413, "Cette application garde trop de données en ligne.");
      }
      for (const { kind, id, made, changed, value } of changes) {
        const old = known.get(space, kind, id) as { changed: number; author: number | null; gone: number } | undefined;
        const lives = old && !old.gone;
        const wanted: Can = value === null ? "supprimer" : lives ? "modifier" : "ajouter";
        if (!can.has(wanted) || (value === null && !lives && member)) {
          if (value === null && !lives) continue;
          refused.push({ kind, id });
          if (lives) again.push({ kind, id });
          continue;
        }
        if (old && old.changed > changed) {
          again.push({ kind, id });
          continue;
        }
        const text = value === null ? null : JSON.stringify(value);
        if (text !== null && text.length > MAX_ROW) throw new Refusal(413, "Une ligne est trop grosse.");
        put.run(space, kind, id, ++seq, made, changed, old?.author ?? user, text === null ? null : seal(this.store.key, text));
        wrote = true;
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    if (wrote) this.#news.emit(space);
    // Sans « lire », on ne voit que ce qu'on a écrit.
    const only = can.has("lire") ? null : user;
    const select = "SELECT app_rows.*, users.name FROM app_rows LEFT JOIN users ON users.id = author WHERE space = ?";
    const rows: RowRow[] = [];
    let [seq, size, more] = [after, 0, false];
    const found = db.prepare(`${select} AND seq > ? AND (? IS NULL OR author = ?) ORDER BY seq LIMIT ${BATCH + 1}`)
      .all(space, after, only, only) as RowRow[];
    for (const row of found) {
      size += row.content?.length ?? 0;
      if (rows.length === BATCH || (size > BATCH_BYTES && rows.length > 0)) { more = true; break; }
      rows.push(row);
      seq = row.seq;
    }
    const one = db.prepare(`${select} AND kind = ? AND app_rows.id = ?`);
    for (const { kind, id } of again) {
      const row = one.get(space, kind, id) as RowRow | undefined;
      if (row && (only === null || row.author === only) && !rows.includes(row)) rows.push(row);
    }
    return {
      seq, more, refused,
      rows: rows.map((row) => ({
        kind: row.kind, id: row.id, made: row.made, changed: row.changed, by: member ? row.name : undefined,
        value: row.content === null ? null : JSON.parse(open(this.store.key, row.content)) as unknown,
      })),
      ...(member ? { role: member.role, can: [...can] } : {}),
    };
  }

  /** Répond dès que l'équipe a du nouveau, ou au bout de `ms`. */
  async wait(user: number, team: number, after: number, ms: number, socket: EventEmitter) {
    this.#member(user, team);
    const space = `t${team}`;
    const last = () => Number(this.#db.prepare("SELECT coalesce(max(seq), 0) AS n FROM app_rows WHERE space = ?").get(space)?.n);
    const open = this.#waiting.get(user) ?? 0;
    if (last() > after || open >= 20) return { news: last() > after };
    this.#waiting.set(user, open + 1);
    const news = await new Promise<boolean>((done) => {
      const end = (found: boolean) => {
        clearTimeout(timer);
        this.#news.off(space, heard);
        socket.off("close", left);
        done(found);
      };
      const left = () => end(false);
      const heard = () => end(true);
      const timer = setTimeout(() => end(false), ms);
      this.#news.on(space, heard);
      socket.on("close", left);
    });
    const others = (this.#waiting.get(user) ?? 1) - 1;
    if (others > 0) this.#waiting.set(user, others);
    else this.#waiting.delete(user);
    return { news };
  }

  // --- Sur le téléphone ---

  /** L'application elle-même, pour l'ouvrir ailleurs que sur ce PC. */
  putPackage(user: number, app: string, content: unknown) {
    const { name, files, manifest } = (content ?? {}) as { name?: unknown; files?: unknown; manifest?: unknown };
    const fine = typeof files === "object" && files !== null && Object.values(files).every((file) => typeof file === "string");
    if (typeof name !== "string" || !name || name.length > 80 || !fine || typeof manifest !== "object" || manifest === null)
      throw new Refusal(400, "Cette application est mal emballée.");
    const text = JSON.stringify({ name, manifest, files });
    if (text.length > MAX_PACKAGE) throw new Refusal(413, "Cette application est trop grosse pour le téléphone.");
    const known = this.#db.prepare("SELECT count(*) AS n FROM packages WHERE user_id = ? AND app <> ?").get(user, app);
    if (Number(known?.n) >= MAX_PACKAGES) throw new Refusal(409, `${MAX_PACKAGES} applications au plus sur le téléphone.`);
    this.#db.prepare(`INSERT INTO packages VALUES (?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET name = excluded.name, at = excluded.at, content = excluded.content`)
      .run(user, app, name, Date.now(), seal(this.store.key, text));
  }

  dropPackage(user: number, app: string) {
    this.#db.prepare("DELETE FROM packages WHERE user_id = ? AND app = ?").run(user, app);
  }

  /** Les miennes, et celles que partage le propriétaire de mon équipe. */
  packages(user: number) {
    return this.#db.prepare(`SELECT app, name, at, 1 AS mine FROM packages WHERE user_id = ?1
      UNION ALL SELECT packages.app, packages.name, packages.at, 0 FROM packages
        JOIN teams ON teams.owner = packages.user_id AND teams.app = packages.app
        JOIN members ON members.team = teams.id AND members.user_id = ?1
        WHERE NOT EXISTS (SELECT 1 FROM packages AS own WHERE own.user_id = ?1 AND own.app = packages.app)
      ORDER BY name`).all(user);
  }

  package(user: number, app: string): unknown {
    const row = this.#db.prepare(`SELECT content FROM packages WHERE app = ?1 AND (user_id = ?2 OR user_id IN
      (SELECT owner FROM teams JOIN members ON members.team = teams.id WHERE teams.app = ?1 AND members.user_id = ?2))
      ORDER BY user_id = ?2 DESC LIMIT 1`).get(app, user);
    if (!row) throw new Refusal(404, "Cette application n'est pas sur ton téléphone.");
    return JSON.parse(open(this.store.key, row.content as Uint8Array));
  }
}
