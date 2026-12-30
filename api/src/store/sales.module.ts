import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { MailModule } from "../mail/mail.module.js";
import { NoticesModule } from "../notices/notices.module.js";
import { TillModule } from "../payments/till.module.js";
import { MyResaleController, ResellerCodeController } from "../resellers/resellers.controller.js";
import { ResellersService } from "../resellers/resellers.service.js";
import { FilesService } from "./files.service.js";
import { SalesService } from "./sales.service.js";
import { MySalesController, StoreController } from "./store.controller.js";
import { StoreService } from "./store.service.js";

/** Vendre. Ce que l'équipe en fait est dans StoreModule, qui a besoin du journal de la console. */
@Module({
  imports: [AccountsModule, MailModule, NoticesModule, TillModule],
  controllers: [StoreController, MySalesController, MyResaleController, ResellerCodeController],
  providers: [StoreService, FilesService, SalesService, ResellersService],
  exports: [StoreService, FilesService, SalesService, ResellersService],
})
export class SalesModule {}
