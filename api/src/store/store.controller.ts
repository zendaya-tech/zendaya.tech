import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { AdminGuard, Me, SessionGuard, type SignedIn } from "../accounts/session.guard.js";
import { Needs } from "../accounts/team.js";
import { Limit } from "../common/limit.js";
import { Id, readIp } from "../common/params.js";
import { AppConfig } from "../config/config.js";
import { AuditService } from "../console/audit.service.js";
import { ResellersService } from "../resellers/resellers.service.js";
import { FilesService } from "./files.service.js";
import { SalesService } from "./sales.service.js";
import { FilePartDto, MyPurchaseDto, NewFileDto, ProductDto, PurchaseDto, PurchaseStatusDto } from "./store.dto.js";
import { StoreService } from "./store.service.js";

const done = { ok: true };
const STATES = { vente: "", bientot: ", à venir", fini: ", stock fini" } as const;

/** Ce que zendaya.tech/boutique lit et envoie, sans compte. */
@Controller("api/store")
export class StoreController {
  private readonly orders = new Limit(8);
  constructor(private readonly store: StoreService, private readonly files: FilesService, private readonly config: AppConfig) {}

  @Get()
  @Header("access-control-allow-origin", "*")
  @Header("cache-control", "public, max-age=30")
  list() {
    return this.store.list();
  }

  /** L'adresse change avec la photo : elle se garde pour toujours. */
  @Get("photos/:id")
  async photo(@Param("id", Id) id: number, @Res() response: Response) {
    const photo = Buffer.from(await this.store.photo(id));
    response.set({ "content-type": photo[0] === 0x89 ? "image/png" : "image/jpeg", "cache-control": "public, max-age=31536000, immutable" }).end(photo);
  }

  /** Un téléchargement interrompu reprend où il en était. */
  @Get("files/:token")
  async file(@Param("token") token: string, @Res() response: Response) {
    const { path, name } = await this.files.read(token);
    response.attachment(name).sendFile(path, { cacheControl: false, dotfiles: "allow" }, (error) => {
      if (error && !response.headersSent) response.status(404).json({ message: "Ce fichier n'est plus disponible." });
    });
  }

  @Post("orders")
  @HttpCode(200)
  async order(@Req() request: Request, @Res({ passthrough: true }) response: Response, @Body() body: PurchaseDto) {
    // Posé avant tout refus : la page doit pouvoir en lire la raison.
    response.set("access-control-allow-origin", "*");
    this.orders.use(readIp(request, this.config));
    return body.site ? { number: 0 } : this.store.order(body);
  }
}

/** Acheter avec son compte, et retrouver ses achats. */
@Controller("api/browser/account/purchases")
@UseGuards(SessionGuard)
export class MySalesController {
  private readonly codes = new Limit(20);
  constructor(private readonly sales: SalesService, private readonly resellers: ResellersService) {}

  @Get()
  mine(@Me() me: SignedIn) {
    return this.sales.of(me.userId);
  }

  @Get("methods")
  async methods(@Me() me: SignedIn) {
    const [methods, uses] = await Promise.all([this.sales.methods(me.userId), this.resellers.usesLeft(me.userId)]);
    // Combien de fois un code de revendeur peut encore servir à ce compte.
    return { methods, reseller_uses: uses };
  }

  /** Ce code peut-il servir à ce compte ? Vide : oui ; sinon, la raison. */
  @Get("codes/:code")
  async code(@Me() me: SignedIn, @Param("code") code: string) {
    this.codes.use(String(me.userId));
    return { message: await this.resellers.refusal(me.userId, code.toUpperCase()) };
  }

  @Get(":id/state")
  state(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.sales.state(me.userId, id);
  }

  @Post()
  @HttpCode(200)
  buy(@Me() me: SignedIn, @Body() body: MyPurchaseDto) {
    return this.sales.buy(me.userId, body);
  }
}

/** Les articles et les commandes, dans la console. */
@Controller("api/admin/store")
@UseGuards(AdminGuard)
export class StoreDeskController {
  constructor(
    private readonly store: StoreService, private readonly files: FilesService, private readonly sales: SalesService, private readonly audit: AuditService,
    private readonly resellers: ResellersService,
  ) {}

  @Get()
  @Needs("boutique.gerer")
  all() {
    return this.store.all();
  }

  /** Un fichier arrive par morceaux, avant l'article qui le vend. */
  @Post("files")
  @Needs("boutique.gerer")
  @HttpCode(200)
  begin(@Body() { name, size }: NewFileDto) {
    return this.files.begin(name, size);
  }

  @Put("files/:id")
  @Needs("boutique.gerer")
  append(@Param("id", ParseUUIDPipe) id: string, @Body() { at, data }: FilePartDto) {
    return this.files.append(id, at, Buffer.from(data, "base64"));
  }

  @Post("products")
  @Needs("boutique.gerer")
  @HttpCode(200)
  add(@Me() me: SignedIn, @Body() body: ProductDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const made = await this.store.add(body, db);
      await note("Article ajouté", body.name, `${body.price} FCFA${STATES[body.state]}`);
      return made;
    });
  }

  @Put("products/:id")
  @Needs("boutique.gerer")
  edit(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() body: ProductDto) {
    return this.audit.record(me.userId, async (db, note) => {
      const { was } = await this.store.edit(id, body, db);
      await note(body.hidden ? "Article modifié, caché" : "Article modifié", body.name, `${was === body.price ? "" : `${was} FCFA, puis `}${body.price} FCFA${STATES[body.state]}`);
      return done;
    });
  }

  @Delete("products/:id")
  @Needs("boutique.gerer")
  remove(@Me() me: SignedIn, @Param("id", Id) id: number) {
    return this.audit.record(me.userId, async (db, note) => {
      await note("Article supprimé", await this.store.remove(id, db));
      return done;
    });
  }

  @Put("orders/:id")
  @Needs("boutique.gerer")
  async move(@Me() me: SignedIn, @Param("id", Id) id: number, @Body() { status }: PurchaseStatusDto) {
    await this.audit.record(me.userId, async (db, note) => {
      await this.store.move(id, status, db);
      await note("Commande de la boutique", `n° ${id}`, status);
    });
    if (status === "confirmee") await this.sales.tell(id);
    if (status === "livree") await this.resellers.earned(id);
    return done;
  }
}
