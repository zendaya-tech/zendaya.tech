import { createServerFn } from "@tanstack/react-start";
import { day, api } from "./session.ts";

/** Les statistiques de la console, telles que l'API les compte. */

export const PERIODS = [["7", "7 jours"], ["30", "30 jours"], ["90", "3 mois"], ["365", "12 mois"]] as const;
export type Period = (typeof PERIODS)[number][0];

type Figure = { accounts: number; payments: number; revenue: number; shop: number; refused: number; requests: number; tokens: number; questions: number };
/** Sept jours, lundi d'abord, de vingt-quatre heures. */
export type Week = number[][];
type Answer = {
  by: "jour" | "mois"; points: (Figure & { at: string })[];
  askers: number; before: { accounts: number; revenue: number; requests: number };
  methods: { name: string; count: number; amount: number }[];
  plans: { name: string; retired: boolean; count: number; amount: number; active: number; trials: number }[];
  dues: { at: string; count: number }[];
  hours: { accounts: Week; payments: Week; ai: Week; since: number | null };
  models: { name: string; requests: number; tokens: number }[];
  top: { id: number; name: string; email: string; requests: number; tokens: number }[] | null;
};

const written = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(`${iso.length === 7 ? `${iso}-01` : iso}T12:00:00Z`));
const dated = <T extends { at: string }>({ at, ...one }: T) => ({
  ...one,
  name: at.length === 7 ? written(at, { month: "long", year: "numeric" }) : written(at, { weekday: "long", day: "numeric", month: "long" }),
  short: at.length === 7 ? written(at, { month: "short", year: "2-digit" }) : written(at, { day: "numeric", month: "short" }),
});

export const getFigures = createServerFn({ method: "GET" })
  .validator((input: { days: Period }) => input)
  .handler(async ({ data }) => {
    const { points, dues, hours: { since, ...hours }, ...rest } = await api<Answer>(`/admin/figures?days=${data.days}`);
    return { ...rest, points: points.map(dated), dues: dues.map(dated), hours, since: since === null ? null : day(since) };
  });
