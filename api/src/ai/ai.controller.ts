import { type ArgumentsHost, Catch, Controller, type ExceptionFilter, Get, Post, Req, Res, UseFilters, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { explain } from "../common/errors.filter.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { AiService } from "./ai.service.js";
import { PUBLIC_MODEL } from "./dialect.js";

const TYPES: Record<number, string> = {
  400: "invalid_request_error", 401: "authentication_error", 402: "billing_error", 403: "permission_error",
  404: "not_found_error", 413: "request_too_large", 429: "rate_limit_error", 503: "overloaded_error",
};

/** Une erreur que les bibliothèques d'OpenAI et d'Anthropic savent lire toutes les deux. */
@Catch()
class AiErrorsFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return void response.end();
    const refusal = explain(error);
    const { message, code } = refusal;
    const status = refusal.getStatus();
    response.status(status).json({ type: "error", error: { type: TYPES[status] ?? "api_error", message, code: code ?? null } });
  }
}

/** L'IA du compte Zendaya. Le jeton est celui de Kora ; le modèle demandé est ignoré, il n'y en a qu'un. */
@Controller("ia/v1")
@UseGuards(SessionGuard)
@UseFilters(AiErrorsFilter)
export class AiController {
  constructor(private readonly ai: AiService) {}

  /** Compatible OpenAI. */
  @Post("chat/completions")
  chat(@Me() me: SignedIn, @Req() request: Request, @Res() response: Response) {
    return this.ai.answer("openai", me.userId, request.body, response);
  }

  /** Compatible Anthropic : ce que Kora utilise, pour ses outils. */
  @Post("messages")
  messages(@Me() me: SignedIn, @Req() request: Request, @Res() response: Response) {
    return this.ai.answer("anthropic", me.userId, request.body, response);
  }

  @Get("models")
  models() {
    return { object: "list", data: [{ id: PUBLIC_MODEL, object: "model", owned_by: "zendaya" }] };
  }

  @Get("usage")
  usage(@Me() me: SignedIn) {
    return this.ai.usage(me.userId);
  }
}

/** Ce que la personne utilise vraiment : l'IA de la semaine, et la synchronisation de Kora. */
@Controller("api/browser/account/usage")
@UseGuards(SessionGuard)
export class UsageController {
  constructor(private readonly ai: AiService, private readonly prisma: PrismaService) {}

  @Get()
  async mine(@Me() { userId }: SignedIn) {
    const [{ used, limit, resets_at }, devices, backups] = await Promise.all([
      this.ai.usage(userId),
      this.prisma.device.findMany({ where: { userId }, orderBy: { at: "desc" }, select: { name: true, at: true } }),
      this.prisma.backup.count({ where: { userId } }),
    ]);
    return { ai: { used, limit, resets_at }, sync: { devices: devices.map(({ name, at }) => ({ name, at: at.getTime() })), backups } };
  }
}
