import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { ClientsModule } from "../clients/clients.module.js";
import { OAuthController } from "./oauth.controller.js";

@Module({ imports: [AccountsModule, ClientsModule], controllers: [OAuthController] })
export class OAuthModule {}
