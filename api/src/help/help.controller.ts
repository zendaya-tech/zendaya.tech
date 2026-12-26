import { Body, Controller, Get, Header, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { Limit } from "../common/limit.js";
import { Id, readIp } from "../common/params.js";
import { AppConfig } from "../config/config.js";
import { AudienceService } from "./audience.service.js";
import { LeadDto, ReplyDto, TicketDto, VisitDto } from "./help.dto.js";
import { HelpService } from "./help.service.js";

const done = { ok: true };

/** Les demandes d'aide d'un compte. */
@Controller("api/browser/account/tickets")
@UseGuards(SessionGuard)
export class TicketsController {
  private readonly byUser = new Limit(20);
  constructor(private readonly help: HelpService) {}

  @Get()
  async mine(@Me() me: SignedIn) {
    return { tickets: await this.help.mine(me.userId) };
  }

  @Post()
  @HttpCode(200)
  open(@Me() me: SignedIn, @Body() { subject, text }: TicketDto) {
    this.byUser.use(String(me.userId));
    return this.help.open(me.userId, subject, text);
  }

  @Get(":id")
  read(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.help.read(id, me.userId);
  }

  @Post(":id")
  @HttpCode(200)
  answer(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() { text }: ReplyDto) {
    this.byUser.use(String(me.userId));
    return this.help.answer(me.userId, id, text);
  }
}

/** Ce que zendaya.tech envoie, sans compte : des formulaires simples, permis d'un site à l'autre. */
@Controller("api")
export class SiteController {
  private readonly leads = new Limit(5);
  private readonly visits = new Limit(200);
  constructor(private readonly help: HelpService, private readonly audience: AudienceService, private readonly config: AppConfig) {}

  @Post("leads")
  @HttpCode(200)
  @Header("access-control-allow-origin", "*")
  async lead(@Req() request: Request, @Body() body: LeadDto) {
    this.leads.use(readIp(request, this.config));
    await this.help.lead(body);
    return done;
  }

  @Post("visits")
  @HttpCode(200)
  @Header("access-control-allow-origin", "*")
  async visit(@Req() request: Request, @Body() { path, source }: VisitDto) {
    const ip = readIp(request, this.config);
    this.visits.use(ip);
    await this.audience.visit(ip, request.headers["user-agent"] ?? "", path, source);
    return done;
  }
}
