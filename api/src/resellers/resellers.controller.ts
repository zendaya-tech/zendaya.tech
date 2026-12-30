import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { AccountsService } from "../accounts/accounts.service.js";
import { AdminGuard, Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { may, Needs } from "../accounts/team.js";
import { Limit } from "../common/limit.js";
import { Id, readIp } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { AuditService } from "../console/audit.service.js";
import { ApplyDto, DecideDto, PayoutDto, SettlePayoutDto } from "./resellers.dto.js";
import { ResellersService } from "./resellers.service.js";

const done = { ok: true };
const STATES = { valide: "Revendeur accepté", refuse: "Revendeur refusé", suspendu: "Revendeur suspendu" } as const;

/** zendaya.tech demande si un code vaut quelque chose, avant de montrer la réduction. */
@Controller("api/store/resellers")
export class ResellerCodeController {
  private readonly tries = new Limit(40);
  constructor(private readonly resellers: ResellersService, private readonly config: AppConfig) {}

  @Get(":code")
  @Header("access-control-allow-origin", "*")
  async check(@Req() request: Request, @Param("code") code: string) {
    this.tries.use(readIp(request, this.config));
    return { valid: /^[A-Z0-9]{4,12}$/.test(code) && await this.resellers.exists(code) };
  }
}

@Controller("api/browser/account/reseller")
@UseGuards(SessionGuard)
export class MyResaleController {
  private readonly sent = new Limit(5);
  constructor(private readonly resellers: ResellersService) {}

  @Get()
  mine(@Me() me: SignedIn) {
    return this.resellers.mine(me.userId);
  }

  @Post()
  @HttpCode(200)
  apply(@Me() me: SignedIn, @Body() body: ApplyDto) {
    this.sent.use(String(me.userId));
    return this.resellers.apply(me.userId, body);
  }

  @Post("payouts")
  @HttpCode(200)
  ask(@Me() me: SignedIn, @Body() body: PayoutDto) {
    return this.resellers.ask(me.userId, body);
  }
}

/** Les demandes, les revendeurs et leurs retraits, dans la console. */
@Controller("api/admin/resellers")
@UseGuards(AdminGuard)
export class ResellersDeskController {
  constructor(private readonly resellers: ResellersService, private readonly accounts: AccountsService, private readonly audit: AuditService) {}

  @Get()
  @Needs("equipe")
  async all(@Me() me: SignedIn) {
    const rights = await this.accounts.rights(me.userId);
    const [papers, money] = [may(rights, "revendeurs.verifier"), may(rights, "revendeurs.payer")];
    if (!papers && !money) throw new Refusal(403, "Vous n'avez pas la permission d'ouvrir cette partie de la console.", "role");
    return this.resellers.all(papers, money);
  }

  /** Regarder une pièce d'identité laisse une trace. */
  @Get(":id/documents/:kind")
  @Needs("revendeurs.verifier")
  @Header("cache-control", "no-store")
  paper(@Me() me: SignedIn, @Param("id", Id) id: number, @Param("kind") kind: string) {
    return this.audit.record(me.userId, async (db, note) => {
      const { name, ...paper } = await this.resellers.paper(id, kind, db);
      await note("Pièce d'identité regardée", name, kind);
      return paper;
    });
  }

  @Put(":id")
  @Needs("revendeurs.verifier")
  async decide(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: DecideDto) {
    if (id === me.userId) throw new Refusal(409, "C'est votre propre demande : quelqu'un d'autre de l'équipe doit la vérifier.");
    await this.audit.record(me.userId, async (db, note) => {
      await note(STATES[body.state], await this.resellers.decide(id, body, db), body.note);
    });
    await this.resellers.tellDecision(id);
    return done;
  }

  @Put("payouts/:id")
  @Needs("revendeurs.payer")
  async settle(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: SettlePayoutDto) {
    const { userId, amount } = await this.audit.record(me.userId, async (db, note) => {
      const payout = await this.resellers.settle(id, body, db);
      if (payout.userId === me.userId) throw new Refusal(409, "C'est votre propre retrait : quelqu'un d'autre de l'équipe doit s'en occuper.");
      await note(body.state === "paye" ? "Commission payée" : "Retrait refusé", payout.name, `${payout.amount} FCFA${body.note ? `, ${body.note}` : ""}`);
      return payout;
    });
    this.resellers.tellPayout(userId, amount, body);
    return done;
  }
}
