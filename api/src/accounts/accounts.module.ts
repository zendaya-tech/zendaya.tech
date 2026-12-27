import { Module } from "@nestjs/common";
import { ClientsModule } from "../clients/clients.module.js";
import { PlansModule } from "../plans/plans.module.js";
import { MailModule } from "../mail/mail.module.js";
import { NoticesModule } from "../notices/notices.module.js";
import { NoticesController } from "./notices.controller.js";
import { AccountController } from "./account.controller.js";
import { AccountsService } from "./accounts.service.js";
import { AuthController } from "./auth.controller.js";
import { BrowsersService } from "./browsers.service.js";
import { PasskeysService } from "./passkeys.service.js";
import { ExportService } from "./export.service.js";
import { MailLinksService } from "./mail-links.service.js";
import { PerksController } from "./perks.controller.js";
import { SessionsService } from "./sessions.service.js";
import { SignInForm } from "./sign-in-form.js";
import { TwoFactorService } from "./two-factor.service.js";

@Module({
  imports: [ClientsModule, MailModule, NoticesModule, PlansModule],
  controllers: [AuthController, AccountController, PerksController, NoticesController],
  providers: [AccountsService, SessionsService, TwoFactorService, SignInForm, MailLinksService, ExportService, BrowsersService, PasskeysService],
  exports: [AccountsService, BrowsersService, SessionsService, SignInForm, PasskeysService],
})
export class AccountsModule {}
