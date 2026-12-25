import { type CanActivate, createParamDecorator, type ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { Refusal } from "../common/refusal.js";
import { AccountsService } from "./accounts.service.js";
import { SessionsService } from "./sessions.service.js";

/** L'appareil qui appelle, et son compte. */
export type SignedIn = { id: number; userId: number };
type SignedRequest = Request & { signedIn?: SignedIn };

/** Il faut être connecté. Le jeton d'une application externe n'ouvre rien ici. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionsService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SignedRequest>();
    const row = await this.sessions.bearer(request.headers.authorization);
    if (row.clientId !== null) throw new Refusal(403, "Cette application n'a pas accès à cela.");
    request.signedIn = { id: row.id, userId: row.userId };
    return true;
  }
}

/** Pour les pages publiques qui en montrent plus à qui est connecté. */
@Injectable()
export class OptionalSessionGuard extends SessionGuard {
  override async canActivate(context: ExecutionContext) {
    return context.switchToHttp().getRequest<Request>().headers.authorization ? super.canActivate(context) : true;
  }
}

/** Réservé à l'équipe de Zendaya. Le rôle est relu à chaque appel. */
@Injectable()
export class AdminGuard extends SessionGuard {
  constructor(sessions: SessionsService, private readonly accounts: AccountsService) {
    super(sessions);
  }
  override async canActivate(context: ExecutionContext) {
    await super.canActivate(context);
    const { signedIn } = context.switchToHttp().getRequest<SignedRequest>();
    if (!this.accounts.isAdmin(await this.accounts.user(signedIn!.userId))) throw new Refusal(403, "Réservé à l'équipe de Zendaya.");
    return true;
  }
}

/** Dans une route gardée : `@Me() me: SignedIn`. */
export const Me = createParamDecorator((_: unknown, context: ExecutionContext) =>
  context.switchToHttp().getRequest<SignedRequest>().signedIn);
