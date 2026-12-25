import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { SignInDto } from "../accounts/accounts.dto.js";
import { AccountsService } from "../accounts/accounts.service.js";
import { AdminGuard, Me, type SignedIn } from "../accounts/session.guard.js";
import { SessionsService } from "../accounts/sessions.service.js";
import { ClientsService } from "../clients/clients.service.js";
import { Id, readIp, Slug } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { PlansService } from "../plans/plans.service.js";
import { PaymentsService } from "../payments/payments.service.js";
import { VerdictDto } from "../shop/shop.dto.js";
import { ShopService } from "../shop/shop.service.js";
import { AuditService } from "./audit.service.js";
import { AuditQuery, ClientDto, EditUserDto, NewClientDto, NewPlanDto, PlanDto, SubscriptionDto, UsersQuery } from "./console.dto.js";
import { UsersService } from "./users.service.js";

/** La seule route de la console ouverte sans session. */
@Controller("api/admin/auth")
export class ConsoleAuthController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
    private readonly config: AppConfig,
  ) {}

  /** Une porte à part : un compte ordinaire n'obtient pas de session ici. */
  @Post("sign-in")
  @HttpCode(200)
  async signIn(@Req() request: Request, @Body() body: SignInDto) {
    const id = await this.accounts.signIn(readIp(request, this.config), body.email, body.password, body.otp);
    const user = await this.accounts.user(id);
    if (!this.accounts.isAdmin(user)) throw new Refusal(403, "Ce compte n'a pas accès à la console.");
    await this.audit.record(id, (_, note) => note("Connexion à la console", user.email));
    return this.sessions.open(id, body.device);
  }
}

/** La console de Zendaya. Tout ce qui change quelque chose laisse une ligne au journal. */
@Controller("api/admin")
@UseGuards(AdminGuard)
export class ConsoleController {
  constructor(
    private readonly users: UsersService,
    private readonly clients: ClientsService,
    private readonly plans: PlansService,
    private readonly payments: PaymentsService,
    private readonly shop: ShopService,
    private readonly audit: AuditService,
  ) {}

  @Get("me")
  me(@Me() me: SignedIn) {
    return this.users.get(me.userId);
  }

  @Get("metrics")
  metrics() {
    return this.users.metrics();
  }

  @Get("audit")
  async journal(@Query() { before }: AuditQuery) {
    return { entries: await this.audit.list(before) };
  }

  // --- Comptes ---

  @Get("users")
  searchUsers(@Query() { q, page }: UsersQuery) {
    return this.users.search(q, page);
  }

  @Get("users/:id")
  user(@Param("id", Id) id: number) {
    return this.users.detail(id);
  }

  @Patch("users/:id")
  editUser(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: EditUserDto) {
    return this.users.edit(me.userId, id, body);
  }

  @Put("users/:id/subscription")
  subscribe(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: SubscriptionDto) {
    return this.users.subscribe(me.userId, id, body);
  }

  @Delete("users/:id/subscription")
  unsubscribe(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.users.unsubscribe(me.userId, id);
  }

  /** Partout, tout de suite : appareils et applications externes. */
  @Delete("users/:id/sessions")
  disconnect(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.users.disconnect(me.userId, id);
  }

  // --- Paiements ---

  @Get("payments")
  listPayments(@Query() { page }: UsersQuery) {
    return this.payments.all(page);
  }

  // --- Boutique de Kora : lire une application, puis l'accepter ou la refuser ---

  @Get("shop")
  async waiting() {
    return { apps: await this.shop.waiting() };
  }

  @Get("shop/:id")
  async waitingFile(@Param("id", Slug) id: string) {
    return { zip: Buffer.from(await this.shop.waitingFile(id)).toString("base64") };
  }

  @Post("shop/:id")
  @HttpCode(200)
  judge(@Me() me: SignedIn, @Param("id", Slug) id: string, @Body() body: VerdictDto) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.shop.judge(id, body, db);
      await note(body.accept ? "Application Kora acceptée" : "Application Kora refusée", id, body.note);
      return { ok: true };
    });
  }

  // --- Applications externes ---

  @Get("clients")
  async listClients() {
    return { clients: await this.clients.all() };
  }

  @Post("clients")
  @HttpCode(200)
  addClient(@Me() me: SignedIn, @Body() { id, ...fields }: NewClientDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.clients.add(id, fields, db);
      await note("Application déclarée", id, made.redirects.join(" "));
      return made;
    });
  }

  @Put("clients/:id")
  editClient(@Me() me: SignedIn, @Param("id", Slug) id: string, @Body() body: ClientDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.clients.edit(id, body, db);
      await note(made.disabled ? "Application modifiée, désactivée" : "Application modifiée", id, made.redirects.join(" "));
      return made;
    });
  }

  @Delete("clients/:id")
  removeClient(@Me() me: SignedIn, @Param("id", Slug) id: string) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.clients.remove(id, db);
      await note("Application supprimée", id);
      return { ok: true };
    });
  }

  // --- Offres ---

  @Get("plans")
  async listPlans() {
    return { plans: await this.plans.all() };
  }

  @Post("plans")
  @HttpCode(200)
  addPlan(@Me() me: SignedIn, @Body() { slug, ...fields }: NewPlanDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.plans.add(slug, fields, db);
      await note("Offre créée", slug, `${made.price} FCFA`);
      return made;
    });
  }

  @Put("plans/:slug")
  editPlan(@Me() me: SignedIn, @Param("slug", Slug) slug: string, @Body() body: PlanDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const before = await this.plans.get(slug, db);
      const made = await this.plans.edit(before, body, db);
      await note(made.retired ? "Offre modifiée, retirée" : "Offre modifiée", slug,
        before.price === made.price ? "" : `${before.price} → ${made.price} FCFA`);
      return made;
    });
  }
}
