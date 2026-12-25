import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { App, Id } from "../common/params.js";
import { RowsService } from "./rows.service.js";
import { JoinDto, NewTeamDto, RoleDto, RolesDto, WaitQuery } from "./teams.dto.js";
import { TeamsService } from "./teams.service.js";

/** Kora attend jusqu'à vingt-cinq secondes qu'une équipe ait du nouveau. */
const WAIT = 25_000;

@Controller("api/browser/teams")
@UseGuards(SessionGuard)
export class TeamsController {
  constructor(private readonly teams: TeamsService, private readonly rows: RowsService) {}

  @Get()
  async mine(@Me() me: SignedIn, @Query("app", App) app: string) {
    return { team: await this.teams.mine(me.userId, app) };
  }

  @Post()
  @HttpCode(200)
  create(@Me() me: SignedIn, @Body() { app, name, roles }: NewTeamDto) {
    return this.teams.create(me.userId, app, name, roles);
  }

  @Post("join")
  @HttpCode(200)
  join(@Me() me: SignedIn, @Body() { app, code }: JoinDto) {
    return this.teams.join(me.userId, app, code);
  }

  @Get(":id/wait")
  wait(@Me() me: SignedIn, @Param("id", Id) id: number, @Query() { after }: WaitQuery, @Res({ passthrough: true }) response: Response) {
    const left = new AbortController();
    response.once("close", () => left.abort());
    return this.rows.wait(me.userId, id, after, WAIT, left.signal);
  }

  @Put(":id/roles")
  setRoles(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() { roles }: RolesDto) {
    return this.teams.setRoles(me.userId, id, roles);
  }

  @Post(":id/invites")
  @HttpCode(200)
  invite(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() { role }: RoleDto) {
    return this.teams.invite(me.userId, id, role);
  }

  @Patch(":id/members/:who")
  setRole(@Me() me: SignedIn, @Param("id", Id) id: number, @Param("who", Id) who: number, @Body() { role }: RoleDto) {
    return this.teams.setRole(me.userId, id, who, role);
  }

  @Delete(":id/members/:who")
  async leave(@Me() me: SignedIn, @Param("id", Id) id: number, @Param("who", Id) who: number) {
    await this.teams.leave(me.userId, id, who);
    return { ok: true };
  }
}
