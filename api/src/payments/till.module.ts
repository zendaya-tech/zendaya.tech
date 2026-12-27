import { Module } from "@nestjs/common";
import { AppConfig } from "../config/config.js";
import { CashService } from "./cash.service.js";
import { CinetPay, TILL } from "./till.js";

@Module({
  providers: [
    CashService,
    { provide: TILL, inject: [AppConfig], useFactory: ({ cinetpay }: AppConfig) => (cinetpay ? new CinetPay(cinetpay) : null) },
  ],
  exports: [CashService],
})
export class TillModule {}
