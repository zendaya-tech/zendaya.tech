/** La base, et la clé qui chiffre ce que les gens synchronisent. */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Store = { db: DatabaseSync; key: Buffer };

function dataKey(folder: string): Buffer {
  const given = process.env.ZENDAYA_DATA_KEY;
  if (given) {
    if (!/^[0-9a-f]{64}$/i.test(given)) throw new Error("ZENDAYA_DATA_KEY : 64 chiffres hexadécimaux");
    return Buffer.from(given, "hex");
  }
  // À côté de la base, elle ne protégerait pas une sauvegarde volée.
  if (process.env.NODE_ENV === "production") throw new Error("ZENDAYA_DATA_KEY manque");
  const file = join(folder, "cle-de-developpement");
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  return Buffer.from(readFileSync(file, "utf8"), "hex");
}

export function openStore(folder: string): Store {
  mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(join(folder, "zendaya.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
      password TEXT NOT NULL, avatar TEXT, created_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS codes (
      code TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
      challenge TEXT NOT NULL, device TEXT NOT NULL, until INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
      device TEXT NOT NULL, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL,
      access TEXT NOT NULL UNIQUE, access_until INTEGER NOT NULL,
      refresh TEXT NOT NULL UNIQUE, refresh_until INTEGER NOT NULL,
      old_refresh TEXT, confirmed INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_old ON sessions (old_refresh);
    CREATE TABLE IF NOT EXISTS devices (
      user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
      device TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, content BLOB NOT NULL,
      PRIMARY KEY (user_id, device)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS backups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
      device TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, content BLOB NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS backups_of ON backups (user_id, device, at);
  `);
  return { db, key: dataKey(folder) };
}
