import { Body, Controller, Get, HttpCode, Options, Post, Req, Res, UseFilters, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { fieldsOf, readIp } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { MailService } from "../mail/mail.service.js";
import { deviceOf, EmailDto, KeyDto, LinkDto, OpenedDto, RefreshDto, ResetDto, SignInDto, SignUpDto, TicketDto, TokenDto } from "./accounts.dto.js";
import { AccountsService } from "./accounts.service.js";
import { BrowsersService } from "./browsers.service.js";
import { PasskeysService } from "./passkeys.service.js";
import { MailLinksService } from "./mail-links.service.js";
import { type Ask, donePage, sendPage } from "./pages.js";
import { Me, SessionGuard, type SignedIn } from "./session.guard.js";
import { SessionsService } from "./sessions.service.js";
import { browserName, PageFilter, readForm, SignInForm } from "./sign-in-form.js";

/** Ce que Kora demande en ouvrant la page de connexion (PKCE). */
function koraAsks(given: Record<string, string>): Ask & { fields: { challenge: string; state: string; device: string } } {
  const { challenge = "", state = "" } = given;
  if (!/^[\w-]{43}$/.test(challenge) || !/^[\w-]{20,100}$/.test(state))
    throw new Refusal(400, "Cette adresse est incomplète. Recommencez depuis Kora.");
  const device = deviceOf(given.device, "un PC");
  return { action: "/api/browser/auth/authorize", fields: { challenge, state, device }, app: { name: "Kora", about: `sur ${device}` } };
}

@Controller("api/browser/auth")
export class AuthController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly sessions: SessionsService,
    private readonly form: SignInForm,
    private readonly links: MailLinksService,
    private readonly browsers: BrowsersService,
    private readonly passkeys: PasskeysService,
    private readonly config: AppConfig,
    private readonly mail: MailService,
  ) {}

  // --- Kora : une page, puis un code, puis des jetons ---

  @Get("authorize")
  @UseFilters(PageFilter)
  show(@Req() request: Request, @Res() response: Response) {
    const query = fieldsOf(request.query);
    return this.form.show(request, response, koraAsks(query), query.screen ?? query.mode);
  }

  @Post("authorize")
  @UseFilters(PageFilter)
  async enter(@Req() request: Request, @Res() response: Response) {
    const ask = koraAsks(readForm(request));
    const { challenge, state, device } = ask.fields;
    await this.form.enter(request, response, ask, async (userId, strong) => {
      const code = await this.sessions.code(userId, challenge, device, strong);
      return `/api/browser/auth/done?${new URLSearchParams({ code, state })}`;
    });
  }

  @Get("done")
  done(@Res() response: Response) {
    sendPage(response, donePage());
  }

  @Post("token")
  @HttpCode(200)
  token(@Body() { code, verifier }: TokenDto) {
    return this.sessions.exchange(code, verifier);
  }

  // --- Le tableau de bord est à nous : il ouvre une session directement ---

  @Post("sign-in")
  @HttpCode(200)
  async signIn(@Req() request: Request, @Body() body: SignInDto) {
    const { userId, strong } = await this.accounts.signIn(
      readIp(request, this.config), body.email, body.password, body.otp, (id) => this.browsers.isTrusted(body.trust, id),
    );
    const trust = body.remember && strong ? await this.browsers.trust(userId, body.device) : undefined;
    return { ...await this.sessions.open(userId, body.device, strong), ...(trust ? { trust } : {}) };
  }

  /** Une question que l'appareil signe avec sa clé d'accès. */
  @Post("passkey/options")
  @HttpCode(200)
  passkeyOptions() {
    return this.passkeys.challenge();
  }

  @Post("passkey")
  @HttpCode(200)
  async passkey(@Req() request: Request, @Body() body: KeyDto) {
    return this.sessions.open(await this.passkeys.enter(readIp(request, this.config), body.answer), body.device, true);
  }

  @Post("sign-up")
  @HttpCode(200)
  async signUp(@Req() request: Request, @Body() body: SignUpDto) {
    const userId = await this.accounts.signUp(readIp(request, this.config), body.name, body.email, body.password, body.referral);
    this.links.welcome(userId);
    return this.sessions.open(userId, body.device);
  }

  // --- Plusieurs comptes sur le même appareil ---

  /** Un jeton ne dit que son propre compte : le tableau de bord peut demander sans session. */
  @Post("accounts")
  @HttpCode(200)
  async opened(@Body() { refresh }: OpenedDto) {
    return { accounts: await this.sessions.owners(refresh) };
  }

  @Post("close")
  @HttpCode(200)
  async close(@Body() { refresh }: OpenedDto) {
    await this.sessions.close(refresh);
    return { ok: true };
  }

  @Post("ticket")
  @HttpCode(200)
  @UseGuards(SessionGuard)
  ticket(@Me() me: SignedIn) {
    return { ticket: this.browsers.ticket(me) };
  }

  /** Le seul appel que le navigateur fait lui-même depuis le tableau de bord : lui seul peut recevoir notre cookie. */
  @Options("keep")
  @HttpCode(204)
  mayKeep(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    this.fromDashboard(request, response);
    response.set({ "access-control-allow-headers": "content-type", "access-control-max-age": "600" });
  }

  @Post("keep")
  @HttpCode(200)
  async keep(@Req() request: Request, @Res({ passthrough: true }) response: Response, @Body() { ticket }: TicketDto) {
    this.fromDashboard(request, response);
    await this.browsers.redeem(request, response, ticket, browserName(request.headers["user-agent"]));
    return { ok: true };
  }

  private fromDashboard(request: Request, response: Response) {
    const home = new URL(this.config.dashboard).origin;
    if (request.headers.origin !== home) throw new Refusal(403, "Réservé au tableau de bord.");
    response.set({ "access-control-allow-origin": home, "access-control-allow-credentials": "true", vary: "origin" });
  }

  // --- Les liens reçus par e-mail ---

  /** Ce qui est ouvert sur ce serveur : la page n'affiche pas un lien qui ne mènerait à rien. */
  @Get("options")
  options() {
    return { mail: this.mail.open };
  }

  /** Répond la même chose que l'adresse existe ou non. */
  @Post("forgot")
  @HttpCode(200)
  forgot(@Req() request: Request, @Body() { email }: EmailDto) {
    this.links.forgot(readIp(request, this.config), email);
    return { ok: true };
  }

  @Post("reset")
  @HttpCode(200)
  async reset(@Req() request: Request, @Body() { token, password }: ResetDto) {
    await this.links.reset(readIp(request, this.config), token, password);
    return { ok: true };
  }

  @Post("confirm-email")
  @HttpCode(200)
  confirmEmail(@Req() request: Request, @Body() { token }: LinkDto) {
    return this.links.confirm(readIp(request, this.config), token);
  }

  // --- Pour tous ---

  @Post("refresh")
  @HttpCode(200)
  refresh(@Body() { refresh }: RefreshDto) {
    return this.sessions.refresh(refresh);
  }

  @Post("logout")
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async logout(@Me() me: SignedIn) {
    await this.sessions.leave(me.userId, me.id);
    return { ok: true };
  }
}
