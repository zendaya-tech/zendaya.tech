import { Module } from "@nestjs/common";
import { MailModule } from "../mail/mail.module.js";
import { PerksService } from "./perks.service.js";
import { PlansController } from "./plans.controller.js";
import { PlansService } from "./plans.service.js";

@Module({ imports: [MailModule], controllers: [PlansController], providers: [PlansService, PerksService], exports: [PlansService, PerksService] })
export class PlansModule {}
