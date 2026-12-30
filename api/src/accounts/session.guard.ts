import { type CanActivate, createParamDecorator, type ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { Refusal } from "../common/refusal.js";
import { AccountsService } from "./accounts.service.js";
import { SessionsService } from "./sessions.service.js";
import { may, NEEDS, type Permission } from "./team.js";
import { AppConfig } from "../config/config.js";

/** L'appareil qui appelle, et son compte. */
export type SignedIn = { id: number; userId: number; strong: boolean };
type SignedRequest = Request & { signedIn?: SignedIn };

/** Il faut être connecté. Le jeton d'une application externe n'ouvre rien ici. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionsService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SignedRequest>();
    const row = await this.sessions.bearer(request.headers.authorization);
    if (row.clientId !== null) throw new Refusal(403, "Cette application n'a pas accès à cela.");
    request.signedIn = { id: row.id, userId: row.userId, strong: row.strong };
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

/** Réservé à l'équipe de Zendaya, avec un second facteur. Ses droits sont relus à chaque appel, et `@Needs` dit celui qu'il faut. */
@Injectable()
export class AdminGuard extends SessionGuard {
  constructor(
    sessions: SessionsService, private readonly accounts: AccountsService,
    private readonly config: AppConfig, private readonly reflector: Reflector,
  ) {
    super(sessions);
  }
  override async canActivate(context: ExecutionContext) {
    await super.canActivate(context);
    const { signedIn } = context.switchToHttp().getRequest<SignedRequest>();
    const rights = await this.accounts.rights(signedIn!.userId);
    if (rights.length === 0) throw new Refusal(403, "Réservé à l'équipe de Zendaya.");
    if (this.config.strongTeam && !signedIn!.strong) throw new Refusal(403, "Réservé à une connexion avec double authentification.", "strong");
    const wanted = this.reflector.get<Permission | "equipe" | undefined>(NEEDS, context.getHandler());
    if (wanted !== "equipe" && !(wanted ? may(rights, wanted) : rights === "tout"))
      throw new Refusal(403, "Vous n'avez pas la permission d'ouvrir cette partie de la console.", "role");
    return true;
  }
}

/** Dans une route gardée : `@Me() me: SignedIn`. */
export const Me = createParamDecorator((_: unknown, context: ExecutionContext) =>
  context.switchToHttp().getRequest<SignedRequest>().signedIn);
