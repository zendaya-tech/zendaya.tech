import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { MailModule } from "../mail/mail.module.js";
import { NoticesModule } from "../notices/notices.module.js";
import { TillModule } from "../payments/till.module.js";
import { FilesService } from "./files.service.js";
import { SalesService } from "./sales.service.js";
import { MySalesController, StoreController } from "./store.controller.js";
import { StoreService } from "./store.service.js";

/** Vendre. Ce que l'équipe en fait est dans StoreModule, qui a besoin du journal de la console. */
@Module({
  imports: [AccountsModule, MailModule, NoticesModule, TillModule],
  controllers: [StoreController, MySalesController],
  providers: [StoreService, FilesService, SalesService],
  exports: [StoreService, FilesService, SalesService],
})
export class SalesModule {}
