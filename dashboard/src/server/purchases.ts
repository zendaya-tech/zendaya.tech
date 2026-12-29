import { createServerFn } from "@tanstack/react-start";
import type { Method, OpenMethod } from "./account.ts";
import { locale } from "./prefs.ts";
import { api, day } from "./session.ts";

/** La boutique de Zendaya, vue du compte : commander, et retrouver ses achats. */

export type CartLine = { id: number; option: string; count: number };
type StoreFile = { type: string; size: number };
export type Product = { id: number; name: string; name_en: string; price: number; file: StoreFile | null };

/** Les articles et leurs prix, et ce avec quoi on peut payer des fichiers. */
export const getCheckout = createServerFn({ method: "GET" }).handler(async () => {
  const [{ products }, { methods }] = await Promise.all([
    api<{ products: Product[] }>("/store"), api<{ methods: OpenMethod[] }>("/browser/account/purchases/methods"),
  ]);
  return { products: products.map(({ id, name, name_en, price, file }) => ({ id, name: locale().startsWith("en") ? name_en || name : name, name_en, price, file })), methods };
});

export const placeOrder = createServerFn({ method: "POST" })
  .validator((input: { key: string; cart: CartLine[]; contact: string; place: string; note: string; currency: "xaf" | "eur"; method?: Method }) => input)
  .handler(({ data }) => api<{ number: number; url: string | null }>("/browser/account/purchases", "POST", data));

export type Purchase = {
  id: number; date: string; total: number; euros: number | null; status: "nouvelle" | "confirmee" | "livree" | "annulee"; pay: "sans" | "attente" | "payee" | "refusee";
  /** `url` : une demi-journée, et seulement si l'achat est confirmé. */
  lines: { id: number; name: string; option: string; count: number; file: (StoreFile & { url: string | null }) | null }[];
};
export type KoraApp = { name: string; amount: number; date: string };

export const getPurchases = createServerFn({ method: "GET" }).handler(async () => {
  const { purchases, apps } = await api<{ purchases: (Omit<Purchase, "date"> & { at: number })[]; apps: (Omit<KoraApp, "date"> & { at: number })[] }>("/browser/account/purchases");
  return {
    purchases: purchases.map(({ at, ...one }): Purchase => ({ ...one, date: day(at, locale()) })),
    apps: apps.map(({ at, ...one }): KoraApp => ({ ...one, date: day(at, locale()) })),
  };
});
