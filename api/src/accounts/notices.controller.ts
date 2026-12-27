import { Controller, Get, HttpCode, Post, UseGuards } from "@nestjs/common";
import { NoticesService } from "../notices/notices.service.js";
import { Me, SessionGuard, type SignedIn } from "./session.guard.js";

@Controller("api/browser/account/notices")
@UseGuards(SessionGuard)
export class NoticesController {
  constructor(private readonly notices: NoticesService) {}

  @Get()
  mine(@Me() me: SignedIn) {
    return this.notices.of(me.userId);
  }

  /** Pour la pastille de la cloche. */
  @Get("fresh")
  fresh(@Me() me: SignedIn) {
    return this.notices.fresh(me.userId);
  }

  @Post("seen")
  @HttpCode(200)
  async seen(@Me() me: SignedIn) {
    await this.notices.seen(me.userId);
    return { ok: true };
  }
}
