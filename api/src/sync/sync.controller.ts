import { Body, Controller, Delete, Get, Param, Put, Query, UseGuards } from "@nestjs/common";
import { Transform } from "class-transformer";
import { IsObject } from "class-validator";
import { Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { DeviceId, Id } from "../common/params.js";
import { Free, Word } from "../common/validation.js";
import { SyncService } from "./sync.service.js";

class DepositDto {
  @Word("name", 60) name: string;
  /** Favoris, Espaces et réglages : l'API n'en connaît pas la forme. */
  @Transform(({ obj }) => obj.content) @IsObject({ message: "Il manque : content." }) content: object;
}
class OthersQuery {
  @Free(60) device: string = "";
  @Free(64) tag: string = "";
}

/** Favoris, Espaces et réglages d'un PC à l'autre, et les copies des jours d'avant. */
@Controller("api/browser")
@UseGuards(SessionGuard)
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Get("sync")
  others(@Me() me: SignedIn, @Query() { device, tag }: OthersQuery) {
    return this.sync.others(me.userId, device, tag);
  }

  @Put("sync/:device")
  put(@Me() me: SignedIn, @Param("device", DeviceId) device: string, @Body() { name, content }: DepositDto) {
    return this.sync.put(me.userId, device, name, content);
  }

  @Delete("sync/:device")
  async forget(@Me() me: SignedIn, @Param("device", DeviceId) device: string) {
    await this.sync.forget(me.userId, device);
    return { ok: true };
  }

  @Get("backups")
  async backups(@Me() me: SignedIn) {
    return { backups: await this.sync.backups(me.userId) };
  }

  @Get("backups/:id")
  backup(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.sync.backup(me.userId, id);
  }
}
