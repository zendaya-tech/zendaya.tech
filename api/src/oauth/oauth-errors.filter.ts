import { type ArgumentsHost, Catch, type ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";
import { explain } from "../common/errors.filter.js";

/** Les bibliothèques OAuth attendent leurs propres noms d'erreur (RFC 6749, 5.2). */
@Catch()
export class OAuthErrorsFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const refusal = explain(error);
    const broken = refusal.getStatus() >= 500;
    host.switchToHttp().getResponse<Response>().status(broken ? 500 : 400).json({
      error: broken ? "server_error" : refusal.code ?? "invalid_grant", error_description: refusal.message,
    });
  }
}
