import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { AdminGuard, Me, type SignedIn } from "../accounts/session.guard.js";
import { Id, Slug } from "../common/params.js";
import { MailService } from "../mail/mail.service.js";
import { NoticesService } from "../notices/notices.service.js";
import { CashService } from "../payments/cash.service.js";
import { SiteService } from "../site/site.service.js";
import { AuditService } from "./audit.service.js";
import { MailServerDto, NewsDto, NoticeDto, PayKeysDto, PayRoutesDto } from "./console.dto.js";

const done = { ok: true };

/**
 * Les moyens de paiement, le service d'e-mails, les messages à tous et la
 * bande d'actualités du site.
 * Sans `@Needs` : réservé à l'administrateur. Le journal dit qu'une clé a
 * changé, jamais laquelle.
 */
@Controller("api/admin")
@UseGuards(AdminGuard)
export class SettingsController {
  constructor(
    private readonly cash: CashService, private readonly mail: MailService, private readonly notices: NoticesService,
    private readonly accounts: AccountsService, private readonly audit: AuditService,
    private readonly site: SiteService,
  ) {}

  // --- Paiement ---

  @Get("pay")
  pay() {
    return this.cash.console();
  }

  @Put("pay")
  routes(@Me() me: SignedIn, @Body() body: PayRoutesDto) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.cash.setRoutes(body, db);
      await note("Moyens de paiement réglés", Object.entries(body).filter(([, one]) => one !== undefined).map(([method, one]) => `${method} : ${one ?? "fermé"}`).join(", "));
      return done;
    });
  }

  @Put("pay/providers/:id")
  keys(@Me() me: SignedIn, @Param("id", Slug) id: string, @Body() { keys, test }: PayKeysDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.cash.setKeys(id, keys, test, db);
      await note("Clés de paiement enregistrées", made.name, made.test ? "compte d'essai" : "compte réel");
      return done;
    });
  }

  @Delete("pay/providers/:id")
  forget(@Me() me: SignedIn, @Param("id", Slug) id: string) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.cash.forget(id, db);
      await note("Clés de paiement effacées", id);
      return done;
    });
  }

  @Post("pay/providers/:id/try")
  @HttpCode(200)
  async tryKeys(@Param("id", Slug) id: string) {
    await this.cash.probe(id);
    return done;
  }

  // --- E-mails ---

  @Get("mail")
  mailState() {
    return this.mail.console();
  }

  @Put("mail")
  async setMail(@Me() me: SignedIn, @Body() body: MailServerDto) {
    await this.audit.record(me.userId, async (db, note) => {
      await this.mail.set(body, db);
      await note("Service d'e-mails enregistré", body.host, body.from);
    });
    await this.mail.reload();
    return done;
  }

  @Delete("mail")
  async forgetMail(@Me() me: SignedIn) {
    await this.audit.record(me.userId, async (db, note) => {
      await this.mail.forget(db);
      await note("Service d'e-mails effacé", "");
    });
    await this.mail.reload();
    return done;
  }

  @Post("mail/try")
  @HttpCode(200)
  async tryMail(@Me() me: SignedIn) {
    const { email } = await this.accounts.user(me.userId);
    await this.mail.probe(email);
    return { to: email };
  }

  // --- Messages à tous les comptes ---

  @Get("notices")
  sent() {
    return this.notices.sent();
  }

  @Post("notices")
  @HttpCode(200)
  send(@Me() me: SignedIn, @Body() { title, text, path }: NoticeDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.notices.send(title, text, path, db);
      await note("Message envoyé à tous", title);
      return made;
    });
  }

  @Delete("notices/:id")
  withdraw(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.audit.record(me.userId, async (db, note) => {
      await note("Message retiré", await this.notices.withdraw(id, db));
      return done;
    });
  }

  // --- La bande de zendaya.tech ---

  @Get("news")
  news() {
    return this.site.all();
  }

  @Post("news")
  @HttpCode(200)
  addNews(@Me() me: SignedIn, @Body() body: NewsDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.site.add(body, db);
      await note("Actualité ajoutée", body.text);
      return made;
    });
  }

  @Put("news/:id")
  editNews(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: NewsDto) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.site.edit(id, body, db);
      await note("Actualité modifiée", body.text);
      return done;
    });
  }

  @Delete("news/:id")
  removeNews(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.audit.record(me.userId, async (db, note) => {
      await note("Actualité retirée", await this.site.remove(id, db));
      return done;
    });
  }
}
