import { createServerFn } from "@tanstack/react-start";
import { locale } from "./prefs.ts";
import { api, day } from "./session.ts";

/** Le programme revendeur, vu du compte. */

export type Reseller = {
  state: "attente" | "valide" | "refuse" | "suspendu" | null; note: string; code: string | null; phone: string;
  /** A déjà acheté quelque chose : le programme peut s'ouvrir. */
  eligible: boolean;
  rules: { uses: number; payout: number };
  balance: { earned: number; coming: number; paid: number; asked: number; available: number } | null;
  /** `client` : le prix avec le code ; `gain` : la commission. */
  products: { id: number; name: string; price: number; client: number; gain: number; photo: string }[];
  sales: { id: number; items: string; total: number; commission: number; status: "nouvelle" | "confirmee" | "livree" | "annulee"; test: boolean; date: string }[];
  payouts: { id: number; amount: number; phone: string; state: "demande" | "paye" | "refuse"; note: string; date: string }[];
};
type Raw<T> = Omit<T, "date"> & { at: number };
type Answer = Omit<Reseller, "sales" | "payouts" | "products"> & {
  products: (Reseller["products"][number] & { name_en: string })[]; sales: Raw<Reseller["sales"][number]>[]; payouts: Raw<Reseller["payouts"][number]>[];
};

/** Les photos sont publiques : le navigateur les prend chez l'API. */
const PUBLIC = process.env.ZENDAYA_API_PUBLIC_URL || (process.env.NODE_ENV === "production" ? "https://api.zendaya.tech" : "http://127.0.0.1:3003");

export const getReseller = createServerFn({ method: "GET" }).handler(async (): Promise<Reseller> => {
  const { products, sales, payouts, ...rest } = await api<Answer>("/browser/account/reseller");
  const dated = <T extends { at: number }>({ at, ...one }: T) => ({ ...one, date: day(at, locale()) });
  return {
    ...rest, sales: sales.map(dated), payouts: payouts.map(dated),
    products: products.map(({ name_en, ...one }) => ({ ...one, name: locale().startsWith("en") ? name_en || one.name : one.name, photo: one.photo && PUBLIC + one.photo })),
  };
});

/** Les pièces partent chiffrées en route, et l'API les garde chiffrées jusqu'à sa décision. */
export const joinResellers = createServerFn({ method: "POST" })
  .validator((input: { name: string; city: string; phone: string; front: string; back: string; birth: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account/reseller", "POST", data);
  });

export const askPayout = createServerFn({ method: "POST" })
  .validator((input: { amount: number; phone: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account/reseller/payouts", "POST", data);
  });
