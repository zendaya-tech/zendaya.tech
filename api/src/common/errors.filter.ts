import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger, NotFoundException } from "@nestjs/common";
import type { Request, Response } from "express";
import { errorPage, sendPage } from "../accounts/pages.js";
import { Refusal } from "./refusal.js";

/** Ce que l'appelant verra, quelle que soit l'erreur. Rien d'interne ne sort d'ici. */
export function explain(error: unknown): Refusal {
  if (error instanceof Refusal) return error;
  // Les erreurs de lecture du corps, faites par Express.
  const type = (error as { type?: unknown } | null)?.type;
  if (type === "entity.too.large") return new Refusal(413, "C'est trop gros.");
  if (typeof type === "string" && /^(entity|encoding|charset|request|parameters)\./.test(type))
    return new Refusal(400, "Ce corps de requête est illisible.");
  if (error instanceof NotFoundException) return new Refusal(404, "Il n'y a rien ici.");
  if (error instanceof HttpException) {
    // Express lit mal le JSON : Nest en fait une 400, avec un message en anglais.
    if (error.getStatus() === 400) return new Refusal(400, "Ce JSON est illisible.");
    return new Refusal(error.getStatus(), error.message);
  }
  new Logger("Api").error(error instanceof Error ? error.stack : error);
  return new Refusal(500, "Panne de notre côté. Réessayez.");
}

@Catch()
export class ErrorsFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const refusal = explain(error);
    const { message, code } = refusal;
    if (response.headersSent) return void response.end();
    // Un lien ouvert dans un navigateur (un téléchargement expiré…) : une page, pas du JSON.
    const request = host.switchToHttp().getRequest<Request>();
    if (request.method === "GET" && /^text\/html\b/.test(request.headers.accept ?? "")) return void sendPage(response, errorPage(message, refusal.getStatus()));
    response.status(refusal.getStatus()).json({ error: message, message, code });
  }
}
