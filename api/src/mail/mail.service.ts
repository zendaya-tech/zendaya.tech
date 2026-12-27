import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { createTransport } from "nodemailer";
import { open, seal } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";

export type Letter = { to: string; subject: string; text: string; html: string };

/** Le facteur posé par le serveur (`SMTP_URL`), ou aucun. Les essais en mettent un faux à la place. */
export const POSTMAN = Symbol("Postman");
export interface Postman {
  send(letter: Letter): Promise<unknown>;
}

export type MailServer = { host: string; port: number; user: string; password: string };

function postmanOf({ host, port, user, password }: MailServer, from: string): Postman {
  const local = ["localhost", "127.0.0.1"].includes(host);
  // Jamais de mot de passe en clair sur le réseau : 465 est chiffré d'entrée, les autres doivent le devenir.
  const transport = createTransport({
    host, port, secure: port === 465, requireTLS: port !== 465 && !local, auth: user ? { user, pass: password } : undefined,
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
  });
  return { send: (letter) => transport.sendMail({ from, ...letter }) };
}

const clean = (text: string) => text.replace(/[&<>"']/g, (one) => `&#${one.charCodeAt(0)};`);

/** Les e-mails de Zendaya : quelques phrases et un bouton, lisibles aussi en texte simple. */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly log = new Logger("Mail");
  private postman: Postman | null;

  constructor(@Inject(POSTMAN) private readonly spare: Postman | null, private readonly config: AppConfig, private readonly prisma: PrismaService) {
    this.postman = spare;
  }

  async onModuleInit() {
    await this.reload().catch((error: unknown) => this.log.error(`Le service d'e-mails de la console ne se lit pas : ${String(error)}`));
  }

  /** Celui de la console passe devant celui du serveur. */
  async reload() {
    const row = await this.prisma.mailSettings.findUnique({ where: { id: 1 } });
    this.postman = row ? postmanOf(JSON.parse(open(this.config.dataKey, row.server)) as MailServer, row.from) : this.spare;
  }

  get open() {
    return this.postman !== null;
  }

  async send(to: string, subject: string, lines: string[], button?: { label: string; path: string }) {
    if (!this.postman) return;
    const url = button && `${this.config.dashboard}${button.path}`;
    const text = [...lines, ...(url ? [`${button.label} : ${url}`] : []), "Zendaya Technology — https://zendaya.tech"].join("\n\n");
    const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f0f4f9;font-family:system-ui,sans-serif;color:#1f1f24">
<div style="max-width:480px;margin:auto;padding:28px;background:#fff;border-radius:24px;font-size:15px;line-height:1.6">
<p style="margin:0 0 16px;font-size:18px;font-weight:600;color:#5b32ce">Zendaya</p>
${lines.map((line) => `<p>${clean(line)}</p>`).join("\n")}
${url ? `<p><a href="${clean(url)}" style="display:inline-block;padding:12px 24px;border-radius:99px;background:#5b32ce;color:#fff;text-decoration:none">${clean(button.label)}</a></p>` : ""}
</div></body></html>`;
    await this.postman.send({ to, subject, text, html });
  }

  /** Part sans faire attendre. Un échec s'écrit au journal du serveur, sans l'adresse. */
  later(...letter: Parameters<MailService["send"]>) {
    this.send(...letter).catch((error: unknown) =>
      this.log.error(`« ${letter[1]} » n'est pas parti : ${(error as { code?: string }).code ?? "erreur inconnue"}`));
  }

  // --- La console. Le mot de passe n'en ressort jamais. ---

  async console() {
    const row = await this.prisma.mailSettings.findUnique({ where: { id: 1 } });
    const server = row && JSON.parse(open(this.config.dataKey, row.server)) as MailServer;
    return { open: this.open, server: row && server ? { host: server.host, port: server.port, user: server.user, from: row.from } : null };
  }

  /** Sans mot de passe donné, l'ancien reste, mais seulement pour le même serveur : il ne part pas chez un autre. */
  async set({ from, ...given }: MailServer & { from: string }, db: Db) {
    const row = await db.mailSettings.findUnique({ where: { id: 1 } });
    const before = row && JSON.parse(open(this.config.dataKey, row.server)) as MailServer;
    if (given.user && !given.password && (before?.host !== given.host || before.user !== given.user)) throw new Refusal(400, "Il manque : le mot de passe.");
    const server = seal(this.config.dataKey, JSON.stringify({ ...given, password: given.password || (given.user ? before!.password : "") }));
    await db.mailSettings.upsert({ where: { id: 1 }, create: { id: 1, server, from }, update: { server, from } });
  }

  async forget(db: Db) {
    await db.mailSettings.deleteMany({ where: { id: 1 } });
  }

  /** Un vrai message, à l'administrateur qui essaie. */
  async probe(to: string) {
    if (!this.open) throw new Refusal(409, "Aucun service d'e-mails n'est réglé.");
    await this.send(to, "Les e-mails de Zendaya marchent", ["Ce message confirme que le service d'envoi est bien réglé."]).catch((error: unknown) => {
      const { code = "", responseCode } = error as { code?: string; responseCode?: number };
      throw new Refusal(409, code === "EAUTH" ? "Le serveur d'e-mails refuse le compte ou le mot de passe."
        : ["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS", "ECONNREFUSED"].includes(code) ? "Le serveur d'e-mails ne répond pas. Vérifiez l'adresse et le port."
        : `Le serveur d'e-mails refuse ce message${responseCode ? ` (${responseCode})` : ""}. Vérifiez l'adresse d'envoi.`);
    });
  }
}
