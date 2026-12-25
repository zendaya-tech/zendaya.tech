import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { ClientsModule } from "../clients/clients.module.js";
import { PlansModule } from "../plans/plans.module.js";
import { PaymentsModule } from "../payments/payments.module.js";
import { ShopModule } from "../shop/shop.module.js";
import { AuditService } from "./audit.service.js";
import { ConsoleAuthController, ConsoleController } from "./console.controller.js";
import { UsersService } from "./users.service.js";

@Module({
  imports: [AccountsModule, ClientsModule, PlansModule, PaymentsModule, ShopModule],
  controllers: [ConsoleAuthController, ConsoleController],
  providers: [UsersService, AuditService],
})
export class ConsoleModule {}
