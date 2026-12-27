import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { KoraConsoleController, KoraController } from "./kora.controller.js";
import { KoraService, RELEASES, releases } from "./kora.service.js";

@Module({
  imports: [AccountsModule],
  controllers: [KoraController, KoraConsoleController],
  providers: [KoraService, { provide: RELEASES, useValue: releases }],
})
export class KoraModule {}
