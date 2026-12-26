import { Controller, Get, Headers, HttpCode, Post, Req, Res, UseFilters } from "@nestjs/common";
import type { Request, Response } from "express";
import { AccountsService } from "../accounts/accounts.service.js";
import type { Ask } from "../accounts/pages.js";
import { SessionsService } from "../accounts/sessions.service.js";
import { PageFilter, readForm, SignInForm } from "../accounts/sign-in-form.js";
import { ClientsService, SCOPES } from "../clients/clients.service.js";
import { fieldsOf } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { OAuthErrorsFilter } from "./oauth-errors.filter.js";

const FIELDS = ["response_type", "client_id", "redirect_uri", "scope", "state", "code_challenge", "code_challenge_method"] as const;
type Fields = Record<(typeof FIELDS)[number], string>;

const scopesOf = (text: string) => [...new Set(text.split(" ").filter(Boolean))];

/**
 * « Se connecter avec Zendaya », pour les applications externes.
 *
 * OAuth 2 avec code et PKCE obligatoire, sans secret d'application. Le jeton
 * rendu n'ouvre que `userinfo`, et seulement ce qui a été accordé : il ne peut
 * ni changer le compte, ni lire ce que Kora synchronise.
 */
@Controller("api/oauth")
export class OAuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
    private readonly sessions: SessionsService,
    private readonly clients: ClientsService,
    private readonly form: SignInForm,
  ) {}

  private async asks(given: Record<string, string>): Promise<{ ask: Ask; fields: Fields; scopes: string[]; device: string }> {
    const fields = Object.fromEntries(FIELDS.map((name) => [name, given[name] ?? ""])) as Fields;
    const scopes = scopesOf(fields.scope);
    const client = await this.clients.asking(fields.client_id, fields.redirect_uri, scopes);
    if (fields.response_type !== "code" || fields.code_challenge_method !== "S256" || scopes.length === 0
      || !/^[\w-]{43}$/.test(fields.code_challenge) || !/^[\x21-\x7e]{8,500}$/.test(fields.state))
      throw new Refusal(400, `La demande de ${client.name} est incomplète. Recommencez depuis l'application.`);
    const ask = {
      action: "/api/oauth/authorize", fields, app: { name: client.name, about: "", logo: client.logo },
      outside: { rights: scopes.map((one) => SCOPES[one]!), site: new URL(fields.redirect_uri).host, returns: new URL(fields.redirect_uri).origin },
    };
    return { ask, fields, scopes, device: client.name };
  }

  @Get("authorize")
  @UseFilters(PageFilter)
  async show(@Req() request: Request, @Res() response: Response) {
    const query = fieldsOf(request.query);
    const { ask } = await this.asks(query);
    await this.form.show(request, response, ask, query.screen ?? query.mode);
  }

  @Post("authorize")
  @UseFilters(PageFilter)
  async enter(@Req() request: Request, @Res() response: Response) {
    const { ask, fields, scopes, device } = await this.asks(readForm(request));
    const [clientId, redirect] = [fields.client_id, fields.redirect_uri];
    const refused = new URL(redirect);
    refused.searchParams.set("error", "access_denied");
    refused.searchParams.set("state", fields.state);
    await this.form.enter(request, response, ask, async (userId, strong) => {
      const code = await this.prisma.$transaction(async (db) => {
        await this.clients.grant(userId, clientId, scopes, db);
        return this.sessions.code(userId, fields.code_challenge, device, strong, { clientId, redirect, scopes }, db);
      });
      const back = new URL(redirect);
      back.searchParams.set("code", code);
      back.searchParams.set("state", fields.state);
      return back.href;
    }, refused.href);
  }

  @Post("token")
  @HttpCode(200)
  @UseFilters(OAuthErrorsFilter)
  async token(@Req() request: Request) {
    const { client_id = "", grant_type, refresh_token = "", code = "", code_verifier = "", redirect_uri = "" } = readForm(request);
    const client = await this.prisma.client.findUnique({ where: { id: client_id } });
    if (!client || client.disabledAt) throw new Refusal(400, "Cette application n'est pas déclarée, ou elle est désactivée.", "invalid_client");
    if (grant_type !== "authorization_code" && grant_type !== "refresh_token")
      throw new Refusal(400, "authorization_code ou refresh_token.", "unsupported_grant_type");
    const made = grant_type === "refresh_token"
      ? await this.sessions.refresh(refresh_token, client.id)
      : await this.sessions.exchange(code, code_verifier, client.id, redirect_uri);
    return { access_token: made.access, token_type: "Bearer", expires_in: made.expires_in, refresh_token: made.refresh };
  }

  @Get("userinfo")
  async userinfo(@Headers("authorization") authorization: string | undefined) {
    const { userId, clientId, scopes } = await this.sessions.bearer(authorization);
    if (clientId === null) throw new Refusal(403, "Ce jeton n'est pas celui d'une application.");
    const [user, client] = [await this.accounts.user(userId), await this.clients.get(clientId)];
    // Un droit retiré à l'application ne vaut plus, même pour un ancien jeton.
    const may = (one: string) => scopes.includes(one) && client.scopes.includes(one);
    return {
      sub: String(user.id),
      ...(may("profile") ? { name: user.name, picture: user.avatar } : {}),
      // Vérifiée : la personne a ouvert un lien reçu à cette adresse.
      ...(may("email") ? { email: user.email, email_verified: user.emailVerifiedAt !== null } : {}),
    };
  }
}
