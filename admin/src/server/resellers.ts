import { createServerFn } from "@tanstack/react-start";
import { api, moment } from "./session.ts";

/** Le programme revendeur, côté équipe : les demandes, les revendeurs, leurs retraits. */
export type ResellerState = "attente" | "valide" | "refuse" | "suspendu";
export type Paper = "recto" | "verso" | "naissance";
export type ResellerRow = {
  /** Le numéro du compte. */
  id: number; account: string; email: string; state: ResellerState; code: string | null;
  name: string; city: string; phone: string; note: string; date: string; documents: { kind: Paper; type: string }[];
  sales: number; sold: number; earned: number; available: number;
};
export type PayoutRow = { id: number; account: number | null; name: string; amount: number; phone: string; state: "demande" | "paye" | "refuse"; note: string; date: string };

const dated = <T extends { at: number }>({ at, ...one }: T) => ({ ...one, date: moment(at) });

export const getResellers = createServerFn({ method: "GET" }).handler(async () => {
  const { resellers, payouts } = await api<{ resellers: (Omit<ResellerRow, "date"> & { at: number })[]; payouts: (Omit<PayoutRow, "date"> & { at: number })[] }>("/admin/resellers");
  return { resellers: resellers.map(dated) as ResellerRow[], payouts: payouts.map(dated) as PayoutRow[] };
});

/** Chaque regard sur une pièce s'écrit au journal, avec le nom de la personne. */
export const getPaper = createServerFn({ method: "POST" })
  .validator((input: { id: number; kind: Paper }) => input)
  .handler(({ data }) => api<{ type: string; data: string }>(`/admin/resellers/${Number(data.id)}/documents/${encodeURIComponent(data.kind)}`));

export const decideReseller = createServerFn({ method: "POST" })
  .validator((input: { id: number; state: "valide" | "refuse" | "suspendu"; note: string }) => input)
  .handler(async ({ data: { id, ...body } }) => {
    await api(`/admin/resellers/${Number(id)}`, "PUT", body);
  });

export const settlePayout = createServerFn({ method: "POST" })
  .validator((input: { id: number; state: "paye" | "refuse"; note: string }) => input)
  .handler(async ({ data: { id, ...body } }) => {
    await api(`/admin/resellers/payouts/${Number(id)}`, "PUT", body);
  });
