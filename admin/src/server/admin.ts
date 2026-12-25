import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { api, clearSession, day, enter, moment } from "./session.ts";

/**
 * La console, côté serveur. Chaque appel porte la session de l'opérateur :
 * c'est l'API qui vérifie son rôle, à chaque fois, et qui tient le journal.
 */

export const signIn = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string; otp: string }) => input)
  .handler(({ data }) => enter("/admin/auth/sign-in", { ...data, device: "la console" }));

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  await api("/browser/auth/logout", "POST").catch(() => null);
  clearSession();
});

// --- Opérateur et chiffres ---

type Card = {
  id: number; name: string; email: string; created_at: number;
  admin: boolean; owner: boolean; suspended: boolean; two_factor: boolean; email_verified: boolean;
  subscription: { plan: string; started_at: number; renews_at: number | null } | null;
};
type Detail = Card & { sessions: number; apps: { id: string; name: string; scopes: string[]; created_at: number }[] };

export type Operator = { id: number; name: string; email: string; initials: string; twoFactor: boolean };

export const getOperator = createServerFn({ method: "GET" }).handler(async (): Promise<Operator> => {
  const me = await api<Card>("/admin/me").catch((error: unknown) => {
    // Le rôle a pu être retiré depuis la connexion : on sort proprement.
    if (error instanceof Error && error.message.startsWith("Réservé")) {
      clearSession();
      throw redirect({ to: "/connexion" });
    }
    throw error;
  });
  const parts = me.name.split(/\s+/).filter(Boolean);
  const initials = (parts.length > 1 ? parts[1][0] + parts[0][0] : me.name.slice(0, 2)).toUpperCase();
  return { id: me.id, name: me.name, email: me.email, initials, twoFactor: me.two_factor };
});

export const getMetrics = createServerFn({ method: "GET" }).handler(() =>
  api<Record<
    "accounts" | "new_accounts" | "suspended" | "active" | "clients" | "subscriptions" | "overdue" | "waiting" | "revenue", number
  >>("/admin/metrics"),
);

// --- Comptes ---

export type User = Omit<Card, "created_at" | "subscription"> & {
  createdAt: string;
  subscription: { plan: string; since: string; due: string | null; dueDay: string; overdue: boolean } | null;
};

const told = ({ created_at, subscription: sub, ...user }: Card): User => ({
  ...user,
  createdAt: day(created_at),
  subscription: sub && {
    plan: sub.plan,
    since: day(sub.started_at),
    due: sub.renews_at === null ? null : day(sub.renews_at),
    dueDay: sub.renews_at === null ? "" : new Date(sub.renews_at).toISOString().slice(0, 10),
    overdue: sub.renews_at !== null && sub.renews_at < Date.now(),
  },
});

export const getUsers = createServerFn({ method: "GET" })
  .validator((input: { q: string; page: number }) => input)
  .handler(async ({ data }) => {
    const query = new URLSearchParams({ q: data.q, page: String(data.page) });
    const { users, total, size } = await api<{ users: Card[]; total: number; size: number }>(`/admin/users?${query}`);
    return { users: users.map(told), total, pages: Math.max(1, Math.ceil(total / size)) };
  });

export const getUser = createServerFn({ method: "GET" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    const { sessions, apps, ...card } = await api<Detail>(`/admin/users/${Number(data.id)}`);
    return { ...told(card), sessions, apps: apps.map((app) => ({ id: app.id, name: app.name, since: day(app.created_at) })) };
  });

export const editUser = createServerFn({ method: "POST" })
  .validator((input: { id: number; admin?: boolean; suspended?: boolean }) => input)
  .handler(async ({ data: { id, ...changes } }) => {
    await api(`/admin/users/${Number(id)}`, "PATCH", changes);
  });

export const closeSessions = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/users/${Number(data.id)}/sessions`, "DELETE");
  });

export const saveSubscription = createServerFn({ method: "POST" })
  .validator((input: { id: number; plan: string; renews: string }) => input)
  .handler(async ({ data: { id, ...body } }) => {
    await api(`/admin/users/${Number(id)}/subscription`, "PUT", body);
  });

export const stopSubscription = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/users/${Number(data.id)}/subscription`, "DELETE");
  });

// --- Applications externes ---

export type ClientFields = { name: string; about: string; redirects: string[]; scopes: string[] };
export type Client = ClientFields & { id: string; disabled: boolean; accounts: number };

export const getClients = createServerFn({ method: "GET" }).handler(async () =>
  (await api<{ clients: Client[] }>("/admin/clients")).clients,
);

export const saveClient = createServerFn({ method: "POST" })
  .validator((input: ClientFields & { id: string; disabled: boolean; isNew: boolean }) => input)
  .handler(async ({ data: { isNew, ...client } }) => {
    if (isNew) await api("/admin/clients", "POST", client);
    else await api(`/admin/clients/${encodeURIComponent(client.id)}`, "PUT", client);
  });

export const removeClient = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/clients/${encodeURIComponent(data.id)}`, "DELETE");
  });

// --- Offres ---

export type PlanFields = { code: string; name: string; summary: string; benefits: string[]; price: number };
export type Plan = PlanFields & { slug: string; retired: boolean; accounts: number };

export const getPlans = createServerFn({ method: "GET" }).handler(async () =>
  (await api<{ plans: Plan[] }>("/admin/plans")).plans,
);

export const savePlan = createServerFn({ method: "POST" })
  .validator((input: PlanFields & { slug: string; retired: boolean; isNew: boolean }) => input)
  .handler(async ({ data: { isNew, ...plan } }) => {
    if (isNew) await api("/admin/plans", "POST", plan);
    else await api(`/admin/plans/${encodeURIComponent(plan.slug)}`, "PUT", plan);
  });

// --- Paiements ---

export type Payment = {
  id: string; name: string; user: { id: number; name: string; email: string } | null;
  amount: string; detail: string; status: "attente" | "payee" | "refusee";
};

export const getPayments = createServerFn({ method: "GET" })
  .validator((input: { page: number }) => input)
  .handler(async ({ data }) => {
    const { payments, total, size } = await api<{
      payments: (Omit<Payment, "amount" | "detail"> & { amount: number; months: number; at: number })[]; total: number; size: number;
    }>(`/admin/payments?page=${Number(data.page)}`);
    return {
      total, pages: Math.max(1, Math.ceil(total / size)),
      payments: payments.map(({ id, name, user, status, amount, months, at }): Payment => ({
        id, name, user, status, amount: `${amount.toLocaleString("fr-FR")} FCFA`, detail: `${moment(at)} · ${months} mois · réf. ${id}`,
      })),
    };
  });

// --- Boutique de Kora ---

export type Submission = { id: string; name: string; about: string; author: string; price: number; version: string; live: 0 | 1; sha256: string };

export const getSubmissions = createServerFn({ method: "GET" }).handler(async () =>
  (await api<{ apps: Submission[] }>("/admin/shop")).apps,
);

/** Le fichier proposé, en base64 : on le lit avant de l'accepter. */
export const getSubmissionFile = createServerFn({ method: "GET" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => (await api<{ zip: string }>(`/admin/shop/${encodeURIComponent(data.id)}`)).zip);

export const judge = createServerFn({ method: "POST" })
  .validator((input: { id: string; accept: boolean; note: string; sha256: string }) => input)
  .handler(async ({ data: { id, ...verdict } }) => {
    await api(`/admin/shop/${encodeURIComponent(id)}`, "POST", verdict);
  });

// --- Journal ---

export type Entry = { id: number; at: string; actor: string; action: string; target: string; detail: string };

export const getAudit = createServerFn({ method: "GET" })
  .validator((input: { before?: number }) => input)
  .handler(async ({ data }): Promise<Entry[]> => {
    const { entries } = await api<{ entries: (Omit<Entry, "at"> & { at: number })[] }>(
      `/admin/audit${data.before ? `?before=${Number(data.before)}` : ""}`,
    );
    return entries.map((entry) => ({ ...entry, at: moment(entry.at) }));
  });
