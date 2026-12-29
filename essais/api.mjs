import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

// L'API construite, sur une base « zendaya_essais » refaite à chaque fois.
const folder = fileURLToPath(new URL("../api/", import.meta.url));
if (!process.env.DATABASE_URL && existsSync(`${folder}.env`)) process.loadEnvFile(`${folder}.env`);
const main = new URL(process.env.DATABASE_URL ?? "postgresql://zendaya:zendaya@127.0.0.1:5440/zendaya");
const client = new pg.Client({ connectionString: main.href });
await client.connect();
await client.query("DROP DATABASE IF EXISTS zendaya_essais WITH (FORCE)");
await client.query("CREATE DATABASE zendaya_essais");
await client.end();
main.pathname = "/zendaya_essais";

const env = {
  ...process.env, DATABASE_URL: main.href, HOST: "127.0.0.1", ZENDAYA_ADMINS: "1", PASSKEY_DOMAIN: "localhost", ADMIN_SANS_CODE: "",
  PUBLIC_HOST: "http://localhost:3103", DASHBOARD_URL: "http://localhost:3101", FICHIERS_DIR: join(tmpdir(), "zendaya-essais"), ADMIN_URL: "http://localhost:3102",
};
const made = spawnSync(process.execPath, ["../node_modules/prisma/build/index.js", "migrate", "deploy"], { cwd: folder, env, stdio: "inherit" });
if (made.status !== 0) process.exit(1);
const api = spawn(process.execPath, ["dist/main.js"], { cwd: folder, env, stdio: "inherit" });
api.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => api.kill());
