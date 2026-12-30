/**
 * Les caisses : CamPay, Stripe et CinetPay. Chacune ouvre une page de
 * paiement chez elle, puis dit si l'argent est arrivé. CamPay sait aussi
 * demander l'argent au téléphone : la personne reste sur Zendaya et valide
 * chez son opérateur. Aucun numéro de carte ni code Mobile Money ne passe par nous.
 */
import { Logger } from "@nestjs/common";
import { Refusal } from "../common/refusal.js";

/** Ce avec quoi la personne paie. */
export const METHODS = ["orange", "mtn", "carte"] as const;
export type Method = (typeof METHODS)[number];

/** `method` : vide quand Kora ne l'a pas demandé ; c'est alors du Mobile Money. */
/** `euros` : le prix en centimes, seulement pour une caisse qui sait les encaisser. */
export type Bill = { order: string; amount: number; euros?: number; what: string; method?: Method; notify: string; back: string };
/** La page où payer, et le numéro que le service donne à ce paiement. */
export type Started = { url: string; reference?: string };
/** Une demande partie vers un téléphone. `ussd` : ce qu'on compose si rien n'arrive. */
export type Asked = { reference: string; ussd: string; method?: Method };
export type Paid = "payee" | "refusee" | "attente";

/** La caisse posée par le serveur (`CINETPAY_…`). Les essais en mettent une fausse à la place. */
export const TILL = Symbol("Till");
export interface Till {
  /** Elle encaisse aussi des euros. */
  readonly euros?: true;
  start(bill: Bill): Promise<Started>;
  /** Demander l'argent à ce numéro (« 2376… »), sans quitter Zendaya. Absent : ce service ne sait pas le faire. */
  collect?(bill: Bill, phone: string): Promise<Asked>;
  /** Demandé au service : ce que dit un message reçu ne suffit jamais. */
  check(order: string, amount: number, reference: string, euros?: number | null): Promise<Paid>;
  /** Lève une erreur si les clés sont refusées. */
  probe(): Promise<void>;
}

const log = new Logger("Caisse");
const silent = () => new Refusal(502, "Le service de paiement ne répond pas. Réessayez dans un instant.");
const refused = () => new Refusal(409, "Ce service refuse les clés.");

type Reply = { status: number; body: Record<string, unknown> };
async function ask(url: string, init: RequestInit): Promise<Reply> {
  try {
    const response = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(15_000) });
    return { status: response.status, body: await response.json().catch(() => ({})) as Reply["body"] };
  } catch {
    throw silent();
  }
}

/** Seulement une vraie page en https ; sinon, le journal garde la réponse du service, jamais les clés. */
function page(name: string, url: unknown, status: number, why: unknown): string {
  if (typeof url === "string" && url.startsWith("https://")) return url;
  log.error(`${name} n'ouvre pas de paiement (${status}) : ${String(why ?? "sans raison").slice(0, 200)}`);
  throw new Refusal(502, "Le paiement n'a pas pu commencer.");
}

/** https://docs.cinetpay.com */
export class CinetPay implements Till {
  #keys: { key: string; site: string };
  #host = "https://api-checkout.cinetpay.com";
  constructor(keys: { key: string; site: string }) {
    this.#keys = keys;
  }

  #ask(path: string, body: Record<string, unknown>) {
    return ask(this.#host + path, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ apikey: this.#keys.key, site_id: this.#keys.site, ...body }),
    });
  }

  async start({ order, amount, what, notify, back }: Bill): Promise<Started> {
    const { status, body } = await this.#ask("/v2/payment", {
      transaction_id: order, amount, currency: "XAF", description: what.replace(/[^\p{L}\d ]/gu, " ").slice(0, 100),
      notify_url: notify, return_url: back, channels: "MOBILE_MONEY", lang: "fr",
    });
    return { url: page("CinetPay", (body.data as { payment_url?: string } | null)?.payment_url, status, body.description ?? body.message) };
  }

  async check(order: string, amount: number): Promise<Paid> {
    const { body } = await this.#ask("/v2/payment/check", { transaction_id: order });
    const data = body.data as { status?: string; amount?: string | number; currency?: string } | null | undefined;
    if (body.code === "00" && data?.status === "ACCEPTED")
      return Number(data.amount) >= amount && (data.currency ?? "XAF") === "XAF" ? "payee" : "refusee";
    return data?.status === "REFUSED" ? "refusee" : "attente";
  }

  /** Un paiement qui n'existe pas : seule la réponse sur les clés compte. */
  async probe() {
    const { body } = await this.#ask("/v2/payment/check", { transaction_id: "essai-des-cles" });
    // 609 : clé inconnue ; 613 : site inconnu.
    if (["609", "613"].includes(String(body.code))) throw refused();
  }
}

/** Nos numéros sont des UUID sans tirets ; CamPay les veut avec. */
const dashed = (order: string) => order.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

/** https://documenter.getpostman.com/view/2391374/T1LV8PVA */
export class CamPay implements Till {
  #token: string;
  #host: string;
  constructor(token: string, test: boolean) {
    [this.#token, this.#host] = [token, test ? "https://demo.campay.net" : "https://www.campay.net"];
  }

  #ask(path: string, body?: Record<string, unknown>) {
    return ask(`${this.#host}/api${path}`, {
      method: body ? "POST" : "GET",
      headers: { authorization: `Token ${this.#token}`, "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }

  async start({ order, amount, what, method, back }: Bill): Promise<Started> {
    const { status, body } = await this.#ask("/get_payment_link/", {
      amount: String(amount), currency: "XAF", description: what.slice(0, 100), external_reference: dashed(order),
      redirect_url: back, failure_redirect_url: back, payment_options: method === "carte" ? "CARD" : "MOMO", payer_can_pay_more: "no",
    });
    const url = page("CamPay", body.link, status, body.message ?? body.detail);
    if (typeof body.reference !== "string" || !body.reference) throw new Refusal(502, "Le paiement n'a pas pu commencer.");
    return { url, reference: body.reference };
  }

  /**
   * L'opérateur envoie une demande au téléphone. Si CamPay ne répond pas
   * clairement, la demande a pu partir quand même : on garde le paiement en
   * attente, sans référence, et son message nous la donnera.
   */
  async collect({ order, amount, what }: Bill, phone: string): Promise<Asked> {
    const unsure = { reference: "", ussd: "" };
    const reply = await this.#ask("/collect/", {
      amount: String(amount), currency: "XAF", from: phone, description: what.slice(0, 100), external_reference: dashed(order), external_user: "",
    }).catch(() => null);
    if (!reply || reply.status >= 500) return unsure;
    const { status, body } = reply;
    if (typeof body.reference === "string" && body.reference) {
      const operator = String(body.operator ?? "").toLowerCase();
      const ussd = String(body.ussd_code ?? "");
      return {
        reference: body.reference, ussd: /^[*#\d]{3,20}$/.test(ussd) ? ussd : "",
        ...(operator === "mtn" || operator === "orange" ? { method: operator } : {}),
      };
    }
    const why = JSON.stringify(body);
    if (/ER10[12]/.test(why)) throw new Refusal(400, "Ce numéro n'a pas Orange Money ni MTN MoMo.");
    log.error(`CamPay refuse la demande (${status}) : ${why.slice(0, 200)}`);
    throw new Refusal(502, "Le paiement n'a pas pu commencer.");
  }

  async check(order: string, amount: number, reference: string): Promise<Paid> {
    if (!reference) return "attente";
    const { status, body } = await this.#ask(`/transaction/${encodeURIComponent(reference)}/`);
    // Tant que la personne n'a rien tenté sur la page, CamPay ne connaît pas ce numéro.
    if (status !== 200) return "attente";
    if (body.status === "FAILED") return "refusee";
    if (body.status !== "SUCCESSFUL") return "attente";
    return Number(body.amount) >= amount && body.currency === "XAF" && body.external_reference === dashed(order) ? "payee" : "refusee";
  }

  async probe() {
    if ((await this.#ask("/balance/")).status !== 200) throw refused();
  }
}

/** https://docs.stripe.com/api/checkout/sessions */
export class Stripe implements Till {
  readonly euros = true;
  #secret: string;
  constructor(secret: string) {
    this.#secret = secret;
  }

  #ask(path: string, form?: Record<string, string>) {
    return ask(`https://api.stripe.com/v1${path}`, {
      method: form ? "POST" : "GET",
      headers: { authorization: `Bearer ${this.#secret}` },
      ...(form ? { body: new URLSearchParams(form) } : {}),
    });
  }

  async start({ order, amount, euros, what, back }: Bill): Promise<Started> {
    // Le franc CFA n'a pas de centimes chez Stripe : 2 500 veut dire 2 500 FCFA. L'euro en a : 599 veut dire 5,99 €.
    const { status, body } = await this.#ask("/checkout/sessions", {
      mode: "payment", client_reference_id: order, success_url: back, cancel_url: back, "payment_method_types[0]": "card",
      "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": euros ? "eur" : "xaf",
      "line_items[0][price_data][unit_amount]": String(euros ?? amount), "line_items[0][price_data][product_data][name]": what.slice(0, 100),
    });
    const url = page("Stripe", body.url, status, (body.error as { message?: string } | undefined)?.message);
    return { url, reference: String(body.id) };
  }

  async check(order: string, amount: number, reference: string, euros?: number | null): Promise<Paid> {
    if (!reference) return "attente";
    const { status, body } = await this.#ask(`/checkout/sessions/${encodeURIComponent(reference)}`);
    if (status !== 200) return "attente";
    if (body.payment_status === "paid")
      return Number(body.amount_total) >= (euros ?? amount) && body.currency === (euros == null ? "xaf" : "eur") && body.client_reference_id === order ? "payee" : "refusee";
    return body.status === "expired" ? "refusee" : "attente";
  }

  async probe() {
    if ((await this.#ask("/balance")).status !== 200) throw refused();
  }
}
