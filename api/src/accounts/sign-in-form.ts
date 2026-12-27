import { type ArgumentsHost, Catch, type ExceptionFilter, Injectable } from "@nestjs/common";
import type { Request, Response } from "express";
import { explain } from "../common/errors.filter.js";
import { fieldsOf, readIp } from "../common/params.js";
import { Pending } from "../common/pending.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { MailService } from "../mail/mail.service.js";
import { AccountsService, readEmail } from "./accounts.service.js";
import { BrowsersService } from "./browsers.service.js";
import { MailLinksService } from "./mail-links.service.js";
import { type Ask, type Page, sendPage, SignInPages, wrongPage } from "./pages.js";
import { PasskeysService } from "./passkeys.service.js";

/** Une page de connexion répond par une page, pas par du JSON. */
@Catch()
export class PageFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const refusal = explain(error);
    sendPage(host.switchToHttp().getResponse<Response>(), wrongPage(refusal.message, refusal.getStatus()));
  }
}

/** Les champs d'un formulaire HTML. */
export function readForm(request: Request): Record<string, string> {
  if (!request.is("application/x-www-form-urlencoded")) throw new Refusal(415, "Formulaire attendu.");
  return fieldsOf(request.body);
}

/** « Chrome sur Windows », pour que la personne reconnaisse ses appareils. */
export function browserName(agent = ""): string {
  const browser = /Edg\//.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera" : /Firefox\//.test(agent) ? "Firefox"
    : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "un navigateur";
  const system = /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iPhone ou iPad" : /Windows/.test(agent) ? "Windows"
    : /Mac OS/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";
  return system ? `${browser} sur ${system}` : browser;
}

/** Où en est une personne reconnue : il lui reste un code à donner, ou un accord. */
type Stage = { userId: number; ask: string; left: "code" | "accord"; remember: boolean; strong: boolean };
type Done = (userId: number, strong: boolean) => Promise<string>;

/** La connexion, écran par écran, la même pour Kora et pour les applications externes. */
@Injectable()
export class SignInForm {
  private readonly stages = new Pending<Stage>();

  constructor(
    private readonly accounts: AccountsService, private readonly browsers: BrowsersService, private readonly passkeys: PasskeysService,
    private readonly links: MailLinksService, private readonly config: AppConfig, private readonly mail: MailService,
  ) {}

  async show(request: Request, response: Response, ask: Ask, screen: string | undefined) {
    const pages = new SignInPages(ask);
    // « mode=creer » : l'ancien nom, que Kora 0.1 utilise peut-être encore.
    if (screen === "creer") return sendPage(response, pages.newName());
    const known = screen === "autre" ? [] : await this.browsers.known(request);
    sendPage(response, known.length > 0 ? pages.choose(known) : pages.email(await this.passkeys.challenge()));
  }

  /** `done` donne l'adresse où repartir, une fois la personne reconnue ; `refused`, une fois qu'elle a dit non. */
  async enter(request: Request, response: Response, ask: Ask, done: Done, refused?: string) {
    const given = readForm(request);
    const { step = "", name = "", email = "", password = "", otp = "", pass = "" } = given;
    const pages = new SignInPages(ask);
    const ip = readIp(request, this.config);
    // Un jeton d'étape ne vaut que pour la demande où il est né.
    const key = JSON.stringify([ask.action, ask.fields]);
    const agent = browserName(request.headers["user-agent"]);

    const entered = async (userId: number, strong: boolean, remember: { session: boolean; trust: boolean }) => {
      const user = await this.accounts.user(userId);
      this.accounts.refuseSuspended(user);
      await this.browsers.remember(request, response, userId, agent, remember);
      if (!ask.outside) return response.redirect(303, await done(userId, strong));
      return sendPage(response, pages.consent(user, this.stages.put({ userId, strong, ask: key, left: "accord", remember: false })));
    };
    /** L'étape attendue, ou un nouveau départ : la page a pu rester ouverte longtemps. */
    const stage = (left: Stage["left"], found: Stage | null) => {
      if (!found || found.ask !== key || found.left !== left) throw new Refusal(400, "Cette connexion a expiré. Recommencez.");
      return found;
    };
    /** Un refus se lit sur l'écran où il est arrivé. */
    const orShow = async (job: () => Promise<unknown>, screen: (wrong: { error: string; status: number }) => Page | Promise<Page>) => {
      try {
        await job();
      } catch (error) {
        if (!(error instanceof Refusal)) throw error;
        sendPage(response, await screen({ error: error.message, status: error.getStatus() }));
      }
    };
    const forgot = this.mail.open ? `${this.config.dashboard}/mot-de-passe-oublie` : null;
    const firstScreen = async (wrong: { error: string; status: number }) => pages.email(await this.passkeys.challenge(), { email, ...wrong });

    switch (step) {
      case "adresse":
        // L'écran suivant est le même que l'adresse ait un compte ou non.
        return orShow(async () => sendPage(response, pages.password({ email: readEmail(email), forgot })), firstScreen);

      case "motdepasse":
        return orShow(async () => {
          const user = await this.accounts.knock(ip, email, password);
          const remember = given.remember === "1";
          if (!user.totp || await this.browsers.trusts(request, user.id)) return entered(user.id, false, { session: remember, trust: false });
          return sendPage(response, pages.code(user, this.stages.put({ userId: user.id, ask: key, left: "code", remember, strong: true })));
        }, (wrong) => pages.password({ email, forgot, ...wrong }));

      case "code": {
        const found = stage("code", this.stages.get(pass));
        const user = await this.accounts.user(found.userId);
        return orShow(async () => {
          await this.accounts.code(user, otp);
          this.stages.take(pass);
          return entered(user.id, true, { session: found.remember, trust: given.trust === "1" });
        }, (wrong) => pages.code(user, pass, wrong));
      }

      case "cle":
        return orShow(async () => {
          const userId = await this.passkeys.enter(ip, readJson(given.answer));
          return entered(userId, true, { session: false, trust: false });
        }, firstScreen);

      case "compte": {
        const found = (await this.browsers.known(request)).find(({ id }) => String(id) === given.account);
        if (!found) return sendPage(response, pages.email(await this.passkeys.challenge()));
        return entered(found.id, false, { session: false, trust: false });
      }

      case "oublier":
        await this.browsers.forget(request, Number(given.account) || 0);
        return this.show(request, response, ask, undefined);

      // --- Créer un compte : le nom, l'adresse, puis le mot de passe ---
      case "nom":
        return orShow(async () => sendPage(response, pages.newEmail({ name: readName(name), email })), (wrong) => pages.newName({ name, ...wrong }));

      case "nouvelle-adresse":
        return orShow(async () => sendPage(response, pages.newPassword({ name: readName(name), email: readEmail(email) })),
          (wrong) => pages.newEmail({ name, email, ...wrong }));

      case "creer":
        return orShow(async () => {
          if (password !== given.again) throw new Refusal(400, "Les deux mots de passe ne sont pas les mêmes.");
          if (given.terms !== "1") throw new Refusal(400, "Il faut accepter les conditions d'utilisation.");
          const userId = await this.accounts.signUp(ip, readName(name), email, password);
          this.links.welcome(userId);
          return entered(userId, false, { session: false, trust: false });
        // Une adresse déjà prise se corrige sur son propre écran.
        }, (wrong) => (wrong.status === 409 ? pages.newEmail({ name, email, ...wrong }) : pages.newPassword({ name, email, ...wrong })));

      case "accord": {
        const { userId, strong } = stage("accord", this.stages.take(pass));
        return response.redirect(303, await done(userId, strong));
      }

      case "refuser":
        this.stages.take(pass);
        if (!refused) throw new Refusal(400, "Connexion refusée. Vous pouvez fermer cet onglet.");
        return response.redirect(303, refused);

      default:
        throw new Refusal(400, "Cette connexion a expiré. Recommencez.");
    }
  }
}

function readJson(text = ""): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readName(given: string): string {
  const name = given.trim();
  if (!name) throw new Refusal(400, "Il manque : votre nom.");
  if (name.length > 80) throw new Refusal(400, "Votre nom est trop long.");
  return name;
}

