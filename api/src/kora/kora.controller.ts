import { Body, Controller, Get, Header, HttpCode, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { BrowsersService } from "../accounts/browsers.service.js";
import { AdminGuard } from "../accounts/session.guard.js";
import { Needs } from "../accounts/team.js";
import { Limit } from "../common/limit.js";
import { readIp } from "../common/params.js";
import { AppConfig } from "../config/config.js";
import { UsersQuery } from "../console/console.dto.js";
import { DownloadDto } from "./kora.dto.js";
import { KoraService } from "./kora.service.js";

/** Le bouton « Télécharger » de zendaya.tech prévient ici ; le fichier, lui, vient de GitHub. */
@Controller("api/kora")
export class KoraController {
  private readonly byAddress = new Limit(30);
  constructor(private readonly kora: KoraService, private readonly browsers: BrowsersService, private readonly config: AppConfig) {}

  @Post("downloads")
  @HttpCode(200)
  @Header("access-control-allow-origin", "*")
  async download(@Req() request: Request, @Body() body: DownloadDto) {
    const ip = readIp(request, this.config);
    this.byAddress.use(ip);
    // Reconnu seulement si ce navigateur a coché « Rester connecté ».
    const [known] = await this.browsers.known(request, true);
    await this.kora.download(ip, request.headers["user-agent"] ?? "", known?.id ?? null, body);
    return { ok: true };
  }
}

/** La partie « Kora » de la console. */
@Controller("api/admin/kora")
@UseGuards(AdminGuard)
export class KoraConsoleController {
  constructor(private readonly kora: KoraService) {}

  @Get()
  @Needs("kora.voir")
  summary() {
    return this.kora.summary();
  }

  @Get("downloads")
  @Needs("kora.voir")
  downloads(@Query() { q, page }: UsersQuery) {
    return this.kora.downloads(q, page);
  }

  @Get("accounts")
  @Needs("kora.voir")
  accounts(@Query() { q, page }: UsersQuery) {
    return this.kora.accounts(q, page);
  }
}
