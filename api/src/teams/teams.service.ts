import { randomInt } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { print } from "../common/crypto.js";
import { Limit } from "../common/limit.js";
import { Refusal } from "../common/refusal.js";
import type { Team } from "../generated/prisma/client.js";
import { isDuplicate, PrismaService } from "../prisma/prisma.service.js";
import { NewsService } from "./news.service.js";
import { CAN, type Can, type Roles } from "./teams.dto.js";

const MAX_TEAMS = 20;
const MAX_MEMBERS = 50;
const WEEK = 7 * 24 * 3_600_000;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const rolesOf = (team: Team) => team.roles as Roles;
const already = () => new Refusal(409, "Tu as déjà une équipe pour cette application.");

/** Les équipes, leurs rôles et leurs codes d'invitation. */
@Injectable()
export class TeamsService {
  private readonly codes = new Limit(10);

  constructor(private readonly prisma: PrismaService, private readonly news: NewsService) {}

  private async team(id: number): Promise<Team> {
    const team = await this.prisma.team.findUnique({ where: { id } });
    if (!team) throw new Refusal(404, "Cette équipe n'existe plus.");
    return team;
  }

  /** Le rôle de cette personne ; `null` : c'est l'équipe à elle. */
  async member(userId: number, teamId: number): Promise<{ team: Team; role: string | null; can: Set<Can> }> {
    const team = await this.team(teamId);
    if (team.ownerId === userId) return { team, role: null, can: new Set(CAN) };
    const row = await this.prisma.member.findUnique({ where: { teamId_userId: { teamId, userId } } });
    if (!row) throw new Refusal(404, "Tu n'es plus dans cette équipe.");
    return { team, role: row.role, can: new Set(rolesOf(team)[row.role] ?? []) };
  }

  private async owned(userId: number, id: number): Promise<Team> {
    const team = await this.team(id);
    if (team.ownerId !== userId) throw new Refusal(403, "Seul le propriétaire de l'équipe peut faire cela.");
    return team;
  }

  private teamOf(userId: number, app: string) {
    return this.prisma.team.findFirst({ where: { app, OR: [{ ownerId: userId }, { members: { some: { userId } } }] } });
  }

  async create(userId: number, app: string, name: string, roles: Roles) {
    if (await this.teamOf(userId, app)) throw already();
    if (await this.prisma.team.count({ where: { ownerId: userId } }) >= MAX_TEAMS) throw new Refusal(409, `${MAX_TEAMS} équipes au plus.`);
    try {
      const { id } = await this.prisma.team.create({ data: { ownerId: userId, app, name, roles } });
      return this.tell(userId, id);
    } catch (error) {
      if (isDuplicate(error)) throw already();
      throw error;
    }
  }

  async mine(userId: number, app: string) {
    const team = await this.teamOf(userId, app);
    return team ? this.tell(userId, team.id) : null;
  }

  async tell(userId: number, id: number) {
    const { team, role, can } = await this.member(userId, id);
    const one = { select: { id: true, name: true } };
    const [owner, members] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: team.ownerId }, ...one }),
      this.prisma.member.findMany({ where: { teamId: id }, include: { user: one }, orderBy: { user: { name: "asc" } } }),
    ]);
    const people = [{ ...owner, role: null }, ...members.map(({ user, role }) => ({ ...user, role }))];
    return {
      id: team.id, app: team.app, name: team.name, role, can: [...can], roles: rolesOf(team),
      members: people.map((person) => ({ ...person, me: person.id === userId })),
    };
  }

  /** Une nouvelle version de l'application a changé ses rôles. */
  async setRoles(userId: number, id: number, roles: Roles) {
    await this.owned(userId, id);
    const lost = await this.prisma.member.findFirst({ where: { teamId: id, role: { notIn: Object.keys(roles) } } });
    if (lost) throw new Refusal(409, `Quelqu'un a encore le rôle « ${lost.role} ».`);
    await this.prisma.team.update({ where: { id }, data: { roles } });
    return this.tell(userId, id);
  }

  async invite(userId: number, id: number, role: string) {
    const team = await this.owned(userId, id);
    if (!Object.hasOwn(rolesOf(team), role)) throw new Refusal(400, "Ce rôle n'existe pas.");
    const code = Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
    const until = new Date(Date.now() + WEEK);
    await this.prisma.invite.deleteMany({ where: { until: { lt: new Date() } } });
    await this.prisma.invite.create({ data: { code: print(code), teamId: id, role, until } });
    return { code: `${code.slice(0, 5)}-${code.slice(5)}`, until: until.getTime() };
  }

  async join(userId: number, app: string | null | undefined, given: string) {
    this.codes.use(String(userId));
    const code = print(given.toUpperCase().replace(/[^A-Z0-9]/g, ""));
    const invite = await this.prisma.invite.findUnique({ where: { code }, include: { team: true } });
    const wrong = () => new Refusal(404, "Ce code n'est pas bon, ou il a déjà servi.");
    if (!invite || invite.until < new Date()) throw wrong();
    const { team, role } = invite;
    if (app && team.app !== app) throw new Refusal(409, `Ce code est pour l'application « ${team.app} ».`);
    if (await this.teamOf(userId, team.app)) throw already();
    if (await this.prisma.member.count({ where: { teamId: team.id } }) >= MAX_MEMBERS) throw new Refusal(409, `Une équipe a ${MAX_MEMBERS} membres au plus.`);
    await this.prisma.$transaction(async (db) => {
      // Le code part d'abord : deux personnes ne peuvent pas entrer avec le même.
      if ((await db.invite.deleteMany({ where: { code } })).count === 0) throw wrong();
      await db.member.create({ data: { teamId: team.id, userId, role } });
    });
    this.codes.clear(String(userId));
    return this.tell(userId, team.id);
  }

  async setRole(userId: number, id: number, who: number, role: string) {
    const team = await this.owned(userId, id);
    if (!Object.hasOwn(rolesOf(team), role)) throw new Refusal(400, "Ce rôle n'existe pas.");
    await this.prisma.member.updateMany({ where: { teamId: id, userId: who }, data: { role } });
    return this.tell(userId, id);
  }

  /** Retirer quelqu'un, ou partir ; le propriétaire qui part ferme l'équipe. */
  async leave(userId: number, id: number, who: number) {
    const team = who === userId ? await this.team(id) : await this.owned(userId, id);
    if (who === team.ownerId) await this.prisma.team.deleteMany({ where: { id } });
    else await this.prisma.member.deleteMany({ where: { teamId: id, userId: who } });
    this.news.tell(id);
  }
}
