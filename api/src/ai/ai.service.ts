import { once } from "node:events";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { Response } from "express";
import { open, seal } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { PlansService } from "../plans/plans.service.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";
import { Meter, outgoing, PUBLIC_MODEL } from "./dialect.js";
import { type Dialect, isProvider, PROVIDERS, type ProviderId, providerOf } from "./providers.js";

/** Comment joindre un fournisseur : un essai met le sien. */
export const UPSTREAM = Symbol("UPSTREAM");
export type Upstream = (url: string, init: RequestInit) => Promise<globalThis.Response>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Des questions d'un même compte en même temps : une page se traduit par morceaux. */
const TOGETHER = 4;
const TOO_LONG = 10 * 60_000;

/** Le jour change à minuit, heure de Douala (UTC+1 toute l'année) ; la semaine, le lundi. */
const today = () => new Date(Math.floor((Date.now() + HOUR) / DAY) * DAY);
const monday = () => new Date(today().getTime() - ((today().getUTCDay() + 6) % 7) * DAY);
const nextMonday = () => monday().getTime() + 7 * DAY - HOUR;

/** L'IA du compte Zendaya : la clé reste ici, et chacun a sa part de la semaine. */
@Injectable()
export class AiService {
  private readonly logger = new Logger("Ia");
  private readonly running = new Map<number, number>();
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfig,
    private readonly plans: PlansService,
    @Inject(UPSTREAM) private readonly upstream: Upstream,
  ) {}

  // --- La part de chacun ---

  async usage(userId: number) {
    const [settings, enjoyed, spent] = await Promise.all([
      this.settings(), this.plans.enjoyed(userId),
      this.prisma.aiUsage.aggregate({ where: { userId, day: { gte: monday() } }, _sum: { tokens: true, forgiven: true } }),
    ]);
    return {
      subscribed: enjoyed !== null, used: Number((spent._sum.tokens ?? 0n) - (spent._sum.forgiven ?? 0n)),
      // Une offre ne donne jamais moins que l'usage gratuit.
      limit: Math.max(settings.freeWeekly, enjoyed?.plan.aiWeekly ?? 0), resets_at: nextMonday(), model: PUBLIC_MODEL,
    };
  }

  /** Rend toute sa part à un compte, ou à tous. Les statistiques gardent ce qui a servi. Dit combien de comptes y gagnent. */
  async reset(userId: number | null, db: Db): Promise<number> {
    const rows = await db.$queryRaw<{ user_id: number }[]>`
      UPDATE ai_usage SET forgiven = tokens
      WHERE day >= ${monday()}::date AND forgiven < tokens AND (${userId}::int IS NULL OR user_id = ${userId}::int) RETURNING user_id`;
    return new Set(rows.map((row) => row.user_id)).size;
  }

  private async mayAsk(userId: number) {
    const { subscribed, used, limit } = await this.usage(userId);
    if (used < limit) return;
    throw new Refusal(402, subscribed
      ? "Tu as utilisé 100 % de ton IA de la semaine. Elle revient lundi."
      : "Tu as utilisé 100 % de ton IA gratuite de la semaine. Elle revient lundi, ou tout de suite avec un abonnement Zendaya.", "quota");
  }

  private async spend(userId: number, tokens: number, model: string) {
    // D'un seul geste : deux réponses finies ensemble comptent toutes les deux.
    await this.prisma.$transaction([
      this.prisma.$executeRaw`
        INSERT INTO ai_usage (user_id, day, tokens, requests) VALUES (${userId}, ${today()}::date, ${tokens}, 1)
        ON CONFLICT (user_id, day) DO UPDATE SET tokens = ai_usage.tokens + EXCLUDED.tokens, requests = ai_usage.requests + 1`,
      this.hour("compte", model, tokens),
    ]);
  }

  /** Pour les statistiques : à quelle heure, avec quel modèle, jamais pour qui. */
  private hour(source: "compte" | "site", model: string, tokens: number) {
    return this.prisma.$executeRaw`
      INSERT INTO ai_hours (hour, source, model, tokens, requests) VALUES (date_trunc('hour', now()), ${source}, ${model}, ${tokens}, 1)
      ON CONFLICT (hour, source, model) DO UPDATE SET tokens = ai_hours.tokens + EXCLUDED.tokens, requests = ai_hours.requests + 1`;
  }

  // --- Répondre ---

  async answer(dialect: Dialect, userId: number, asked: unknown, response: Response) {
    const together = this.running.get(userId) ?? 0;
    if (together >= TOGETHER) throw new Refusal(429, "Trop de questions en même temps. Attends la fin d'une réponse.");
    this.running.set(userId, together + 1);
    try {
      await this.mayAsk(userId);
      await this.relay(dialect, userId, asked, response);
    } finally {
      const left = (this.running.get(userId) ?? 1) - 1;
      if (left > 0) this.running.set(userId, left);
      else this.running.delete(userId);
    }
  }

  private async relay(dialect: Dialect, userId: number, asked: unknown, response: Response) {
    const { id, key, model } = await this.active();
    const body = JSON.stringify(outgoing(dialect, asked, providerOf(id), model));
    const stop = new AbortController();
    // La personne est partie : inutile de payer la suite.
    response.once("close", () => stop.abort());
    const answer = await this.call(id, dialect, key, body, stop.signal);
    if (!answer.ok) throw await this.explain(id, answer);

    const meter = new Meter(dialect, body.length);
    // Compté avant la fin de la réponse : la question suivante en tient compte.
    const spend = (cut: boolean) => this.spend(userId, meter.total(cut), model);
    let said: Record<string, unknown> | undefined;
    try {
      if (answer.headers.get("content-type")?.includes("text/event-stream")) {
        response.status(200).set({ "content-type": "text/event-stream; charset=utf-8", "x-accel-buffering": "no" });
        response.flushHeaders();
        await this.pour(answer, meter, response, stop.signal);
      } else {
        said = meter.see(await answer.json() as Record<string, unknown>);
      }
    } catch (error) {
      if (!stop.signal.aborted) this.logger.warn(`${id} : réponse coupée, ${String(error)}`);
      await spend(true);
      // Un flux commencé ne peut plus dire son erreur : la coupure la dit.
      if (response.headersSent) return void response.destroy();
      throw new Refusal(502, "La réponse a été coupée. Réessaie.");
    }
    await spend(false);
    if (said) response.status(200).json(said);
    else response.end();
  }

  private async pour(answer: globalThis.Response, meter: Meter, response: Response, signal: AbortSignal) {
    const decoder = new TextDecoder();
    let rest = "";
    const write = async (text: string) => {
      if (text && !response.write(text)) await once(response, "drain", { signal });
    };
    for await (const bytes of answer.body as unknown as AsyncIterable<Uint8Array>) {
      const lines = (rest + decoder.decode(bytes, { stream: true })).split("\n");
      rest = lines.pop()!;
      await write(lines.map((line) => `${meter.line(line)}\n`).join(""));
    }
    await write(meter.line(rest + decoder.decode()));
  }

  private call(id: ProviderId, dialect: Dialect, key: string, body: string, signal: AbortSignal) {
    return this.upstream(providerOf(id).urls[dialect], {
      method: "POST", body, redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(TOO_LONG)]),
      headers: { "content-type": "application/json", authorization: `Bearer ${key}`, "anthropic-version": "2023-06-01" },
    }).catch((error: unknown) => {
      if (!signal.aborted) this.logger.error(`${id} injoignable : ${String(error)}`);
      throw new Refusal(503, "L'IA de Zendaya ne répond pas. Réessaie dans un instant.");
    });
  }

  /** Le détail va au journal du serveur : il peut parler du compte de Zendaya. */
  private async explain(id: ProviderId, answer: globalThis.Response): Promise<Refusal> {
    const detail = (await answer.text().catch(() => "")).slice(0, 500);
    this.logger.error(`${id} répond ${answer.status} : ${detail}`);
    if (answer.status === 413) return new Refusal(413, "Cette conversation est trop lourde.");
    if (answer.status === 400 || answer.status === 422) return new Refusal(400, "L'IA n'a pas compris cette demande.");
    if (answer.status === 429 || answer.status >= 500) return new Refusal(503, "L'IA de Zendaya est surchargée. Réessaie dans un instant.");
    return new Refusal(403, "L'IA de Zendaya est en panne. L'équipe doit vérifier son fournisseur.", "provider");
  }

  // --- zendaya.tech : une question, sans compte ---

  /** Une réponse entière, courte, payée par Zendaya : le nombre par jour est limité. */
  async once(system: string, question: string): Promise<string> {
    const { siteDaily } = await this.settings();
    if (siteDaily === 0) throw new Refusal(403, "L'IA de Zendaya n'est pas encore ouverte.", "closed");
    const { id, key, model } = await this.active();
    // Compté d'abord, d'un seul geste : cent questions à la fois ne passent pas la limite.
    const counted = await this.prisma.$executeRaw`
      INSERT INTO site_questions (day, asked) VALUES (${today()}::date, 1)
      ON CONFLICT (day) DO UPDATE SET asked = site_questions.asked + 1 WHERE site_questions.asked < ${siteDaily}`;
    if (counted === 0) throw new Refusal(429, "L'IA a répondu à beaucoup de questions aujourd'hui. Elle revient demain.", "quota");

    const messages = [{ role: "system", content: system }, { role: "user", content: question }];
    const body = JSON.stringify(outgoing("openai", { messages, max_tokens: 2_000 }, providerOf(id), model));
    const answer = await this.call(id, "openai", key, body, AbortSignal.timeout(60_000));
    if (!answer.ok) throw await this.explain(id, answer);
    const meter = new Meter("openai", body.length);
    const said = meter.see(await answer.json().catch(() => ({})) as Record<string, unknown>);
    const tokens = meter.total(false);
    await this.prisma.$transaction([
      this.prisma.siteQuestions.update({ where: { day: today() }, data: { tokens: { increment: tokens } } }), this.hour("site", model, tokens),
    ]);
    const text = (said as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) throw new Refusal(502, "L'IA n'a pas trouvé de réponse. Réessaie.");
    return text.trim();
  }

  // --- La console ---

  private async settings(db: Db = this.prisma) {
    return db.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  }

  private async active() {
    const { provider } = await this.settings();
    const row = await this.prisma.aiKey.findUnique({ where: { provider } });
    if (!row || !isProvider(provider)) throw new Refusal(403, "L'IA de Zendaya n'est pas encore ouverte.", "closed");
    return { id: provider, key: open(this.config.dataKey, row.key), model: row.model };
  }

  /** La clé n'en ressort jamais : ses quatre dernières lettres suffisent à la reconnaître. */
  async console() {
    const [settings, rows, spent, week, site] = await Promise.all([
      this.settings(), this.prisma.aiKey.findMany(),
      this.prisma.aiUsage.aggregate({ where: { day: today() }, _count: true, _sum: { tokens: true, requests: true } }),
      this.prisma.aiUsage.aggregate({ where: { day: { gte: monday() } }, _sum: { tokens: true } }),
      this.prisma.siteQuestions.findUnique({ where: { day: today() } }),
    ]);
    return {
      site: { limit: settings.siteDaily, asked: site?.asked ?? 0, tokens: Number(site?.tokens ?? 0) },
      active: settings.provider, free: settings.freeWeekly, week: Number(week._sum.tokens ?? 0),
      today: { accounts: spent._count, tokens: Number(spent._sum.tokens ?? 0), requests: spent._sum.requests ?? 0 },
      providers: Object.entries(PROVIDERS).map(([id, { name, models, keys }]) => {
        const row = rows.find((one) => one.provider === id);
        return { id, name, models, keys, model: row?.model ?? models[0]!.id, key: row ? open(this.config.dataKey, row.key).slice(-4) : null };
      }),
    };
  }

  async setLimits(provider: string, free: number, siteDaily: number | undefined, db: Db) {
    if (!isProvider(provider)) throw new Refusal(404, "Ce fournisseur n'existe pas.");
    if (!await db.aiKey.findUnique({ where: { provider } })) throw new Refusal(409, "Ajoutez d'abord la clé de ce fournisseur.");
    await db.aiSettings.update({ where: { id: 1 }, data: { provider, freeWeekly: free, siteDaily } });
  }

  /** Sans clé, seul le modèle change. */
  async setProvider(id: string, key: string, model: string, db: Db) {
    if (!isProvider(id)) throw new Refusal(404, "Ce fournisseur n'existe pas.");
    if (!providerOf(id).models.some((one) => one.id === model)) throw new Refusal(400, "Ce modèle n'existe pas.");
    if (key) {
      const sealed = seal(this.config.dataKey, key);
      await db.aiKey.upsert({ where: { provider: id }, create: { provider: id, key: sealed, model }, update: { key: sealed, model } });
    } else {
      const { count } = await db.aiKey.updateMany({ where: { provider: id }, data: { model } });
      if (count === 0) throw new Refusal(400, "Il manque : la clé.");
    }
  }

  async forgetKey(id: string, db: Db) {
    const { count } = await db.aiKey.deleteMany({ where: { provider: id } });
    if (count === 0) throw new Refusal(404, "Ce fournisseur n'a pas de clé.");
  }

  /** Une toute petite question, pour savoir si la clé marche. */
  async tryKey(id: string) {
    const row = isProvider(id) ? await this.prisma.aiKey.findUnique({ where: { provider: id } }) : null;
    if (!row || !isProvider(id)) throw new Refusal(404, "Ce fournisseur n'a pas de clé.");
    const body = JSON.stringify({ model: row.model, max_tokens: 16, messages: [{ role: "user", content: "Dis oui." }] });
    const key = open(this.config.dataKey, row.key);
    for (const dialect of ["openai", "anthropic"] as const) {
      const answer = await this.call(id, dialect, key, body, AbortSignal.timeout(60_000));
      if (answer.ok) { await answer.body?.cancel(); continue; }
      await this.explain(id, answer);
      throw new Refusal(409, answer.status === 401 || answer.status === 403 ? "Ce fournisseur refuse la clé."
        : answer.status === 402 ? "La clé est bonne, mais ce compte n'a plus de crédit."
        : `Ce fournisseur répond par une erreur (${answer.status}).`);
    }
  }
}
