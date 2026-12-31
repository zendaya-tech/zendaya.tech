import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { Transform } from "class-transformer";
import { IsIn } from "class-validator";
import { AdminGuard, Me, type SignedIn } from "../accounts/session.guard.js";
import { Needs } from "../accounts/team.js";
import { FiguresService, PERIODS, type Period } from "./figures.service.js";

export class FiguresQuery {
  @Transform(({ value }) => Number(value))
  @IsIn(PERIODS, { message: `La période : ${PERIODS.join(", ")} jours.` })
  days: Period = 30;
}

/** La page « Statistiques » de la console. */
@Controller("api/admin/figures")
@UseGuards(AdminGuard)
export class FiguresController {
  constructor(private readonly figures: FiguresService) {}

  @Get()
  @Needs("chiffres.voir")
  read(@Me() me: SignedIn, @Query() { days }: FiguresQuery) {
    return this.figures.read(me.userId, days);
  }
}
