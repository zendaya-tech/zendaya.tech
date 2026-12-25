/**
 * Le paiement par MTN ou Orange Money, avec CinetPay. Sans les clés du
 * compte marchand, il est fermé : les applications payantes se montrent mais
 * ne s'achètent pas.
 */

import { Refusal } from "./http.ts";

export type Bill = { order: string; amount: number; what: string; notify: string; back: string };
export type Paid = "payee" | "refusee" | "attente";

export interface Till {
  /** La page où payer. */
  start(bill: Bill): Promise<string>;
  /** Demandé au fournisseur : ce que dit un message reçu ne suffit jamais. */
  check(order: string, amount: number): Promise<Paid>;
}

type Answer = { code?: string; data?: { payment_url?: string; status?: string; amount?: string | number; currency?: string } | null };

export class CinetPay implements Till {
  #key: string;
  #site: string;
  #host: string;
  constructor(key: string, site: string, host = "https://api-checkout.cinetpay.com") {
    [this.#key, this.#site, this.#host] = [key, site, host];
  }

  async #ask(path: string, body: Record<string, unknown>): Promise<Answer> {
    try {
      const response = await fetch(this.#host + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ apikey: this.#key, site_id: this.#site, ...body }),
        signal: AbortSignal.timeout(15_000),
      });
      return await response.json() as Answer;
    } catch {
      throw new Refusal(502, "Le service de paiement ne répond pas. Réessaie dans un instant.");
    }
  }

  async start({ order, amount, what, notify, back }: Bill): Promise<string> {
    const { data } = await this.#ask("/v2/payment", {
      transaction_id: order, amount, currency: "XAF", description: what.replace(/[^\p{L}\d ]/gu, " ").slice(0, 100),
      notify_url: notify, return_url: back, channels: "MOBILE_MONEY", lang: "fr",
    });
    const url = data?.payment_url;
    if (typeof url !== "string" || !url.startsWith("https://")) throw new Refusal(502, "Le paiement n'a pas pu commencer.");
    return url;
  }

  async check(order: string, amount: number): Promise<Paid> {
    const { code, data } = await this.#ask("/v2/payment/check", { transaction_id: order });
    if (code === "00" && data?.status === "ACCEPTED")
      return Number(data.amount) >= amount && (data.currency ?? "XAF") === "XAF" ? "payee" : "refusee";
    return data?.status === "REFUSED" ? "refusee" : "attente";
  }
}

/** Les clés viennent du serveur, jamais du dépôt. */
export function tillFromEnv(): Till | null {
  const { CINETPAY_APIKEY, CINETPAY_SITE_ID } = process.env;
  return CINETPAY_APIKEY && CINETPAY_SITE_ID ? new CinetPay(CINETPAY_APIKEY, CINETPAY_SITE_ID) : null;
}
