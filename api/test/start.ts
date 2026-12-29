import { join } from "node:path";
import "reflect-metadata";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import pg from "pg";
import { AppModule } from "../src/app.module.js";
import { AppConfig } from "../src/config/config.js";
import { OPTIONS, setup } from "../src/setup.js";
import { UPSTREAM, type Upstream } from "../src/ai/ai.service.js";
import { RELEASES } from "../src/kora/kora.service.js";
import { TILL, type Till } from "../src/payments/till.js";
import { POSTMAN, type Postman } from "../src/mail/mail.service.js";

try {
  process.loadEnvFile();
} catch {
  // En intégration continue, DATABASE_URL vient du flux de travail.
}
const main = process.env.DATABASE_URL ?? "postgresql://zendaya:zendaya@127.0.0.1:5440/zendaya";

async function run(sql: string) {
  const client = new pg.Client({ connectionString: main });
  await client.connect();
  await client.query(sql).finally(() => client.end());
}

/** Une base neuve par fichier d'essais, avec les vraies migrations. */
export async function newDatabase() {
  const name = `essai_${randomBytes(6).toString("hex")}`;
  await run(`CREATE DATABASE ${name}`);
  const url = new URL(main);
  url.pathname = `/${name}`;
  execFileSync(process.execPath, ["../node_modules/prisma/build/index.js", "migrate", "deploy"],
    { env: { ...process.env, DATABASE_URL: url.href }, stdio: "pipe" });
  return { url: url.href, drop: () => run(`DROP DATABASE ${name} WITH (FORCE)`) };
}

/** L'API entière, comme en production, sur un port libre. */
export async function start(options: { shopDir: string; owners?: number[]; till?: Till; postman?: Postman; host?: string; ia?: Upstream; strongTeam?: boolean }) {
  const database = await newDatabase();
  const config: AppConfig = {
    databaseUrl: database.url, dataKey: randomBytes(32), shopDir: options.shopDir, filesDir: join(options.shopDir, "fichiers"), proxied: true,
    host: options.host ?? "https://api.test", owners: new Set(options.owners), cinetpay: null, strongTeam: options.strongTeam ?? false,
    passkeys: { domain: "api.test", origins: ["https://api.test"] },
    dashboard: "https://dashboard.test", mail: options.postman ? { url: "smtp://essai", from: "essai@exemple.com" } : null,
  };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AppConfig).useValue(config)
    .overrideProvider(TILL).useValue(options.till ?? null)
    .overrideProvider(POSTMAN).useValue(options.postman ?? null)
    // Aucun essai ne sort de cette machine.
    .overrideProvider(UPSTREAM).useValue(options.ia ?? (() => Promise.reject(new Error("pas de réseau"))))
    .overrideProvider(RELEASES).useValue(async () => [{ version: "1.0.0", count: 7 }])
    .compile();
  const app = setup(module.createNestApplication<NestExpressApplication>(OPTIONS));
  await app.listen(0, "127.0.0.1");
  return {
    app,
    url: `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`,
    stop: async () => {
      await app.close();
      await database.drop();
    },
  };
}
