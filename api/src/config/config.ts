import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Le dossier de l'API : les sources sont dans src/, le résultat dans dist/. */
export const ROOT = process.cwd();

export class AppConfig {
  databaseUrl: string;
  /** Chiffre ce que les gens synchronisent, et leurs clés de double authentification. */
  dataKey: Buffer;
  /** Le dossier d'addons de la boutique. */
  shopDir: string;
  /** Les fichiers que la boutique vend. */
  filesDir: string;
  /** Derrière Traefik, qui donne la vraie adresse du visiteur. */
  proxied: boolean;
  /** L'adresse publique, où le service de paiement nous répond. */
  host: string;
  /** Le tableau de bord, où mènent les liens des e-mails. */
  dashboard: string;
  /** Le service d'envoi d'e-mails. Sans lui, rien ne part : ni vérification, ni mot de passe oublié. */
  mail: { url: string; from: string } | null;
  /** Les administrateurs que la console ne peut pas retirer : des numéros, une adresse n'étant pas vérifiée. */
  owners: ReadonlySet<number>;
  /** La console exige un second facteur. Ne se coupe que sur sa propre machine. */
  strongTeam: boolean;
  /** Les clés d'accès valent pour tout le domaine, mais seulement sur nos propres pages. */
  passkeys: { domain: string; origins: string[] };
  /** Le compte marchand CinetPay. Sans lui, rien ne se vend. */
  cinetpay: { key: string; site: string } | null;
}

function readDataKey(given: string | undefined, production: boolean): Buffer {
  if (given) {
    if (!/^[0-9a-f]{64}$/i.test(given)) throw new Error("ZENDAYA_DATA_KEY : 64 chiffres hexadécimaux");
    return Buffer.from(given, "hex");
  }
  if (production) throw new Error("ZENDAYA_DATA_KEY manque");
  const folder = join(ROOT, "donnees");
  const file = join(folder, "cle-de-developpement");
  mkdirSync(folder, { recursive: true });
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  return Buffer.from(readFileSync(file, "utf8"), "hex");
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL manque : l'adresse de PostgreSQL. Voir api/.env.example.");
  const production = env.NODE_ENV === "production";
  const host = env.PUBLIC_HOST ?? "https://api.zendaya.tech";
  const dashboard = env.DASHBOARD_URL || "https://dashboard.zendaya.tech";
  const { CINETPAY_APIKEY: key, CINETPAY_SITE_ID: site, SMTP_URL: smtp } = env;
  return {
    databaseUrl: env.DATABASE_URL,
    dataKey: readDataKey(env.ZENDAYA_DATA_KEY, production),
    shopDir: env.SHOP_DIR ?? join(ROOT, "boutique"),
    filesDir: env.FICHIERS_DIR ?? join(ROOT, "donnees", "fichiers"),
    proxied: env.TRUST_PROXY === "1",
    host,
    dashboard,
    mail: smtp ? { url: smtp, from: env.MAIL_FROM || "Zendaya <contact@zendaya.tech>" } : null,
    owners: new Set((env.ZENDAYA_ADMINS ?? "").split(",").filter(Boolean).map(Number)),
    strongTeam: production || env.ADMIN_SANS_CODE !== "1",
    passkeys: {
      domain: env.PASSKEY_DOMAIN || "zendaya.tech",
      origins: [host, dashboard, env.AUTH_URL || "https://auth.zendaya.tech", env.ADMIN_URL || "https://admin.zendaya.tech"],
    },
    cinetpay: key && site ? { key, site } : null,
  };
}
