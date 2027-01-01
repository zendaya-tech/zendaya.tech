import { createServerFn } from "@tanstack/react-start";
import { api, moment } from "./session.ts";

/** Ce que la console règle sur zendaya.tech : la bande d'actualités, la boutique, et les addons de Kora. */

// --- La bande d'actualités ---

export type NewsFields = { text: string; text_en: string; url: string; color: string; button: boolean; label: string; label_en: string; until: string };
export type News = Omit<NewsFields, "until"> & { id: number; until: string | null; over: boolean };

export const getNews = createServerFn({ method: "GET" }).handler(async () => (await api<{ news: News[] }>("/admin/news")).news);

export const saveNews = createServerFn({ method: "POST" })
  .validator((input: NewsFields & { id: number | null }) => input)
  .handler(async ({ data: { id, ...fields } }) => {
    if (id === null) await api("/admin/news", "POST", fields);
    else await api(`/admin/news/${Number(id)}`, "PUT", fields);
  });

export const removeNews = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/news/${Number(data.id)}`, "DELETE");
  });

// --- La boutique de Zendaya ---

/** En vente ; montré avant sa sortie ; montré sans stock. */
export type ProductState = "vente" | "bientot" | "fini";
export type ProductFields = {
  name: string; name_en: string; about: string; about_en: string; category: string;
  price: number; options: string[]; stock: number | null; hidden: boolean; state: ProductState;
  /** Avec un code de revendeur : la réduction du client et la commission, en pour cent. */
  resale_off: number; resale_cut: number;
};
/** `file` : ce qui se télécharge après l'achat. */
export type Product = ProductFields & { id: number; photo: string; file: { type: string; size: number } | null; prices: { price: number; date: string }[] };
export type PurchaseStatus = "nouvelle" | "confirmee" | "livree" | "annulee";
export type Purchase = {
  id: number; name: string; contact: string; place: string; note: string; total: number; euros: number | null; status: PurchaseStatus; date: string;
  /** Payée en ligne ; `test` : sur un compte d'essai. `account` : le numéro du compte, s'il y en a un. */
  paid: boolean; test: boolean; account: number | null;
  lines: { name: string; option: string; count: number; price: number }[];
  /** Le compte du revendeur, ce que son code a fait gagner au client, et sa commission. */
  reseller: number | null; saved: number; commission: number;
};

/** Les photos sont publiques : le navigateur les prend chez l'API. */
const PUBLIC = process.env.ZENDAYA_API_PUBLIC_URL || (process.env.NODE_ENV === "production" ? "https://api.zendaya.tech" : "http://127.0.0.1:3003");

export const getStore = createServerFn({ method: "GET" }).handler(async () => {
  const { products, purchases } = await api<{ products: (Omit<Product, "prices"> & { prices: { price: number; at: number }[] })[]; purchases: (Omit<Purchase, "date"> & { at: number })[] }>("/admin/store");
  return {
    products: products.map((one): Product => ({ ...one, photo: one.photo && PUBLIC + one.photo, prices: one.prices.map(({ price, at }) => ({ price, date: moment(at) })) })),
    purchases: purchases.map(({ at, ...one }): Purchase => ({ ...one, date: moment(at) })),
  };
});

export const saveProduct = createServerFn({ method: "POST" })
  .validator((input: ProductFields & { id: number | null; photo: string; file?: string }) => input)
  .handler(async ({ data: { id, ...fields } }) => {
    if (id === null) await api("/admin/store/products", "POST", fields);
    else await api(`/admin/store/products/${Number(id)}`, "PUT", fields);
  });

/** Un fichier à vendre part par morceaux : une coupure ne fait pas tout recommencer. */
export const beginFile = createServerFn({ method: "POST" })
  .validator((input: { name: string; size: number }) => input)
  .handler(({ data }) => api<{ id: string }>("/admin/store/files", "POST", data));

export const sendPart = createServerFn({ method: "POST" })
  .validator((input: { id: string; at: number; data: string }) => input)
  .handler(({ data: { id, ...part } }) => api<{ received: number }>(`/admin/store/files/${encodeURIComponent(id)}`, "PUT", part));

export const removeProduct = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/store/products/${Number(data.id)}`, "DELETE");
  });

export const movePurchase = createServerFn({ method: "POST" })
  .validator((input: { id: number; status: PurchaseStatus }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/store/orders/${Number(data.id)}`, "PUT", { status: data.status });
  });

// --- Les addons de Kora ---

export type AddonFields = { id: string; name: string; about: string; version: string; price: number; types: string[]; color: string; icon: string };
/** `fixed` : il arrive avec le serveur, la console ne peut que le montrer. */
export type Addon = AddonFields & { author: string; ours: boolean; fixed: boolean; sales: number };

export const publishAddon = createServerFn({ method: "POST" })
  .validator((input: AddonFields & { zip: string }) => input)
  .handler(async ({ data }) => {
    await api("/admin/addons", "POST", data);
  });

export const removeAddon = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/addons/${encodeURIComponent(data.id)}`, "DELETE");
  });
