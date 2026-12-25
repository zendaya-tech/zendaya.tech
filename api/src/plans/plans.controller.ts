import { Controller, Get, Header } from "@nestjs/common";
import { PlansService } from "./plans.service.js";

/** Les offres au catalogue, pour tout le monde : zendaya.tech y lit ses prix. */
@Controller("api/plans")
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  @Header("access-control-allow-origin", "*")
  @Header("cache-control", "public, max-age=300")
  async list() {
    return { plans: await this.plans.catalogue() };
  }
}
