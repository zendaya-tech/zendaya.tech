import { Module } from "@nestjs/common";
import { AppConfig } from "../config/config.js";
import { CinetPay, TILL } from "./till.js";

@Module({
  providers: [{
    provide: TILL, inject: [AppConfig],
    useFactory: ({ cinetpay }: AppConfig) => (cinetpay ? new CinetPay(cinetpay.key, cinetpay.site) : null),
  }],
  exports: [TILL],
})
export class TillModule {}
