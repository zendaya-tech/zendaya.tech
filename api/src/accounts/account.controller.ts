import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ClientsService } from "../clients/clients.service.js";
import { Id, Slug } from "../common/params.js";
import { PlansService } from "../plans/plans.service.js";
import { AvatarDto, BioDto, ChangeEmailDto, LongIdDto, ChangePasswordDto, NewKeyDto, OtpDto, PasswordDto, PhoneDto, RenameDto } from "./accounts.dto.js";
import { AccountsService, profile } from "./accounts.service.js";
import { BrowsersService } from "./browsers.service.js";
import { PasskeysService } from "./passkeys.service.js";
import { ExportService } from "./export.service.js";
import { MailLinksService } from "./mail-links.service.js";
import { Me, SessionGuard, type SignedIn } from "./session.guard.js";
import { SessionsService } from "./sessions.service.js";
import { TwoFactorService } from "./two-factor.service.js";

const done = { ok: true };

/** Mon compte : profil, sécurité, appareils, applications autorisées, abonnement. */
@Controller("api/browser/account")
@UseGuards(SessionGuard)
export class AccountController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly sessions: SessionsService,
    private readonly twoFactor: TwoFactorService,
    private readonly clients: ClientsService,
    private readonly plans: PlansService,
    private readonly links: MailLinksService,
    private readonly exports: ExportService,
    private readonly browsers: BrowsersService,
    private readonly passkeys: PasskeysService,
  ) {}

  @Get()
  async show(@Me() me: SignedIn) {
    return profile(await this.accounts.user(me.userId));
  }

  @Patch()
  rename(@Me() me: SignedIn, @Body() { name }: RenameDto) {
    return this.accounts.rename(me.userId, name);
  }

  @Put("bio")
  setBio(@Me() me: SignedIn, @Body() { bio }: BioDto) {
    return this.accounts.setBio(me.userId, bio);
  }

  @Put("phone")
  setPhone(@Me() me: SignedIn, @Body() { phone }: PhoneDto) {
    return this.accounts.setPhone(me.userId, phone);
  }

  @Put("avatar")
  setAvatar(@Me() me: SignedIn, @Body() { picture }: AvatarDto) {
    return this.accounts.setAvatar(me.userId, picture);
  }

  /** Un lien part à la nouvelle adresse ; rien ne change avant qu'il soit ouvert. */
  @Post("email")
  @HttpCode(200)
  async changeEmail(@Me() me: SignedIn, @Body() { email, password }: ChangeEmailDto) {
    await this.links.changeEmail(me.userId, email, password);
    return done;
  }

  /** Renvoie le lien qui vérifie l'adresse actuelle. */
  @Post("email/verify")
  @HttpCode(200)
  async verifyEmail(@Me() me: SignedIn) {
    await this.links.verify(me.userId);
    return done;
  }

  /** Tout ce que Zendaya sait de moi, en JSON. */
  @Get("export")
  export(@Me() me: SignedIn) {
    return this.exports.of(me.userId);
  }

  @Post("password")
  @HttpCode(200)
  async changePassword(@Me() me: SignedIn, @Body() body: ChangePasswordDto) {
    await this.accounts.changePassword(me, body.old, body.new);
    return done;
  }

  @Post("delete")
  @HttpCode(200)
  async remove(@Me() me: SignedIn, @Body() { password }: PasswordDto) {
    await this.accounts.remove(me.userId, password);
    return done;
  }

  // --- Appareils ---

  @Get("sessions")
  async devices(@Me() me: SignedIn) {
    return { sessions: await this.sessions.devices(me) };
  }

  /** Tous les autres appareils ; celui qui demande reste connecté. */
  @Delete("sessions")
  async disconnectOthers(@Me() me: SignedIn) {
    await this.sessions.leaveOthers(me);
    return done;
  }

  @Delete("sessions/:id")
  async disconnect(@Me() me: SignedIn, @Param("id", Id) id: number) {
    await this.sessions.leave(me.userId, id);
    return done;
  }

  // --- Navigateurs qui se souviennent de moi ---

  @Get("browsers")
  async rememberedBy(@Me() me: SignedIn) {
    return { browsers: await this.browsers.of(me.userId) };
  }

  @Delete("browsers")
  async forgetBrowsers(@Me() me: SignedIn) {
    await this.browsers.forgetAll(me.userId);
    return done;
  }

  // --- Clés d'accès ---

  @Get("passkeys")
  async listPasskeys(@Me() me: SignedIn) {
    return { passkeys: await this.passkeys.of(me.userId) };
  }

  @Post("passkeys/options")
  @HttpCode(200)
  startPasskey(@Me() me: SignedIn, @Body() { password }: PasswordDto) {
    return this.passkeys.start(me.userId, password);
  }

  @Post("passkeys")
  @HttpCode(200)
  async addPasskey(@Me() me: SignedIn, @Body() { name, answer }: NewKeyDto) {
    return { passkeys: await this.passkeys.add(me.userId, name, answer) };
  }

  @Post("passkeys/remove")
  @HttpCode(200)
  async removePasskey(@Me() me: SignedIn, @Body() { id }: LongIdDto) {
    await this.passkeys.remove(me.userId, id);
    return done;
  }

  // --- Double authentification ---

  @Post("two-factor")
  @HttpCode(200)
  startTwoFactor(@Me() me: SignedIn) {
    return this.twoFactor.start(me.userId);
  }

  @Post("two-factor/confirm")
  @HttpCode(200)
  confirmTwoFactor(@Me() me: SignedIn, @Body() { code }: OtpDto) {
    return this.twoFactor.confirm(me.userId, code);
  }

  @Post("two-factor/stop")
  @HttpCode(200)
  async stopTwoFactor(@Me() me: SignedIn, @Body() { password }: PasswordDto) {
    await this.accounts.stopTwoFactor(me.userId, password);
    return done;
  }

  // --- Applications externes et abonnement ---

  @Get("apps")
  async apps(@Me() me: SignedIn) {
    return { apps: await this.clients.granted(me.userId) };
  }

  @Delete("apps/:id")
  async revoke(@Me() me: SignedIn, @Param("id", Slug) id: string) {
    await this.clients.revoke(me.userId, id);
    return done;
  }

  @Get("subscription")
  subscription(@Me() me: SignedIn) {
    return this.plans.offered(me.userId);
  }
}
