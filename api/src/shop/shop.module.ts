import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { TillModule } from "../payments/till.module.js";
import { HouseService } from "./house.service.js";
import { ShopController } from "./shop.controller.js";
import { ShopService } from "./shop.service.js";

@Module({
  imports: [AccountsModule, TillModule],
  controllers: [ShopController],
  providers: [ShopService, HouseService],
  exports: [ShopService],
})
export class ShopModule {}
