import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { AppsController } from "./apps.controller.js";
import { NewsService } from "./news.service.js";
import { PackagesService } from "./packages.service.js";
import { RowsService } from "./rows.service.js";
import { TeamsController } from "./teams.controller.js";
import { TeamsService } from "./teams.service.js";

@Module({
  imports: [AccountsModule],
  controllers: [TeamsController, AppsController],
  providers: [TeamsService, RowsService, PackagesService, NewsService],
})
export class TeamsModule {}
