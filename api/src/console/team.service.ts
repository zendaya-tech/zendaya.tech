import { Injectable } from "@nestjs/common";
import { AccountsService } from "../accounts/accounts.service.js";
import { type Permission, PERMISSIONS, type Rights, within, withImplied } from "../accounts/team.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { type Db, isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import { AuditService } from "./audit.service.js";
import type { AccessDto, TeamRoleDto } from "./console.dto.js";
import { CARD, inTeam, UsersService } from "./users.service.js";

const tooMuch = () => new Refusal(403, "Vous ne pouvez ni donner ni retirer une permission que vous n'avez pas.");
const names = (permissions: readonly string[]) => permissions.map((id) => PERMISSIONS[id as Permission]?.name ?? id).join(", ");

/** L'équipe : ses rôles, ce que chacun permet, et qui les a. */
@Injectable()
export class TeamService {
  constructor(
    private readonly prisma: PrismaService, private readonly accounts: AccountsService, private readonly users: UsersService,
    private readonly audit: AuditService, private readonly config: AppConfig,
  ) {}

  async all() {
    const [roles, members] = await Promise.all([
      this.prisma.teamRole.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { members: true } } } }),
      this.prisma.user.findMany({ where: { OR: [inTeam, { id: { in: [...this.config.owners] } }] }, orderBy: { name: "asc" }, include: CARD, take: 500 }),
    ]);
    return {
      permissions: Object.entries(PERMISSIONS).map(([id, one]) => ({ careful: false, with: [], ...one, id })),
      roles: roles.map(({ id, name, about, permissions, _count }) => ({ id, name, about, permissions, members: _count.members })),
      members: members.map((one) => this.users.card(one)),
    };
  }

  private async role(id: number, db: Db) {
    const role = await db.teamRole.findUnique({ where: { id } });
    if (!role) throw new Refusal(404, "Ce rôle n'existe plus.");
    return role;
  }

  private async mine(who: number, touched: readonly string[], db: Db): Promise<Rights> {
    const mine = await this.accounts.rights(who, db);
    if (!within(mine, withImplied(touched))) throw tooMuch();
    return mine;
  }

  /** Sans numéro, un nouveau rôle. */
  async saveRole(who: number, id: number | null, { name, about, permissions }: TeamRoleDto) {
    return this.audit.record(who, async (db, note) => {
      const before = id === null ? null : await this.role(id, db);
      await this.mine(who, [...permissions, ...(before?.permissions ?? [])], db);
      const data = { name, about, permissions };
      const made = await (id === null ? db.teamRole.create({ data }) : db.teamRole.update({ where: { id }, data })).catch((error: unknown) => {
        throw isDuplicate(error) ? new Refusal(409, "Un rôle porte déjà ce nom.") : error;
      });
      await note(before ? "Rôle modifié" : "Rôle créé", name, names(permissions));
      return { id: made.id };
    });
  }

  /** Les personnes qui l'avaient le perdent tout de suite. */
  async removeRole(who: number, id: number) {
    await this.audit.record(who, async (db, note) => {
      const role = await this.role(id, db);
      await this.mine(who, role.permissions, db);
      await db.teamRole.delete({ where: { id } });
      await note("Rôle supprimé", role.name, names(role.permissions));
    });
  }

  /** Remplace tout l'accès d'une personne. Seul un administrateur en nomme un autre. */
  async setAccess(who: number, id: number, { admin, roles, permissions }: AccessDto) {
    await this.audit.record(who, async (db, note) => {
      const { user, mine } = await this.users.guard(who, id, db);
      if (admin && mine !== "tout") throw new Refusal(403, "Seul un administrateur peut en nommer un autre.");
      const wanted = await db.teamRole.findMany({ where: { id: { in: roles } }, orderBy: { name: "asc" } });
      if (wanted.length !== new Set(roles).size) throw new Refusal(400, "Ce rôle n'existe plus.");
      await this.mine(who, [...permissions, ...wanted.flatMap((role) => role.permissions)], db);
      await db.user.update({ where: { id }, data: { role: admin ? "admin" : "member", permissions, teamRoles: { set: wanted.map((role) => ({ id: role.id })) } } });
      const told = (all: boolean, given: { name: string }[], more: readonly string[]) =>
        [all ? "Administrateur" : "", ...given.map(({ name }) => name), names(more)].filter(Boolean).join(", ") || "aucun accès";
      await note("Accès à la console changé", user.email, `${told(user.role === "admin", user.teamRoles, user.permissions)} → ${told(admin, wanted, permissions)}`);
    });
    return this.users.detail(id);
  }
}
