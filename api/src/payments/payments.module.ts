import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { MailModule } from "../mail/mail.module.js";
import { PlansModule } from "../plans/plans.module.js";
import { NoticesModule } from "../notices/notices.module.js";
import { SalesModule } from "../store/sales.module.js";
import { ShopModule } from "../shop/shop.module.js";
import { MyPaymentsController, PaymentsController } from "./payments.controller.js";
import { PaymentsService } from "./payments.service.js";
import { RemindersService } from "./reminders.service.js";
import { TillModule } from "./till.module.js";

@Module({
  imports: [AccountsModule, MailModule, PlansModule, NoticesModule, ShopModule, SalesModule, TillModule],
  controllers: [MyPaymentsController, PaymentsController],
  providers: [PaymentsService, RemindersService],
  exports: [PaymentsService, TillModule],
})
export class PaymentsModule {}
