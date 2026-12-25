import { type ArgumentsHost, Catch, type ExceptionFilter, Injectable } from "@nestjs/common";
import type { Request, Response } from "express";
import { explain } from "../common/errors.filter.js";
import { fieldsOf, readIp } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { AccountsService } from "./accounts.service.js";
import { type Ask, sendPage, signInPage, wrongPage } from "./pages.js";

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

/** Le formulaire de connexion, le même pour Kora et pour les applications externes. */
@Injectable()
export class SignInForm {
  constructor(private readonly accounts: AccountsService, private readonly config: AppConfig) {}

  show(response: Response, ask: Ask, mode: string | undefined) {
    sendPage(response, signInPage(ask, { create: mode === "creer" }));
  }

  /** `done` donne l'adresse où repartir, une fois la personne reconnue. */
  async enter(request: Request, response: Response, ask: Ask, done: (userId: number) => Promise<string>) {
    const { mode, name = "", email = "", password = "", otp = "" } = readForm(request);
    const create = mode === "creer";
    const ip = readIp(request, this.config);
    try {
      const userId = create
        ? await this.accounts.signUp(ip, readName(name), email, password)
        : await this.accounts.signIn(ip, email, password, otp);
      response.redirect(303, await done(userId));
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      sendPage(response, signInPage(ask, {
        create, name, email, otp: error.code === "otp", error: error.message, status: error.getStatus(),
      }));
    }
  }
}

function readName(given: string): string {
  const name = given.trim();
  if (!name) throw new Refusal(400, "Il manque : ton nom.");
  if (name.length > 80) throw new Refusal(400, "ton nom : trop long.");
  return name;
}
