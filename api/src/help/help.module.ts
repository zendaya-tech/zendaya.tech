import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { MailModule } from "../mail/mail.module.js";
import { NoticesModule } from "../notices/notices.module.js";
import { AudienceService } from "./audience.service.js";
import { SiteController, TicketsController } from "./help.controller.js";
import { HelpService } from "./help.service.js";

/** L'aide, les projets et l'audience : ce qui relie l'équipe au public. */
@Module({
  imports: [AccountsModule, MailModule, NoticesModule],
  controllers: [TicketsController, SiteController],
  providers: [HelpService, AudienceService],
  exports: [HelpService, AudienceService],
})
export class HelpModule {}
