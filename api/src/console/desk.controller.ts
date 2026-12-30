import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { AdminGuard, Me, type SignedIn } from "../accounts/session.guard.js";
import { Needs } from "../accounts/team.js";
import { Id } from "../common/params.js";
import { AudienceService } from "../help/audience.service.js";
import { ReplyDto } from "../help/help.dto.js";
import { HelpService } from "../help/help.service.js";
import { AuditService } from "./audit.service.js";
import { AuditQuery, LeadDoneDto, PaymentsQuery, TicketsQuery, UsersQuery } from "./console.dto.js";
import { StatsService } from "./stats.service.js";

/** Les demandes, les chiffres et les exports de la console. */
@Controller("api/admin")
@UseGuards(AdminGuard)
export class DeskController {
  constructor(
    private readonly help: HelpService, private readonly audience: AudienceService,
    private readonly stats: StatsService, private readonly audit: AuditService,
  ) {}

  @Get("inbox")
  @Needs("equipe")
  inbox(@Me() me: SignedIn) {
    return this.stats.inbox(me.userId);
  }

  @Get("months")
  @Needs("chiffres.voir")
  async months() {
    return { months: await this.stats.months() };
  }

  @Get("audience")
  @Needs("chiffres.voir")
  visits() {
    return this.audience.report();
  }

  // --- Demandes d'aide ---

  @Get("tickets")
  @Needs("aide.repondre")
  tickets(@Query() { state, page }: TicketsQuery) {
    return this.help.all(state, page);
  }

  @Get("tickets/:id")
  @Needs("aide.repondre")
  ticket(@Param("id", Id) id: number) {
    return this.help.read(id);
  }

  @Post("tickets/:id")
  @HttpCode(200)
  @Needs("aide.repondre")
  async reply(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() { text }: ReplyDto) {
    const ticket = await this.audit.record(me.userId, async (db, note) => {
      const row = await this.help.reply(id, text, db);
      await note("Réponse à une demande", row.user.email, row.subject);
      return row;
    });
    this.help.tellReply(ticket);
    return this.help.read(id);
  }

  @Post("tickets/:id/close")
  @HttpCode(200)
  @Needs("aide.repondre")
  async close(@Me() me: SignedIn, @Param("id", Id) id: number) {
    await this.audit.record(me.userId, async (db, note) => note("Demande fermée", String(id), (await this.help.close(id, db)).subject));
    return this.help.read(id);
  }

  // --- Projets ---

  @Get("leads")
  @Needs("aide.repondre")
  leads(@Query() { page }: UsersQuery) {
    return this.help.leads(page);
  }

  @Patch("leads/:id")
  @Needs("aide.repondre")
  setLead(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() { done }: LeadDoneDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const lead = await this.help.setLead(id, done, db);
      await note(done ? "Projet traité" : "Projet à reprendre", lead.name);
      return lead;
    });
  }

  @Delete("leads/:id")
  @Needs("aide.repondre")
  removeLead(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.help.removeLead(id, db);
      await note("Projet effacé", String(id));
      return { ok: true };
    });
  }

  // --- Exports : une copie de données personnelles laisse une trace ---

  @Get("export/users")
  @Needs("comptes.exporter")
  exportUsers(@Me() me: SignedIn, @Query() query: UsersQuery) {
    return this.exported(me, "comptes", () => this.stats.users(query));
  }

  @Get("export/payments")
  @Needs("paiements.voir")
  exportPayments(@Me() me: SignedIn, @Query() query: PaymentsQuery) {
    return this.exported(me, "paiements", () => this.stats.payments(query));
  }

  @Get("export/audit")
  @Needs("journal.voir")
  exportAudit(@Me() me: SignedIn, @Query() query: AuditQuery) {
    return this.exported(me, "journal", () => this.stats.audit(query));
  }

  private async exported(me: SignedIn, what: string, make: () => Promise<string>) {
    const csv = await make();
    await this.audit.record(me.userId, (_, note) => note("Export", what));
    return { csv };
  }
}
