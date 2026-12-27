import { Injectable } from "@nestjs/common";
import { Refusal } from "../common/refusal.js";
import type { Lead, Prisma, Ticket, TicketMessage } from "../generated/prisma/client.js";
import { MailService } from "../mail/mail.service.js";
import { NoticesService } from "../notices/notices.service.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";
import type { LeadDto } from "./help.dto.js";

const TEAM = "contact@zendaya.tech";
const PAGE = 50;
/** Une personne ne peut pas remplir la boîte de l'équipe. */
const OPEN = 10;
const MESSAGES = 100;

const card = (row: Ticket) => ({
  id: row.id, subject: row.subject, waiting: row.waiting, closed: row.closedAt !== null,
  created_at: row.createdAt.getTime(), updated_at: row.updatedAt.getTime(),
});
const told = ({ team, text, at }: TicketMessage) => ({ team, text, at: at.getTime() });
const leadCard = ({ at, doneAt, ...lead }: Lead) => ({ ...lead, at: at.getTime(), done: doneAt !== null });

/** Les demandes d'aide des comptes, et les projets décrits sur le site. */
@Injectable()
export class HelpService {
  constructor(private readonly prisma: PrismaService, private readonly mail: MailService, private readonly notices: NoticesService) {}

  // --- Vu du compte ---

  async mine(userId: number) {
    return (await this.prisma.ticket.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: PAGE })).map(card);
  }

  async open(userId: number, subject: string, text: string) {
    if (await this.prisma.ticket.count({ where: { userId, closedAt: null } }) >= OPEN)
      throw new Refusal(409, "Vous avez déjà dix demandes ouvertes. Continuez dans l'une d'elles.");
    const row = await this.prisma.ticket.create({ data: { userId, subject, messages: { create: { team: false, text } } } });
    this.mail.later(TEAM, `Demande d'aide n° ${row.id}`, ["Une nouvelle demande attend une réponse dans la console, sous Demandes."]);
    return this.read(row.id, userId);
  }

  /** `userId` : seulement si elle est à cette personne. */
  async read(id: number, userId?: number) {
    const row = await this.prisma.ticket.findFirst({
      where: { id, ...(userId === undefined ? {} : { userId }) },
      include: { messages: { orderBy: { id: "asc" } }, user: { select: { id: true, name: true, email: true, phone: true } } },
    });
    if (!row) throw new Refusal(404, "Cette demande n'existe pas.");
    return { ...card(row), user: row.user, messages: row.messages.map(told) };
  }

  async answer(userId: number, id: number, text: string) {
    await this.write(id, { team: false, text }, this.prisma, userId);
    return this.read(id, userId);
  }

  private async write(id: number, message: { team: boolean; text: string }, db: Db, userId?: number) {
    const row = await db.ticket.findFirst({
      where: { id, ...(userId === undefined ? {} : { userId }) }, include: { user: true, _count: { select: { messages: true } } },
    });
    if (!row) throw new Refusal(404, "Cette demande n'existe pas.");
    if (row._count.messages >= MESSAGES) throw new Refusal(409, "Cette demande est très longue. Ouvrez-en une autre.");
    await db.ticket.update({
      where: { id }, data: { waiting: !message.team, closedAt: null, updatedAt: new Date(), messages: { create: message } },
    });
    return row;
  }

  // --- Vu de la console ---

  async all(state: string, page: number) {
    const where: Prisma.TicketWhereInput = state === "fermees" ? { closedAt: { not: null } } : state === "toutes" ? {}
      : { closedAt: null, ...(state === "attente" ? { waiting: true } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.ticket.findMany({
        where, orderBy: { updatedAt: "desc" }, take: PAGE, skip: page * PAGE, include: { user: { select: { id: true, name: true, email: true } } },
      }),
      this.prisma.ticket.count({ where }),
    ]);
    return { tickets: rows.map((row) => ({ ...card(row), user: row.user })), total, page, size: PAGE };
  }

  async reply(id: number, text: string, db: Db) {
    return this.write(id, { team: true, text }, db);
  }
  /** Le texte reste dans le tableau de bord : un e-mail se lit n'importe où. */
  tellReply({ user, subject }: { user: { id: number; email: string; name: string }; subject: string }) {
    this.notices.tell(user.id, "Réponse à votre demande", `Notre équipe a répondu à « ${subject} ».`, "/aide");
    this.mail.later(user.email, "Réponse à votre demande", [`Bonjour ${user.name},`, `Notre équipe a répondu à « ${subject} ».`],
      { label: "Lire la réponse", path: "/aide" });
  }

  async close(id: number, db: Db) {
    const row = await db.ticket.findUnique({ where: { id } });
    if (!row) throw new Refusal(404, "Cette demande n'existe pas.");
    await db.ticket.update({ where: { id }, data: { closedAt: new Date(), waiting: false } });
    return row;
  }

  // --- Projets ---

  async lead({ site, ...lead }: LeadDto) {
    if (site) return;
    await this.prisma.lead.create({ data: lead });
    this.mail.later(TEAM, "Un nouveau projet", ["Quelqu'un a décrit son projet sur zendaya.tech. Il attend dans la console, sous Demandes."]);
  }

  async leads(page: number) {
    const [rows, total] = await Promise.all([
      this.prisma.lead.findMany({ orderBy: [{ doneAt: { sort: "asc", nulls: "first" } }, { id: "desc" }], take: PAGE, skip: page * PAGE }),
      this.prisma.lead.count(),
    ]);
    return { leads: rows.map(leadCard), total, page, size: PAGE };
  }

  async setLead(id: number, done: boolean, db: Db) {
    const row = await db.lead.findUnique({ where: { id } });
    if (!row) throw new Refusal(404, "Ce projet n'existe pas.");
    return leadCard(await db.lead.update({ where: { id }, data: { doneAt: done ? new Date() : null } }));
  }
  async removeLead(id: number, db: Db) {
    await db.lead.deleteMany({ where: { id } });
  }
}
