import { Module } from "@nestjs/common";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { AiModule } from "./ai/ai.module.js";
import { AccountsModule } from "./accounts/accounts.module.js";
import { ErrorsFilter } from "./common/errors.filter.js";
import { RequestPipe } from "./common/validation.js";
import { ConfigModule } from "./config/config.module.js";
import { ConsoleModule } from "./console/console.module.js";
import { HealthController } from "./health/health.controller.js";
import { HelpModule } from "./help/help.module.js";
import { KoraModule } from "./kora/kora.module.js";
import { OAuthModule } from "./oauth/oauth.module.js";
import { PaymentsModule } from "./payments/payments.module.js";
import { PhoneController } from "./phone/phone.controller.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { ShopModule } from "./shop/shop.module.js";
import { SiteModule } from "./site/site.module.js";
import { StoreModule } from "./store/store.module.js";
import { SyncModule } from "./sync/sync.module.js";
import { TeamsModule } from "./teams/teams.module.js";

@Module({
  imports: [ConfigModule, PrismaModule, AccountsModule, OAuthModule, ConsoleModule, SyncModule, TeamsModule, ShopModule, PaymentsModule, AiModule, HelpModule, KoraModule, SiteModule, StoreModule],
  controllers: [HealthController, PhoneController],
  providers: [{ provide: APP_FILTER, useClass: ErrorsFilter }, { provide: APP_PIPE, useClass: RequestPipe }],
})
export class AppModule {}
