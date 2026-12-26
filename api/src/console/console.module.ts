import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { AiModule } from "../ai/ai.module.js";
import { ClientsModule } from "../clients/clients.module.js";
import { HelpModule } from "../help/help.module.js";
import { PlansModule } from "../plans/plans.module.js";
import { PaymentsModule } from "../payments/payments.module.js";
import { ShopModule } from "../shop/shop.module.js";
import { AuditService } from "./audit.service.js";
import { ConsoleAuthController, ConsoleController } from "./console.controller.js";
import { DeskController } from "./desk.controller.js";
import { StatsService } from "./stats.service.js";
import { UsersService } from "./users.service.js";

@Module({
  imports: [AccountsModule, ClientsModule, PlansModule, PaymentsModule, ShopModule, AiModule, HelpModule],
  controllers: [ConsoleAuthController, ConsoleController, DeskController],
  providers: [UsersService, AuditService, StatsService],
})
export class ConsoleModule {}
