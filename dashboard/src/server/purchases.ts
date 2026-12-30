import { createServerFn } from "@tanstack/react-start";
import type { Method, OpenMethod, PayState } from "./account.ts";
import { locale } from "./prefs.ts";
import { api, day } from "./session.ts";

/** La boutique de Zendaya, vue du compte : commander, et retrouver ses achats. */

/** `quote` : le prix du jour où l'article est entré au panier, signé par l'API. */
export type CartLine = { id: number; option: string; count: number; quote?: string };
type StoreFile = { type: string; size: number };
export type Product = { id: number; name: string; name_en: string; price: number; resale_off: number; file: StoreFile | null };

/** Les articles et leurs prix, et ce avec quoi on peut payer des fichiers. */
export const getCheckout = createServerFn({ method: "GET" }).handler(async () => {
  const [{ products }, { methods, reseller_uses: uses }] = await Promise.all([
    api<{ products: (Product & { state: string })[] }>("/store"), api<{ methods: OpenMethod[]; reseller_uses: number }>("/browser/account/purchases/methods"),
  ]);
  return { products: products.filter(({ state }) => state === "vente").map(({ id, name, name_en, price, resale_off, file }) => ({ id, name: locale().startsWith("en") ? name_en || name : name, name_en, price, resale_off, file })), methods, uses };
});

export const placeOrder = createServerFn({ method: "POST" })
  .validator((input: { key: string; cart: CartLine[]; contact: string; place: string; note: string; currency: "xaf" | "eur"; method?: Method; phone?: string; reseller: string; total: number }) => input)
  .handler(({ data }) => api<{ number: number; url: string | null; ussd: string }>("/browser/account/purchases", "POST", data));

export const getPurchaseState = createServerFn({ method: "GET" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => (await api<{ status: PayState }>(`/browser/account/purchases/${Number(data.id)}/state`)).status);

/** `message` vide : le code peut servir. */
export const checkCode = createServerFn({ method: "GET" })
  .validator((input: { code: string }) => input)
  .handler(async ({ data }) => (await api<{ message: string }>(`/browser/account/purchases/codes/${encodeURIComponent(data.code)}`)).message);

export type Purchase = {
  /** `saved` : ce que le code d'un revendeur a fait gagner. */
  id: number; date: string; total: number; saved: number; euros: number | null; status: "nouvelle" | "confirmee" | "livree" | "annulee"; pay: "sans" | "attente" | "payee" | "refusee";
  /** `url` : une demi-journée, et seulement si l'achat est confirmé. */
  /** `price` : le prix payé ; `now` : celui d'aujourd'hui ; `prices` : tous ses prix, du premier au dernier. */
  lines: { id: number; name: string; option: string; count: number; price: number; now: number | null; prices: { price: number; date: string }[]; file: (StoreFile & { url: string | null }) | null }[];
};
export type KoraApp = { name: string; amount: number; date: string };

export const getPurchases = createServerFn({ method: "GET" }).handler(async () => {
  const { purchases, apps } = await api<{ purchases: (Omit<Purchase, "date" | "lines"> & { at: number; lines: (Omit<Purchase["lines"][number], "prices"> & { prices: { price: number; at: number }[] })[] })[]; apps: (Omit<KoraApp, "date"> & { at: number })[] }>("/browser/account/purchases");
  return {
    purchases: purchases.map(({ at, lines, ...one }): Purchase => ({
      ...one, date: day(at, locale()), lines: lines.map((line) => ({ ...line, prices: line.prices.map(({ price, at: when }) => ({ price, date: day(when, locale()) })) })),
    })),
    apps: apps.map(({ at, ...one }): KoraApp => ({ ...one, date: day(at, locale()) })),
  };
});
