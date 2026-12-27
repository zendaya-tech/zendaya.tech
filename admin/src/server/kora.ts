import { createServerFn } from "@tanstack/react-start";
import { api, moment } from "./session.ts";

/** Qui télécharge Kora et qui y relie son compte : l'API ne répond qu'à l'administrateur. */

type Who = { id: number; name: string; email: string };
export type KoraSummary = {
  downloads: number; recent: number; accounts: number; active: number; connected: number;
  published: { version: string; count: number }[] | null;
  days: { name: string; short: string; downloads: number; accounts: number }[];
};
export type KoraDownload = { id: number; date: string; about: string; user: Who | null };
export type KoraAccount = { user: Who; device: string; since: string; seen: string; devices: number };
export type KoraList = { q?: string; page?: number };

const written = (iso: string, month: "long" | "short") =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month, timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const query = ({ q = "", page = 0 }: KoraList) => new URLSearchParams({ q, page: String(page) });

export const getKora = createServerFn({ method: "GET" }).handler(async (): Promise<KoraSummary> => {
  const { days, ...rest } = await api<Omit<KoraSummary, "days"> & { days: { day: string; downloads: number; accounts: number }[] }>("/admin/kora");
  return { ...rest, days: days.map(({ day, ...counts }) => ({ ...counts, name: written(day, "long"), short: written(day, "short") })) };
});

export const getKoraDownloads = createServerFn({ method: "GET" })
  .validator((input: KoraList) => input)
  .handler(async ({ data }) => {
    const { downloads, total, size } = await api<{
      downloads: { id: number; at: number; version: string; system: string; zone: string; source: string; user: Who | null }[]; total: number; size: number;
    }>(`/admin/kora/downloads?${query(data)}`);
    return {
      total, pages: Math.max(1, Math.ceil(total / size)),
      rows: downloads.map(({ id, at, version, system, zone, source, user }): KoraDownload => ({
        id, user, date: moment(at),
        about: [`Kora ${version}`, system && `depuis ${system}`, zone.replaceAll("_", " "), source && `venu de ${source}`].filter(Boolean).join(" · "),
      })),
    };
  });

export const getKoraAccounts = createServerFn({ method: "GET" })
  .validator((input: KoraList) => input)
  .handler(async ({ data }) => {
    const { accounts, total, size } = await api<{
      accounts: { user: Who; device: string; first_at: number; last_at: number; devices: number }[]; total: number; size: number;
    }>(`/admin/kora/accounts?${query(data)}`);
    return {
      total, pages: Math.max(1, Math.ceil(total / size)),
      rows: accounts.map(({ user, device, first_at, last_at, devices }): KoraAccount => ({ user, device, devices, since: moment(first_at), seen: moment(last_at) })),
    };
  });
