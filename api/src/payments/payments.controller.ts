import { All, Body, Controller, Get, HttpCode, Param, Post, Req, Res, UseGuards } from "@nestjs/common";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";
import type { Request, Response } from "express";
import { Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { OrderId } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { PayPhone, Word } from "../common/validation.js";
import { AppConfig } from "../config/config.js";
import { SalesService } from "../store/sales.service.js";
import { ShopService } from "../shop/shop.service.js";
import { PaymentsService, type Zone, ZONES } from "./payments.service.js";
import { type Method, METHODS } from "./till.js";

const months = { message: "De 1 à 12 mois." };
const seats = { message: "De 1 à 50 personnes." };
class BuyDto {
  @Word("l'offre", 40) plan: string;
  @IsInt(months) @Min(1, months) @Max(12, months) months: number = 1;
  @IsInt(seats) @Min(1, seats) @Max(50, seats) seats: number = 1;
  @IsOptional() @IsIn(METHODS, { message: "Ce moyen de paiement n'existe pas." }) method?: Method;
  /** Dit par l'appareil. Une page ouverte avant les deux tarifs ne le dit pas. */
  @IsIn(ZONES, { message: "Cette zone n'existe pas." }) zone: Zone = "cfa";
  /** Le numéro Mobile Money à qui demander l'argent. Vide : la page du service. */
  @PayPhone() phone: string = "";
}

/** Notre numéro, là où chaque service le met : CinetPay, CamPay (avec des tirets), Stripe. */
function orderOf(given: Record<string, unknown>): string {
  const { cpm_trans_id, external_reference, data } = given;
  const object = (data as { object?: { client_reference_id?: unknown } } | undefined)?.object;
  const id = String(cpm_trans_id ?? external_reference ?? object?.client_reference_id ?? "").replaceAll("-", "").toLowerCase();
  return /^[0-9a-f]{32}$/.test(id) ? id : "";
}

/** La référence du service, telle que CamPay l'écrit. */
const hintOf = ({ reference }: Record<string, unknown>) => (typeof reference === "string" && /^[\w-]{8,60}$/.test(reference) ? reference : "");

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
  buy(@Me() me: SignedIn, @Body() { plan, months, seats, method, zone, phone }: BuyDto) {
    return this.payments.buy(me.userId, plan, months, seats, method, zone, phone);
  }

  @Get(":id/state")
  state(@Me() me: SignedIn, @Param("id", OrderId) id: string) {
    return this.payments.state(me.userId, id);
  }

  @Get(":id/receipt")
  async receipt(@Me() me: SignedIn, @Param("id", OrderId) id: string) {
    return { pdf: (await this.payments.receipt(me.userId, id)).toString("base64") };
  }
}

/** Là où les services de paiement répondent : abonnements, applications de Kora et boutique, à la même adresse. */
@Controller("api/payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService, private readonly shop: ShopService, private readonly sales: SalesService, private readonly config: AppConfig) {}

  /** CinetPay vérifie que l'adresse répond ; CamPay peut prévenir par ici. */
  @Get("paid")
  async ping(@Req() request: Request) {
    const given = request.query as Record<string, unknown>;
    const id = orderOf(given);
    if (id) await this.settle(id, hintOf(given));
    return { ok: true };
  }

  /** N'importe qui peut nous écrire ici : on redemande au service avant d'y croire. */
  @Post("paid")
  @HttpCode(200)
  async paid(@Req() request: Request) {
    const given = (typeof request.body === "object" && request.body !== null ? request.body : {}) as Record<string, unknown>;
    const id = orderOf(given);
    // Stripe envoie aussi des nouvelles qui ne parlent d'aucun paiement à nous.
    if (!id && typeof given.type !== "string") throw new Refusal(400, "Paiement inconnu.");
    if (id) await this.settle(id, hintOf(given));
    return { ok: true };
  }

  private async settle(id: string, hint: string) {
    for (const one of [this.payments, this.shop, this.sales]) {
      try { return void await one.settle(id, true, hint); } catch (error) {
        // Pas chez celui-ci : le suivant, sauf s'il n'y en a plus.
        if (!(error instanceof Refusal && error.getStatus() === 404) || one === this.sales) throw error;
      }
    }
  }

  /** La personne revient, parfois par un formulaire : on la rend au tableau de bord. */
  @All("back")
  back(@Res() response: Response) {
    response.redirect(303, `${this.config.dashboard}/paiements`);
  }
  @All("back/achats")
  bought(@Res() response: Response) {
    response.redirect(303, `${this.config.dashboard}/achats`);
  }
}
