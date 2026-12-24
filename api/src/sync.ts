/** Ce que chaque PC dépose, et ses copies des jours d'avant. */

import { open, print, seal } from "./crypto.ts";
import { Refusal } from "./http.ts";
import type { Store } from "./store.ts";

const MAX_DEVICES = 20;
/** Une copie par jour et par PC, les trente dernières. */
const KEPT = 30;
const DAY = 24 * 3_600_000;

type Row = { id: number; device: string; name: string; at: number; content: Uint8Array };

export class SyncStore {
  store: Store;
  constructor(store: Store) {
    this.store = store;
  }

  put(user: number, device: string, name: string, content: unknown) {
    const { db, key } = this.store;
    const now = Date.now();
    const known = db.prepare("SELECT count(*) AS n FROM devices WHERE user_id = ? AND device <> ?").get(user, device);
    if (Number(known?.n) >= MAX_DEVICES) throw new Refusal(409, "Trop d'appareils : retires-en un d'abord.");
    const sealed = seal(key, JSON.stringify(content));
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(`INSERT INTO devices VALUES (?, ?, ?, ?, ?)
        ON CONFLICT DO UPDATE SET name = excluded.name, at = excluded.at, content = excluded.content`)
        .run(user, device, name, now, sealed);
      const last = db.prepare("SELECT id, at FROM backups WHERE user_id = ? AND device = ? ORDER BY at DESC LIMIT 1")
        .get(user, device) as { id: number; at: number } | undefined;
      // Celle du jour suit les changements ; celles d'avant ne bougent plus.
      if (last && Math.floor(last.at / DAY) === Math.floor(now / DAY))
        db.prepare("UPDATE backups SET at = ?, name = ?, content = ? WHERE id = ?").run(now, name, sealed, last.id);
      else
        db.prepare("INSERT INTO backups (user_id, device, name, at, content) VALUES (?, ?, ?, ?, ?)")
          .run(user, device, name, now, sealed);
      db.prepare(`DELETE FROM backups WHERE user_id = ? AND device = ? AND id NOT IN
        (SELECT id FROM backups WHERE user_id = ? AND device = ? ORDER BY at DESC LIMIT ${KEPT})`)
        .run(user, device, user, device);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return { at: now };
  }

  /** Ceux des autres PC ; `null` si rien n'a changé depuis `tag`, pour ne pas tout renvoyer. */
  others(user: number, device: string, tag: string) {
    const rows = this.store.db
      .prepare("SELECT device, at FROM devices WHERE user_id = ? AND device <> ? ORDER BY device")
      .all(user, device);
    const now = print(JSON.stringify(rows.map((row) => [row.device, row.at])));
    return { tag: now, devices: now === tag ? null : this.devices(user).filter((one) => one.id !== device) };
  }

  devices(user: number) {
    const rows = this.store.db.prepare("SELECT * FROM devices WHERE user_id = ? ORDER BY at DESC").all(user) as Row[];
    return rows.map(({ device, name, at, content }) => ({
      id: device, name, at, content: JSON.parse(open(this.store.key, content)) as unknown,
    }));
  }

  forget(user: number, device: string) {
    this.store.db.prepare("DELETE FROM devices WHERE user_id = ? AND device = ?").run(user, device);
    this.store.db.prepare("DELETE FROM backups WHERE user_id = ? AND device = ?").run(user, device);
  }

  backups(user: number) {
    return this.store.db
      .prepare("SELECT id, device, name, at, length(content) AS size FROM backups WHERE user_id = ? ORDER BY at DESC")
      .all(user);
  }

  backup(user: number, id: number) {
    const row = this.store.db.prepare("SELECT * FROM backups WHERE user_id = ? AND id = ?").get(user, id) as Row | undefined;
    if (!row) throw new Refusal(404, "Cette sauvegarde n'existe plus.");
    return { id: row.id, name: row.name, at: row.at, content: JSON.parse(open(this.store.key, row.content)) as unknown };
  }
}
