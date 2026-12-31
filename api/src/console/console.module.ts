import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { AiModule } from "../ai/ai.module.js";
import { ClientsModule } from "../clients/clients.module.js";
import { HelpModule } from "../help/help.module.js";
import { PlansModule } from "../plans/plans.module.js";
import { PaymentsModule } from "../payments/payments.module.js";
import { ShopModule } from "../shop/shop.module.js";
import { NoticesModule } from "../notices/notices.module.js";
import { MailModule } from "../mail/mail.module.js";
import { SiteModule } from "../site/site.module.js";
import { AuditService } from "./audit.service.js";
import { ConsoleAuthController, ConsoleController } from "./console.controller.js";
import { DeskController } from "./desk.controller.js";
import { FiguresController } from "./figures.controller.js";
import { FiguresService } from "./figures.service.js";
import { SettingsController } from "./settings.controller.js";
import { StatsService } from "./stats.service.js";
import { TeamController } from "./team.controller.js";
import { TeamService } from "./team.service.js";
import { UsersService } from "./users.service.js";

@Module({
  imports: [AccountsModule, ClientsModule, PlansModule, PaymentsModule, ShopModule, AiModule, HelpModule, NoticesModule, MailModule, SiteModule],
  controllers: [ConsoleAuthController, ConsoleController, DeskController, FiguresController, SettingsController, TeamController],
  providers: [UsersService, AuditService, StatsService, FiguresService, TeamService],
  exports: [AuditService],
})
export class ConsoleModule {}
