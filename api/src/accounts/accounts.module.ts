import { Module } from "@nestjs/common";
import { ClientsModule } from "../clients/clients.module.js";
import { PlansModule } from "../plans/plans.module.js";
import { MailModule } from "../mail/mail.module.js";
import { AccountController } from "./account.controller.js";
import { AccountsService } from "./accounts.service.js";
import { AuthController } from "./auth.controller.js";
import { ExportService } from "./export.service.js";
import { MailLinksService } from "./mail-links.service.js";
import { SessionsService } from "./sessions.service.js";
import { SignInForm } from "./sign-in-form.js";
import { TwoFactorService } from "./two-factor.service.js";

@Module({
  imports: [ClientsModule, MailModule, PlansModule],
  controllers: [AuthController, AccountController],
  providers: [AccountsService, SessionsService, TwoFactorService, SignInForm, MailLinksService, ExportService],
  exports: [AccountsService, SessionsService, SignInForm],
})
export class AccountsModule {}
