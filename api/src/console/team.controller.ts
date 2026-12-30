import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from "@nestjs/common";
import { AdminGuard, Me, type SignedIn } from "../accounts/session.guard.js";
import { Needs } from "../accounts/team.js";
import { Id } from "../common/params.js";
import { AccessDto, TeamRoleDto } from "./console.dto.js";
import { TeamService } from "./team.service.js";

/** Les rôles de l'équipe, et qui les a. */
@Controller("api/admin")
@UseGuards(AdminGuard)
export class TeamController {
  constructor(private readonly team: TeamService) {}

  @Get("team")
  @Needs("equipe.gerer")
  all() {
    return this.team.all();
  }

  @Post("team/roles")
  @Needs("equipe.gerer")
  @HttpCode(200)
  add(@Me() me: SignedIn, @Body() body: TeamRoleDto) {
    return this.team.saveRole(me.userId, null, body);
  }

  @Put("team/roles/:id")
  @Needs("equipe.gerer")
  edit(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: TeamRoleDto) {
    return this.team.saveRole(me.userId, id, body);
  }

  @Delete("team/roles/:id")
  @Needs("equipe.gerer")
  async remove(@Me() me: SignedIn, @Param("id", Id) id: number) {
    await this.team.removeRole(me.userId, id);
    return { ok: true };
  }

  @Put("users/:id/access")
  @Needs("equipe.gerer")
  give(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: AccessDto) {
    return this.team.setAccess(me.userId, id, body);
  }
}
