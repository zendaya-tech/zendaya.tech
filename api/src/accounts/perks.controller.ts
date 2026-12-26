import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { Id } from "../common/params.js";
import { AppConfig } from "../config/config.js";
import { PerksService } from "../plans/perks.service.js";
import { PlansService } from "../plans/plans.service.js";
import { EmailDto, LinkDto } from "./accounts.dto.js";
import { readEmail } from "./accounts.service.js";
import { Me, SessionGuard, type SignedIn } from "./session.guard.js";

const done = { ok: true };

/** Essai gratuit, places d'une entreprise, parrainage. */
@Controller("api/browser/account")
@UseGuards(SessionGuard)
export class PerksController {
  constructor(private readonly perks: PerksService, private readonly plans: PlansService, private readonly config: AppConfig) {}

  @Post("trial")
  @HttpCode(200)
  async trial(@Me() me: SignedIn) {
    // Sans service d'e-mail, personne ne pourrait vérifier son adresse.
    await this.plans.startTrial(me.userId, this.config.mail !== null);
    return done;
  }

  @Get("referral")
  referral(@Me() me: SignedIn) {
    return this.perks.referral(me.userId);
  }

  @Get("team")
  team(@Me() me: SignedIn) {
    return this.perks.team(me.userId);
  }

  @Post("team")
  @HttpCode(200)
  invite(@Me() me: SignedIn, @Body() { email }: EmailDto) {
    return this.perks.invite(me.userId, readEmail(email));
  }

  @Post("team/join")
  @HttpCode(200)
  join(@Me() me: SignedIn, @Body() { token }: LinkDto) {
    return this.perks.join(me.userId, token);
  }

  @Post("team/leave")
  @HttpCode(200)
  async leave(@Me() me: SignedIn) {
    await this.perks.leave(me.userId);
    return done;
  }

  @Delete("team/:id")
  async remove(@Me() me: SignedIn, @Param("id", Id) id: number) {
    await this.perks.removeSeat(me.userId, id);
    return done;
  }
}
