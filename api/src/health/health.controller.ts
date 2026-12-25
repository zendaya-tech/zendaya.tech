import { Controller, Get } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

@Controller("healthz")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Répond « ok » si l'API et sa base fonctionnent. */
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return "ok";
  }
}
