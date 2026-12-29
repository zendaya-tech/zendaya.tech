import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module.js";
import { NewsController } from "./site.controller.js";
import { SiteService } from "./site.service.js";

@Module({ imports: [AiModule], controllers: [NewsController], providers: [SiteService], exports: [SiteService] })
export class SiteModule {}
