import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { KeyDto, SignInDto } from "../accounts/accounts.dto.js";
import { AccountsService } from "../accounts/accounts.service.js";
import { PasskeysService } from "../accounts/passkeys.service.js";
import { AdminGuard, Me, type SignedIn } from "../accounts/session.guard.js";
import { SessionsService } from "../accounts/sessions.service.js";
import { Needs } from "../accounts/team.js";
import { AiService } from "../ai/ai.service.js";
import { ClientsService } from "../clients/clients.service.js";
import { Id, readIp, Slug } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { PlansService, worldOf } from "../plans/plans.service.js";
import { PaymentsService } from "../payments/payments.service.js";
import { ProposalDto, VerdictDto } from "../shop/shop.dto.js";
import { ShopService } from "../shop/shop.service.js";
import { AuditService } from "./audit.service.js";
import { AiLimitsDto, AiProviderDto, AuditQuery, ClientDto, GiftDto, SuspendDto, NewClientDto, NewPlanDto, PaymentsQuery, PlanDto, SubscriptionDto, UsersQuery } from "./console.dto.js";
import { UsersService } from "./users.service.js";

/** La seule route de la console ouverte sans session. */
@Controller("api/admin/auth")
export class ConsoleAuthController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly sessions: SessionsService,
    private readonly passkeys: PasskeysService,
    private readonly audit: AuditService,
    private readonly config: AppConfig,
  ) {}

  /** Une porte à part : un compte ordinaire n'obtient pas de session ici. */
  @Post("sign-in")
  @HttpCode(200)
  async signIn(@Req() request: Request, @Body() body: SignInDto) {
    const { userId, strong } = await this.accounts.signIn(readIp(request, this.config), body.email, body.password, body.otp);
    return this.enter(userId, strong, body.device);
  }

  @Post("passkey/options")
  @HttpCode(200)
  passkeyOptions() {
    return this.passkeys.challenge();
  }

  @Post("passkey")
  @HttpCode(200)
  async passkey(@Req() request: Request, @Body() { answer, device }: KeyDto) {
    return this.enter(await this.passkeys.enter(readIp(request, this.config), answer), true, device);
  }

  private async enter(id: number, strong: boolean, device: string) {
    const user = await this.accounts.user(id);
    if (!await this.accounts.inTeam(id)) throw new Refusal(403, "Ce compte n'a pas accès à la console.");
    if (this.config.strongTeam && !strong)
      throw new Refusal(403, "La console demande la double authentification. Activez-la d'abord dans votre tableau de bord, sous Sécurité.", "strong");
    await this.audit.record(id, (_, note) => note("Connexion à la console", user.email));
    return this.sessions.open(id, device, strong);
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
    private readonly ai: AiService,
    private readonly audit: AuditService,
  ) {}

  @Get("me")
  @Needs("equipe")
  me(@Me() me: SignedIn) {
    return this.users.me(me.userId);
  }

  @Get("metrics")
  @Needs("equipe")
  metrics(@Me() me: SignedIn) {
    return this.users.metrics(me.userId);
  }

  @Get("audit")
  @Needs("journal.voir")
  async journal(@Query() query: AuditQuery) {
    return { entries: await this.audit.list(query) };
  }

  // --- Comptes ---

  @Get("users")
  @Needs("comptes.voir")
  searchUsers(@Query() query: UsersQuery) {
    return this.users.search(query);
  }

  @Get("users/:id")
  @Needs("comptes.voir")
  user(@Param("id", Id) id: number) {
    return this.users.detail(id);
  }

  @Patch("users/:id")
  @Needs("comptes.suspendre")
  suspend(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: SuspendDto) {
    return this.users.suspend(me.userId, id, body.suspended);
  }

  @Put("users/:id/subscription")
  @Needs("abonnements.gerer")
  subscribe(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: SubscriptionDto) {
    return this.users.subscribe(me.userId, id, body);
  }

  @Delete("users/:id/subscription")
  @Needs("abonnements.gerer")
  unsubscribe(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.users.unsubscribe(me.userId, id);
  }

  /** Tous, ou personne : une adresse fausse n'en laisse pas la moitié servie. */
  @Post("subscriptions/gift")
  @Needs("abonnements.gerer")
  @HttpCode(200)
  async gift(@Me() me: SignedIn, @Body() { emails, plan, months }: GiftDto) {
    const given = await this.audit.record(me.userId, async (db, note) => {
      const made = [];
      for (const email of emails) {
        made.push(await this.payments.offer(email, plan, months, db));
        await note("Abonnement offert", email, `${plan}, ${months} mois`);
      }
      return made;
    });
    for (const one of given) this.payments.tellGift(one);
    return { given: given.length };
  }

  /** Partout, tout de suite : appareils et applications externes. */
  @Delete("users/:id/sessions")
  @Needs("comptes.deconnecter")
  disconnect(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.users.disconnect(me.userId, id);
  }

  // --- Paiements ---

  @Get("payments")
  @Needs("paiements.voir")
  listPayments(@Query() { page, status, method, provider }: PaymentsQuery) {
    return this.payments.all(page, { ...(status ? { status } : {}), ...(method ? { method } : {}), ...(provider ? { provider } : {}) });
  }

  // --- Boutique de Kora : lire une application, puis l'accepter ou la refuser ---

  @Get("shop")
  @Needs("kora.verifier")
  async waiting() {
    const [apps, live] = await Promise.all([this.shop.waiting(), this.shop.published()]);
    return { apps, live };
  }

  @Get("shop/:id")
  @Needs("kora.verifier")
  async waitingFile(@Param("id", Slug) id: string) {
    return { zip: Buffer.from(await this.shop.waitingFile(id)).toString("base64") };
  }

  @Post("shop/:id")
  @Needs("kora.verifier")
  @HttpCode(200)
  judge(@Me() me: SignedIn, @Param("id", Slug) id: string, @Body() body: VerdictDto) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.shop.judge(id, body, db);
      await note(body.accept ? "Application Kora acceptée" : "Application Kora refusée", id, body.note);
      return { ok: true };
    });
  }

  /** L'administrateur seul : ce qu'il publie part tout de suite chez les gens. */
  @Post("addons")
  @HttpCode(200)
  publish(@Me() me: SignedIn, @Body() body: ProposalDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const updated = await this.shop.publish(me.userId, body, db);
      await note(updated ? "Addon Kora mis à jour" : "Addon Kora publié", body.id, body.version);
      return { ok: true };
    });
  }

  @Delete("addons/:id")
  unpublish(@Me() me: SignedIn, @Param("id", Slug) id: string) {
    return this.audit.record(me.userId, async (db, note) => {
      await note("Addon Kora retiré", id, await this.shop.unpublish(id, db));
      return { ok: true };
    });
  }

  // --- Applications externes ---

  @Get("clients")
  @Needs("applications.gerer")
  async listClients() {
    return { clients: await this.clients.all() };
  }

  @Post("clients")
  @Needs("applications.gerer")
  @HttpCode(200)
  addClient(@Me() me: SignedIn, @Body() { id, ...fields }: NewClientDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.clients.add(id, fields, db);
      await note("Application déclarée", id, made.redirects.join(" "));
      return made;
    });
  }

  @Put("clients/:id")
  @Needs("applications.gerer")
  editClient(@Me() me: SignedIn, @Param("id", Slug) id: string, @Body() body: ClientDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.clients.edit(id, body, db);
      await note(made.disabled ? "Application modifiée, désactivée" : "Application modifiée", id, made.redirects.join(" "));
      return made;
    });
  }

  @Delete("clients/:id")
  @Needs("applications.gerer")
  removeClient(@Me() me: SignedIn, @Param("id", Slug) id: string) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.clients.remove(id, db);
      await note("Application supprimée", id);
      return { ok: true };
    });
  }

  // --- IA de Zendaya. Le journal dit qu'une clé a changé, jamais laquelle. ---

  @Get("ai")
  @Needs("ia.gerer")
  aiState() {
    return this.ai.console();
  }

  @Put("ai")
  @Needs("ia.gerer")
  aiLimits(@Me() me: SignedIn, @Body() { provider, free, site }: AiLimitsDto) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.ai.setLimits(provider, free, site, db);
      await note("IA réglée", provider, `${free} jetons par semaine sans abonnement${site === undefined ? "" : `, ${site} questions par jour sur le site`}`);
      return { ok: true };
    });
  }

  @Put("ai/providers/:id")
  @Needs("ia.gerer")
  aiProvider(@Me() me: SignedIn, @Param("id", Slug) id: string, @Body() { key, model }: AiProviderDto) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.ai.setProvider(id, key, model, db);
      await note(key ? "Clé d'IA enregistrée" : "Modèle d'IA changé", id, model);
      return { ok: true };
    });
  }

  @Delete("ai/providers/:id")
  @Needs("ia.gerer")
  aiForget(@Me() me: SignedIn, @Param("id", Slug) id: string) {
    return this.audit.record(me.userId, async (db, note) => {
      await this.ai.forgetKey(id, db);
      await note("Clé d'IA effacée", id);
      return { ok: true };
    });
  }

  @Post("ai/providers/:id/try")
  @Needs("ia.gerer")
  @HttpCode(200)
  async aiTry(@Param("id", Slug) id: string) {
    await this.ai.tryKey(id);
    return { ok: true };
  }

  /** Tout le monde retrouve sa part de la semaine. */
  @Post("ai/reset")
  @Needs("ia.gerer")
  @HttpCode(200)
  aiReset(@Me() me: SignedIn) {
    return this.audit.record(me.userId, async (db, note) => {
      const accounts = await this.ai.reset(null, db);
      await note("Usage d'IA remis à zéro", "tous les comptes", `${accounts} compte${accounts > 1 ? "s" : ""}`);
      return { accounts };
    });
  }

  @Post("users/:id/ai-reset")
  @Needs("ia.gerer")
  @HttpCode(200)
  aiResetOne(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.audit.record(me.userId, async (db, note) => {
      const { email } = await this.users.known(id, db);
      const accounts = await this.ai.reset(id, db);
      await note("Usage d'IA remis à zéro", email);
      return { accounts };
    });
  }

  // --- Offres ---

  @Get("plans")
  @Needs("offres.voir")
  async listPlans() {
    return { plans: await this.plans.all() };
  }

  @Post("plans")
  @Needs("offres.gerer")
  @HttpCode(200)
  addPlan(@Me() me: SignedIn, @Body() { slug, ...fields }: NewPlanDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.plans.add(slug, fields, db);
      await note("Offre créée", slug, `${made.price} FCFA, ${made.world / 100} €`);
      return made;
    });
  }

  @Put("plans/:slug")
  @Needs("offres.gerer")
  editPlan(@Me() me: SignedIn, @Param("slug", Slug) slug: string, @Body() body: PlanDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const before = await this.plans.get(slug, db);
      const made = await this.plans.edit(before, body, db);
      await note(made.retired ? "Offre modifiée, retirée" : "Offre modifiée", slug,
        [before.price === made.price ? "" : `${before.price} → ${made.price} FCFA`, worldOf(before) === made.world ? "" : `${worldOf(before) / 100} → ${made.world / 100} €`].filter(Boolean).join(", "));
      return made;
    });
  }
}
