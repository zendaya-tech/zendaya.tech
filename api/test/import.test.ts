import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, test } from "node:test";
import { hashPassword, print, seal, token } from "../src/common/crypto.js";
import { AppConfig } from "../src/config/config.js";
import { importSqlite } from "../src/import-sqlite.js";
import { PrismaService } from "../src/prisma/prisma.service.js";
import { start } from "./start.js";

/** Les tables telles qu'elles sont en production avant le passage à PostgreSQL. */
const BEFORE = `
  CREATE TABLE users ( id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL, avatar TEXT, created_at INTEGER NOT NULL ) STRICT;
  CREATE TABLE sessions ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, device TEXT NOT NULL, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL, access TEXT NOT NULL UNIQUE, access_until INTEGER NOT NULL, refresh TEXT NOT NULL UNIQUE, refresh_until INTEGER NOT NULL, old_refresh TEXT, confirmed INTEGER NOT NULL ) STRICT;
  CREATE TABLE devices ( user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, device TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, content BLOB NOT NULL, PRIMARY KEY (user_id, device) ) STRICT;
  CREATE TABLE backups ( id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, device TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, content BLOB NOT NULL ) STRICT;
  CREATE TABLE teams ( id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, app TEXT NOT NULL, name TEXT NOT NULL, roles TEXT NOT NULL, created_at INTEGER NOT NULL ) STRICT;
  CREATE TABLE members ( team INTEGER NOT NULL REFERENCES teams ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, role TEXT NOT NULL, PRIMARY KEY (team, user_id) ) STRICT;
  CREATE TABLE invites ( code TEXT PRIMARY KEY, team INTEGER NOT NULL REFERENCES teams ON DELETE CASCADE, role TEXT NOT NULL, until INTEGER NOT NULL ) STRICT;
  CREATE TABLE app_rows ( space TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL, made INTEGER NOT NULL, changed INTEGER NOT NULL, author INTEGER REFERENCES users ON DELETE SET NULL, content BLOB, PRIMARY KEY (space, kind, id) ) STRICT;
  CREATE TABLE packages ( user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, app TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, content BLOB NOT NULL, PRIMARY KEY (user_id, app) ) STRICT;
  CREATE TABLE listings ( id TEXT PRIMARY KEY, seller INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, about TEXT NOT NULL, price INTEGER NOT NULL, version TEXT NOT NULL, sha256 TEXT, zip BLOB, next TEXT, next_zip BLOB, note TEXT, at INTEGER NOT NULL ) STRICT;
  CREATE TABLE reviews ( app TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, stars INTEGER NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (app, user_id) ) STRICT;
  CREATE TABLE orders ( id TEXT PRIMARY KEY, app TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, amount INTEGER NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL ) STRICT;
`;

const data = mkdtempSync(join(tmpdir(), "zendaya-api-"));
const file = join(data, "zendaya.db");
let server: Awaited<ReturnType<typeof start>>;
before(async () => { server = await start({ shopDir: data, owners: [3] }); });
after(async () => {
  await server.stop();
  rmSync(data, { recursive: true, force: true });
});

type Any = any;
async function call(method: string, path: string, body?: unknown, access?: string): Promise<{ status: number; body: Any }> {
  const response = await fetch(`${server.url}/api${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(access ? { authorization: `Bearer ${access}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test("l'ancienne base est reprise entière, une seule fois, sans être modifiée", async () => {
  const [prisma, { dataKey }] = [server.app.get(PrismaService), server.app.get(AppConfig)];
  const [awa, paul] = [token(), token()];
  const [now, later] = [Date.now(), Date.now() + 3_600_000];
  const old = new DatabaseSync(file);
  old.exec(BEFORE);
  const add = (table: string, ...values: Any[]) =>
    old.prepare(`INSERT INTO ${table} VALUES (${values.map(() => "?").join(", ")})`).run(...values);
  const password = await hashPassword("un bon secret");
  add("users", 3, "awa@exemple.com", "Awa", password, null, now - 9_000);
  add("users", 7, "paul@exemple.com", "Paul", password, null, now - 8_000);
  add("sessions", 11, 3, "PC d'Awa", now, now, print(awa), later, print(token()), later, null, 1);
  add("sessions", 12, 7, "PC de Paul", now, now, print(paul), later, print(token()), later, null, 1);
  add("devices", 3, "pc-awa-0001", "PC", now, seal(dataKey, JSON.stringify({ favoris: ["zendaya"] })));
  add("backups", 21, 3, "pc-awa-0001", "PC", now, seal(dataKey, JSON.stringify({ favoris: ["hier"] })));
  add("teams", 5, 3, "caisse", "Boutique", JSON.stringify({ vendeur: ["lire", "ajouter"] }), now);
  add("members", 5, 7, "vendeur");
  add("app_rows", "t5", "vente", "a", 4, now - 500, now - 400, 7, seal(dataKey, JSON.stringify({ prix: 1000 })));
  add("app_rows", "t5", "vente", "b", 6, now - 300, now - 200, 7, null);
  add("app_rows", "u3/notes", "note", "n", 2, now - 300, now - 200, 3, seal(dataKey, JSON.stringify("bonjour")));
  add("listings", "calcul", 7, "Calcul", "Compte", 0, "1.0", print("PK un"), Buffer.from("PK un"),
    JSON.stringify({ name: "Calcul 2", about: "", price: 500, version: "2.0" }), Buffer.from("PK deux"), null, now);
  add("reviews", "calcul", 3, 4, "Bien", now);
  add("orders", "0".repeat(32), "calcul", 3, 500, "payee", now);
  old.close();
  const untouched = readFileSync(file);

  const counts = await importSqlite(file, prisma);
  assert.equal(counts?.users, 2);
  assert.equal(counts?.app_rows, 3);
  assert.deepEqual(readFileSync(file), untouched);

  // Personne n'est déconnecté, et chacun retrouve ce qu'il avait.
  assert.equal((await call("GET", "/browser/account", undefined, awa)).body.name, "Awa");
  assert.deepEqual((await call("GET", "/browser/sync?device=autre-pc-01", undefined, awa)).body.devices[0].content, { favoris: ["zendaya"] });
  assert.deepEqual((await call("GET", "/browser/backups/21", undefined, awa)).body.content, { favoris: ["hier"] });
  const team = (await call("GET", "/browser/teams?app=caisse", undefined, paul)).body.team;
  assert.equal(team.id, 5);
  assert.equal(team.role, "vendeur");
  const rows = (await call("POST", "/browser/apps/sync", { app: "caisse", team: 5, after: 0, changes: [] }, paul)).body;
  assert.deepEqual(rows.rows.map((row: Any) => [row.id, row.value, row.by]), [["a", { prix: 1000 }, "Paul"], ["b", null, "Paul"]]);
  assert.equal(rows.seq, 6);
  const mine = (await call("POST", "/browser/apps/sync", { app: "notes", after: 0, changes: [] }, awa)).body;
  assert.equal(mine.rows[0].value, "bonjour");
  const [addon] = (await call("GET", "/browser/shop/addons")).body.addons;
  assert.deepEqual([addon.id, addon.version, addon.stars], ["calcul", "1.0", 4]);
  const waiting = (await call("GET", "/browser/shop/waiting", undefined, awa)).body.apps;
  assert.equal(waiting[0].version, "2.0");
  assert.equal((await call("POST", "/browser/shop/waiting/calcul", { accept: true, sha256: print("PK deux") }, awa)).status, 200);

  // Une ligne ajoutée ensuite prend la suite ; un nouveau compte aussi.
  const added = await call("POST", "/browser/apps/sync",
    { app: "caisse", team: 5, after: 6, changes: [{ kind: "vente", id: "c", made: now, changed: now, value: 1 }] }, paul);
  assert.equal(added.body.seq, 7);
  const user = await prisma.user.create({ data: { email: "nouveau@exemple.com", name: "N", password } });
  assert.equal(user.id, 8);

  assert.equal(await importSqlite(file, prisma), null);
  assert.equal(await prisma.user.count(), 3);
});

test("des comptes déjà présents ne sont jamais mélangés à l'ancienne base", async () => {
  const prisma = server.app.get(PrismaService);
  await prisma.auditEntry.deleteMany();
  await assert.rejects(importSqlite(file, prisma), /déjà des comptes/);
  assert.equal(await importSqlite(join(data, "absente.db"), prisma), null);
});
