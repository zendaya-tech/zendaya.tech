import { Inject, Injectable } from "@nestjs/common";
import { open, seal } from "../common/crypto.js";
import { Limit } from "../common/limit.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { PayKey } from "../generated/prisma/client.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";
import { isPayProvider, PAY_PROVIDERS, payProvider, type PayProviderId } from "./providers.js";
import { type Bill, type Method, METHODS, type Paid, TILL, type Till } from "./till.js";

/** Ce qu'on écrit à côté d'un paiement pour pouvoir en redemander des nouvelles. */
export type Trace = { method: string; provider: string; reference: string };
/** Un paiement écrit ; `euros` : les centimes encaissés, si ce ne sont pas des FCFA. */
type Written = Trace & { euros?: number | null };
type Counter = { till: Till; provider: string; test: boolean };

/**
 * Choisit la caisse : la console dit qui encaisse Orange Money, MTN MoMo et
 * la carte. Tant qu'elle n'a aucune clé, celle du serveur (`CINETPAY_…`) sert.
 */
@Injectable()
export class CashService {
  /** Une demande fait sonner un téléphone, qui n'est pas forcément celui de la personne : peu à la fois. */
  private readonly prompts = new Limit(6);
  constructor(
    private readonly prisma: PrismaService, private readonly config: AppConfig, @Inject(TILL) private readonly spare: Till | null,
  ) {}

  private keysOf(row: PayKey) {
    return JSON.parse(open(this.config.dataKey, row.keys)) as Record<string, string>;
  }

  /** `team` : l'équipe voit aussi les comptes d'essai, où rien ne se paie vraiment. */
  private async counters(team: boolean): Promise<Partial<Record<Method, Counter>>> {
    const [routes, rows] = await Promise.all([this.prisma.payRoute.findMany(), this.prisma.payKey.findMany()]);
    if (rows.length === 0) {
      if (!this.spare) return {};
      const counter = { till: this.spare, provider: "", test: false };
      return { orange: counter, mtn: counter };
    }
    const found: Partial<Record<Method, Counter>> = {};
    for (const method of METHODS) {
      const row = rows.find(({ provider }) => provider === routes.find((one) => one.method === method)?.provider);
      if (!row || !isPayProvider(row.provider) || (row.test && !team)) continue;
      found[method] = { till: payProvider(row.provider).open(this.keysOf(row), row.test), provider: row.provider, test: row.test };
    }
    return found;
  }

  /** `direct` : se paie sans quitter Zendaya, avec un numéro de téléphone. */
  async methods(team = false): Promise<{ id: Method; test: boolean; euros: boolean; direct: boolean }[]> {
    const counters = await this.counters(team);
    return METHODS.flatMap((id) => (counters[id] ? [{ id, test: counters[id].test, euros: counters[id].till.euros === true, direct: id !== "carte" && counters[id].till.collect !== undefined }] : []));
  }

  /** Sans moyen demandé, le premier ouvert. */
  async start({ euros, ...bill }: Bill, team = false): Promise<Trace & { url: string; test: boolean; euros: number | null }> {
    const counters = await this.counters(team);
    const counter = bill.method ? counters[bill.method] : METHODS.map((id) => counters[id]).find(Boolean);
    if (!counter) throw new Refusal(503, bill.method ? "Ce moyen de paiement n'est pas ouvert." : "Le paiement en ligne n'est pas encore ouvert.");
    // La carte se demande autrement au service : il faut lui dire quand c'est le seul moyen ouvert.
    const method = bill.method ?? (counters.orange || counters.mtn ? undefined : "carte");
    const charged = counter.till.euros ? euros ?? null : null;
    const { url, reference = "" } = await counter.till.start({ ...bill, ...(method ? { method } : {}), ...(charged === null ? {} : { euros: charged }) });
    return { url, method: method ?? "", provider: counter.provider, reference, test: counter.test, euros: charged };
  }

  /** La même chose sans page à ouvrir : la demande arrive sur ce téléphone. Toujours en FCFA. */
  async collect({ euros: _, ...bill }: Bill, phone: string, userId: number, team = false): Promise<Trace & { url: null; ussd: string; test: boolean; euros: null }> {
    const counter = bill.method && bill.method !== "carte" ? (await this.counters(team))[bill.method] : undefined;
    if (!counter?.till.collect) throw new Refusal(409, "Ce moyen de paiement s'ouvre sur sa propre page. Rechargez celle-ci.");
    this.prompts.use(`compte ${userId}`);
    this.prompts.use(phone);
    const { reference, ussd, method = bill.method! } = await counter.till.collect(bill, phone);
    return { url: null, ussd, method, provider: counter.provider, reference, test: counter.test, euros: null };
  }

  /**
   * `hint` : la référence donnée par un message du service, pour un paiement
   * dont nous n'avons pas la nôtre. Elle ne vaut que si le service, interrogé,
   * confirme qu'elle paie bien cette commande.
   */
  async check(order: string, amount: number, written: Written, hint = ""): Promise<Paid> {
    const lost = written.reference === "" && written.provider === "campay" && hint !== "";
    const found = await this.ask(order, amount, lost ? { ...written, reference: hint } : written);
    return lost && found !== "payee" ? "attente" : found;
  }

  private async ask(order: string, amount: number, { provider, reference, euros }: Written): Promise<Paid> {
    const row = provider ? await this.prisma.payKey.findUnique({ where: { provider } }) : null;
    const till = row && isPayProvider(provider) ? payProvider(provider).open(this.keysOf(row), row.test) : provider ? null : this.spare;
    // Un service débranché depuis : on ne sait pas, et la suite ne doit pas en être bloquée.
    return till ? till.check(order, amount, reference, euros) : "attente";
  }

  // --- La console. Une clé enregistrée n'en ressort jamais : ses quatre derniers signes la font reconnaître. ---

  async console() {
    const [routes, rows] = await Promise.all([this.prisma.payRoute.findMany(), this.prisma.payKey.findMany()]);
    return {
      spare: rows.length === 0 && this.spare !== null,
      // À recopier chez chaque service, pour qu'il nous prévienne.
      notify: `${this.config.host}/api/payments/paid`,
      methods: METHODS.map((id) => ({ id, provider: routes.find(({ method }) => method === id)?.provider ?? null })),
      providers: Object.entries(PAY_PROVIDERS).map(([id, one]) => {
        const row = rows.find(({ provider }) => provider === id);
        const keys = row ? this.keysOf(row) : {};
        return {
          id, name: one.name, site: one.site, methods: [...one.methods], can_test: one.test === "choix", test: row?.test ?? false, ready: row !== undefined,
          fields: one.fields.map((field) => ({ id: field.id, label: field.label, end: keys[field.id]?.slice(-4) ?? null })),
        };
      }),
    };
  }

  /** Un champ vide garde la clé déjà là. */
  async setKeys(id: string, given: Record<string, unknown>, test: boolean, db: Db) {
    if (!isPayProvider(id)) throw new Refusal(404, "Ce service de paiement n'existe pas.");
    const one = payProvider(id);
    const before = await db.payKey.findUnique({ where: { provider: id } });
    const kept = before ? this.keysOf(before) : {};
    const keys = Object.fromEntries(one.fields.map((field) => {
      const typed = given[field.id];
      const value = (typeof typed === "string" ? typed.trim() : "") || kept[field.id] || "";
      if (!value) throw new Refusal(400, `Il manque : ${field.label}.`);
      if (!field.shape.test(value)) throw new Refusal(400, `${field.label} : ce n'est pas la bonne forme.`);
      return [field.id, value];
    }));
    const data = { keys: seal(this.config.dataKey, JSON.stringify(keys)), test: one.test === "choix" ? test : one.test(keys) };
    await db.payKey.upsert({ where: { provider: id }, create: { provider: id, ...data }, update: data });
    return { name: one.name, test: data.test };
  }

  async forget(id: string, db: Db) {
    const { count } = await db.payKey.deleteMany({ where: { provider: id } });
    if (count === 0) throw new Refusal(404, "Ce service n'a pas de clé.");
    await db.payRoute.deleteMany({ where: { provider: id } });
  }

  /** `null` ferme ce moyen de paiement. */
  async setRoutes(wanted: Partial<Record<Method, string | null>>, db: Db) {
    for (const method of METHODS) {
      const provider = wanted[method];
      if (provider === undefined) continue;
      if (provider === null) { await db.payRoute.deleteMany({ where: { method } }); continue; }
      if (!isPayProvider(provider) || !payProvider(provider).methods.includes(method)) throw new Refusal(400, "Ce service n'encaisse pas ce moyen de paiement.");
      if (!await db.payKey.findUnique({ where: { provider } })) throw new Refusal(409, `Ajoutez d'abord les clés de ${payProvider(provider).name}.`);
      await db.payRoute.upsert({ where: { method }, create: { method, provider }, update: { provider } });
    }
  }

  async probe(id: string) {
    const row = isPayProvider(id) ? await this.prisma.payKey.findUnique({ where: { provider: id } }) : null;
    if (!row) throw new Refusal(404, "Ce service n'a pas de clé.");
    await payProvider(id as PayProviderId).open(this.keysOf(row), row.test).probe();
  }
}
