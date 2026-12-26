import { All, Body, Controller, Get, HttpCode, Param, Post, Req, Res, UseGuards } from "@nestjs/common";
import { IsInt, Max, Min } from "class-validator";
import type { Request, Response } from "express";
import { Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { readForm } from "../accounts/sign-in-form.js";
import { OrderId } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { Word } from "../common/validation.js";
import { AppConfig } from "../config/config.js";
import { PaymentsService } from "./payments.service.js";

const months = { message: "De 1 à 12 mois." };
const seats = { message: "De 1 à 50 personnes." };
class BuyDto {
  @Word("l'offre", 40) plan: string;
  @IsInt(months) @Min(1, months) @Max(12, months) months: number = 1;
  @IsInt(seats) @Min(1, seats) @Max(50, seats) seats: number = 1;
}

@Controller("api/browser/account/payments")
@UseGuards(SessionGuard)
export class MyPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  mine(@Me() me: SignedIn) {
    return this.payments.of(me.userId);
  }

  @Post()
  @HttpCode(200)
  buy(@Me() me: SignedIn, @Body() { plan, months, seats }: BuyDto) {
    return this.payments.buy(me.userId, plan, months, seats);
  }

  @Get(":id/receipt")
  async receipt(@Me() me: SignedIn, @Param("id", OrderId) id: string) {
    return { pdf: (await this.payments.receipt(me.userId, id)).toString("base64") };
  }
}

/** Là où CinetPay répond. */
@Controller("api/payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService, private readonly config: AppConfig) {}

  /** Il vérifie que l'adresse répond… */
  @Get("paid")
  ping() {
    return { ok: true };
  }

  /** … puis prévient ici ; on lui redemande avant d'y croire. */
  @Post("paid")
  @HttpCode(200)
  async paid(@Req() request: Request) {
    const { cpm_trans_id: id = "" } = readForm(request);
    if (!/^[0-9a-f]{32}$/.test(id)) throw new Refusal(400, "Paiement inconnu.");
    await this.payments.settle(id);
    return { ok: true };
  }

  /** La personne revient, parfois par un formulaire : on la rend au tableau de bord. */
  @All("back")
  back(@Res() response: Response) {
    response.redirect(303, `${this.config.dashboard}/abonnements`);
  }
}
