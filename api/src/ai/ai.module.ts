import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { PlansModule } from "../plans/plans.module.js";
import { AiController, UsageController } from "./ai.controller.js";
import { AskService } from "./ask.service.js";
import { AiService, UPSTREAM, type Upstream } from "./ai.service.js";

const upstream: Upstream = (url, init) => fetch(url, init);

@Module({
  imports: [AccountsModule, PlansModule],
  controllers: [AiController, UsageController],
  providers: [AiService, AskService, { provide: UPSTREAM, useValue: upstream }],
  exports: [AiService, AskService],
})
export class AiModule {}
