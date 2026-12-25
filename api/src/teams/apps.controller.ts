import { Body, Controller, Delete, Get, HttpCode, Post, Put, Query, UseGuards } from "@nestjs/common";
import { Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { App } from "../common/params.js";
import { PackagesService } from "./packages.service.js";
import { RowsService } from "./rows.service.js";
import { PackageDto, SyncRowsDto } from "./teams.dto.js";

/** Les applications Kora : leurs données, et leur copie pour le téléphone. */
@Controller("api/browser/apps")
@UseGuards(SessionGuard)
export class AppsController {
  constructor(private readonly rows: RowsService, private readonly packages: PackagesService) {}

  @Post("sync")
  @HttpCode(200)
  sync(@Me() me: SignedIn, @Body() body: SyncRowsDto) {
    return this.rows.sync(me.userId, body);
  }

  @Get()
  async list(@Me() me: SignedIn) {
    return { apps: await this.packages.list(me.userId) };
  }

  @Get("package")
  get(@Me() me: SignedIn, @Query("app", App) app: string) {
    return this.packages.get(me.userId, app);
  }

  @Put("package")
  async put(@Me() me: SignedIn, @Query("app", App) app: string, @Body() body: PackageDto) {
    await this.packages.put(me.userId, app, body);
    return { ok: true };
  }

  @Delete("package")
  async drop(@Me() me: SignedIn, @Query("app", App) app: string) {
    await this.packages.drop(me.userId, app);
    return { ok: true };
  }
}
