import { All, Body, Controller, Delete, Get, HttpCode, Param, Post, Req, Res, StreamableFile, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { sendPage, thanksPage } from "../accounts/pages.js";
import { AdminGuard, Me, OptionalSessionGuard, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { readForm } from "../accounts/sign-in-form.js";
import { OrderId, Slug } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { ProposalDto, ReviewDto, VerdictDto } from "./shop.dto.js";
import { ShopService } from "./shop.service.js";

const done = { ok: true };
const zipped = (content: Uint8Array) => new StreamableFile(content, { type: "application/zip" });

/** La boutique de Kora : regarder, proposer, vérifier, noter, acheter. */
@Controller("api/browser/shop")
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  // --- Regarder, sans compte ---

  @Get("addons")
  list() {
    return this.shop.list();
  }

  @Get("addons/:id")
  @UseGuards(OptionalSessionGuard)
  async file(@Me() me: SignedIn | undefined, @Param("id", Slug) id: string) {
    return zipped(await this.shop.file(me?.userId ?? null, id));
  }

  @Get("addons/:id/reviews")
  async reviews(@Param("id", Slug) id: string) {
    return { reviews: await this.shop.reviews(id) };
  }

  @Post("addons/:id/reviews")
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async review(@Me() me: SignedIn, @Param("id", Slug) id: string, @Body() { stars, text }: ReviewDto) {
    await this.shop.review(me.userId, id, stars, text);
    return done;
  }

  // --- Acheter ---

  @Post("addons/:id/buy")
  @HttpCode(200)
  @UseGuards(SessionGuard)
  buy(@Me() me: SignedIn, @Param("id", Slug) id: string) {
    return this.shop.buy(me.userId, id);
  }

  @Get("orders/:id")
  @UseGuards(SessionGuard)
  order(@Me() me: SignedIn, @Param("id", OrderId) id: string) {
    return this.shop.order(me.userId, id);
  }

  /** CinetPay vérifie que l'adresse répond… */
  @Get("paid")
  ping() {
    return done;
  }

  /** … puis prévient ici ; on lui redemande avant d'y croire. */
  @Post("paid")
  @HttpCode(200)
  async paid(@Req() request: Request) {
    const { cpm_trans_id: order = "" } = readForm(request);
    if (!/^[0-9a-f]{32}$/.test(order)) throw new Refusal(400, "Achat inconnu.");
    await this.shop.settle(order, true);
    return done;
  }

  @All("thanks")
  thanks(@Res() response: Response) {
    sendPage(response, thanksPage());
  }

  // --- Proposer ---

  @Get("mine")
  @UseGuards(SessionGuard)
  async mine(@Me() me: SignedIn) {
    return { apps: await this.shop.mine(me.userId) };
  }

  @Post("mine")
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async submit(@Me() me: SignedIn, @Body() body: ProposalDto) {
    return { apps: await this.shop.submit(me.userId, body) };
  }

  @Delete("mine/:id")
  @UseGuards(SessionGuard)
  async withdraw(@Me() me: SignedIn, @Param("id", Slug) id: string) {
    await this.shop.withdraw(me.userId, id);
    return done;
  }

  // --- Vérifier ---

  @Get("waiting")
  @UseGuards(AdminGuard)
  async waiting() {
    return { apps: await this.shop.waiting() };
  }

  @Get("waiting/:id")
  @UseGuards(AdminGuard)
  async waitingFile(@Param("id", Slug) id: string) {
    return zipped(await this.shop.waitingFile(id));
  }

  @Post("waiting/:id")
  @HttpCode(200)
  @UseGuards(AdminGuard)
  async judge(@Param("id", Slug) id: string, @Body() body: VerdictDto) {
    await this.shop.judge(id, body);
    return done;
  }
}
