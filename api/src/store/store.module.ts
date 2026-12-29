import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { ConsoleModule } from "../console/console.module.js";
import { SalesModule } from "./sales.module.js";
import { StoreDeskController } from "./store.controller.js";

@Module({ imports: [AccountsModule, ConsoleModule, SalesModule], controllers: [StoreDeskController] })
export class StoreModule {}
