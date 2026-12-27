import { Module } from "@nestjs/common";
import { NoticesService } from "./notices.service.js";

/** Sa route est dans accounts/ : elle a besoin de la session. */
@Module({ providers: [NoticesService], exports: [NoticesService] })
export class NoticesModule {}
