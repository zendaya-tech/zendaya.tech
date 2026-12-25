import { Inject, Injectable, Logger } from "@nestjs/common";
import { AppConfig } from "../config/config.js";

export type Letter = { to: string; subject: string; text: string; html: string };

/** Le facteur. Les essais en mettent un faux à la place ; sans SMTP_URL, il n'y en a pas. */
export const POSTMAN = Symbol("Postman");
export interface Postman {
  send(letter: Letter): Promise<unknown>;
}

const clean = (text: string) => text.replace(/[&<>"']/g, (one) => `&#${one.charCodeAt(0)};`);

/** Les e-mails de Zendaya : quelques phrases et un bouton, lisibles aussi en texte simple. */
@Injectable()
export class MailService {
  private readonly log = new Logger("Mail");

  constructor(@Inject(POSTMAN) private readonly postman: Postman | null, private readonly config: AppConfig) {}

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
}
