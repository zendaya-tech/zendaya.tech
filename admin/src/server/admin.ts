import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { api, ask, clearSession, day, enter, moment } from "./session.ts";
import type { Addon } from "./store.ts";

/**
 * La console, côté serveur. Chaque appel porte la session de l'opérateur :
 * c'est l'API qui vérifie son rôle, à chaque fois, et qui tient le journal.
 */

export const signIn = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string; otp: string }) => input)
  .handler(({ data }) => enter("/admin/auth/sign-in", { ...data, device: "la console" }));

/** La question que l'appareil signe avec sa clé d'accès, puis sa réponse. */
export const askPasskey = createServerFn({ method: "POST" }).handler(async () => JSON.stringify(await ask<unknown>("/admin/auth/passkey/options", {})));
export const signInWithPasskey = createServerFn({ method: "POST" })
  .validator((input: { answer: string }) => input)
  .handler(({ data }) => enter("/admin/auth/passkey", { answer: JSON.parse(data.answer) as unknown, device: "la console" }));

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  await api("/browser/auth/logout", "POST").catch(() => null);
  clearSession();
});

// --- Opérateur et chiffres ---

/** Ce que l'équipe peut faire (api/src/accounts/team.ts, où chacune est expliquée). */
export type Permission =
  | "comptes.voir" | "comptes.deconnecter" | "comptes.suspendre" | "comptes.exporter" | "abonnements.gerer" | "paiements.voir" | "chiffres.voir"
  | "offres.voir" | "offres.gerer" | "boutique.gerer" | "kora.verifier" | "kora.voir" | "aide.repondre" | "messages.envoyer" | "actualites.gerer"
  | "revendeurs.verifier" | "revendeurs.payer" | "journal.voir" | "applications.gerer" | "ia.gerer" | "reglages.gerer" | "equipe.gerer";

type Card = {
  id: number; name: string; email: string; phone: string; created_at: number;
  /** `admin` : tout. Sinon, ses rôles, et les permissions données en plus à cette personne. */
  admin: boolean; roles: { id: number; name: string }[]; permissions: Permission[];
  owner: boolean; suspended: boolean; two_factor: boolean; email_verified: boolean;
  subscription: { plan: string; started_at: number; renews_at: number | null; seats: number; trial: boolean } | null;
};
type Detail = Card & { ai: { used: number; limit: number }; sessions: number; apps: { id: string; name: string; scopes: string[]; created_at: number }[] };

export type Operator = { id: number; name: string; email: string; initials: string; twoFactor: boolean; rights: "tout" | Permission[] };
/** Ce qui attend quelqu'un, pour les pastilles du menu. */
export type Inbox = { shop: number; orders: number; tickets: number; leads: number; overdue: number; resellers: number };

export const getOperator = createServerFn({ method: "GET" }).handler(async (): Promise<Operator> => {
  const me = await api<Card & { rights: Operator["rights"] }>("/admin/me").catch((error: unknown) => {
    // Le rôle a pu être retiré depuis la connexion : on sort proprement.
    if (error instanceof Error && error.message.startsWith("Réservé")) {
      clearSession();
      throw redirect({ to: "/connexion" });
    }
    throw error;
  });
  const parts = me.name.split(/\s+/).filter(Boolean);
  const initials = (parts.length > 1 ? parts[1][0] + parts[0][0] : me.name.slice(0, 2)).toUpperCase();
  return { id: me.id, name: me.name, email: me.email, initials, twoFactor: me.two_factor, rights: me.rights };
});

export const getInbox = createServerFn({ method: "GET" }).handler(() => api<Inbox>("/admin/inbox"));

export const getMetrics = createServerFn({ method: "GET" }).handler(() =>
  api<Record<
    "accounts" | "new_accounts" | "suspended" | "active" | "clients" | "subscriptions" | "overdue" | "waiting" | "revenue", number
  >>("/admin/metrics"),
);

const written = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(`${iso.length === 7 ? `${iso}-01` : iso}T12:00:00Z`));

export const getMonths = createServerFn({ method: "GET" }).handler(async () => {
  const { months } = await api<{ months: { month: string; accounts: number; revenue: number; lost: number }[] }>("/admin/months");
  return months.map(({ month, ...figures }) => ({ ...figures, name: written(month, { month: "long", year: "numeric" }), short: written(month, { month: "short", year: "2-digit" }) }));
});

type Seen = { name: string; views: number; visitors: number };
export const getAudience = createServerFn({ method: "GET" }).handler(async () => {
  const { days, pages, sources } = await api<{ days: { day: string; views: number; visitors: number }[]; pages: Seen[]; sources: Seen[] }>("/admin/audience");
  return { pages, sources, days: days.map(({ day: at, ...seen }) => ({ ...seen, name: written(at, { day: "numeric", month: "long" }), short: written(at, { day: "numeric", month: "short" }) })) };
});

// --- Comptes ---

export type User = Omit<Card, "created_at" | "subscription"> & {
  createdAt: string;
  subscription: { plan: string; since: string; due: string | null; dueDay: string; overdue: boolean; seats: number; trial: boolean } | null;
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
    seats: sub.seats, trial: sub.trial,
  },
});

export type UserState = "abonnes" | "essais" | "expires" | "suspendus" | "equipe";
export type UserFilters = { q?: string; state?: UserState; plan?: string };

/** Les filtres laissés vides ne partent pas. */
const queryOf = (filters: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(filters).flatMap(([name, value]) => (value === undefined || value === "" ? [] : [[name, String(value)]])));

export const getUsers = createServerFn({ method: "GET" })
  .validator((input: UserFilters & { page?: number }) => input)
  .handler(async ({ data }) => {
    const { users, total, size } = await api<{ users: Card[]; total: number; size: number }>(`/admin/users?${queryOf(data)}`);
    return { users: users.map(told), total, pages: Math.max(1, Math.ceil(total / size)) };
  });

export const getUser = createServerFn({ method: "GET" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    const { sessions, apps, ai, ...card } = await api<Detail>(`/admin/users/${Number(data.id)}`);
    return { ...told(card), sessions, ai: ai.used === 0 ? 0 : Math.min(100, Math.max(1, Math.round((ai.used / Math.max(1, ai.limit)) * 100))), apps: apps.map((app) => ({ id: app.id, name: app.name, since: day(app.created_at) })) };
  });

export const suspendUser = createServerFn({ method: "POST" })
  .validator((input: { id: number; suspended: boolean }) => input)
  .handler(async ({ data: { id, suspended } }) => {
    await api(`/admin/users/${Number(id)}`, "PATCH", { suspended });
  });

// --- L'équipe, ses rôles et ses permissions ---

export type PermissionInfo = { id: Permission; group: string; name: string; about: string; careful: boolean; with: Permission[] };
export type TeamRole = { id: number; name: string; about: string; permissions: Permission[]; members: number };

export const getTeam = createServerFn({ method: "GET" }).handler(async () => {
  const { members, ...team } = await api<{ permissions: PermissionInfo[]; roles: TeamRole[]; members: Card[] }>("/admin/team");
  return { ...team, members: members.map(told) };
});

export const saveRole = createServerFn({ method: "POST" })
  .validator((input: { id: number | null; name: string; about: string; permissions: Permission[] }) => input)
  .handler(async ({ data: { id, ...role } }) => {
    await api(id === null ? "/admin/team/roles" : `/admin/team/roles/${Number(id)}`, id === null ? "POST" : "PUT", role);
  });

export const removeRole = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/team/roles/${Number(data.id)}`, "DELETE");
  });

export const saveAccess = createServerFn({ method: "POST" })
  .validator((input: { id: number; admin: boolean; roles: number[]; permissions: Permission[] }) => input)
  .handler(async ({ data: { id, ...access } }) => {
    await api(`/admin/users/${Number(id)}/access`, "PUT", access);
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

/** Un abonnement offert, sans paiement, à une ou plusieurs adresses. */
export const giveSubscription = createServerFn({ method: "POST" })
  .validator((input: { emails: string[]; plan: string; months: number }) => input)
  .handler(({ data }) => api<{ given: number }>("/admin/subscriptions/gift", "POST", data));

// --- Applications externes ---

export type ClientFields = { name: string; about: string; logo: string; redirects: string[]; scopes: string[] };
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

export type PlanFields = { code: string; name: string; summary: string; summary_en: string; benefits: string[]; benefits_en: string[]; price: number; world: number; ai_weekly: number; featured: boolean };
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

// --- IA de Zendaya ---

export type AiProvider = {
  id: string; name: string; models: { id: string; name: string }[]; keys: string; model: string;
  /** Les quatre derniers caractères de la clé : l'API ne rend jamais le reste. */
  key: string | null;
};
export type Ai = {
  /** Les questions posées depuis zendaya.tech, aujourd'hui. */
  site: { limit: number; asked: number; tokens: number };
  active: string; free: number; week: number; providers: AiProvider[];
  today: { accounts: number; tokens: number; requests: number };
};

export const getAi = createServerFn({ method: "GET" }).handler(() => api<Ai>("/admin/ai"));

export const saveAiLimits = createServerFn({ method: "POST" })
  .validator((input: { provider: string; free: number; site: number }) => input)
  .handler(async ({ data }) => {
    await api("/admin/ai", "PUT", data);
  });

/** La part de la semaine, rendue à un compte ou à tous. */
export const resetAi = createServerFn({ method: "POST" })
  .validator((input: { id?: number }) => input)
  .handler(({ data }) => api<{ accounts: number }>(data.id === undefined ? "/admin/ai/reset" : `/admin/users/${Number(data.id)}/ai-reset`, "POST", {}));

export const saveAiProvider = createServerFn({ method: "POST" })
  .validator((input: { id: string; key: string; model: string }) => input)
  .handler(async ({ data: { id, ...body } }) => {
    await api(`/admin/ai/providers/${encodeURIComponent(id)}`, "PUT", body);
  });

export const forgetAiKey = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/ai/providers/${encodeURIComponent(data.id)}`, "DELETE");
  });

export const tryAiKey = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/ai/providers/${encodeURIComponent(data.id)}/try`, "POST", {});
  });

// --- Paiements ---

export type Payment = {
  id: string; name: string; user: { id: number; name: string; email: string } | null;
  amount: string; detail: string; status: "attente" | "payee" | "refusee"; method: string; provider: string; test: boolean;
};

export const getPayments = createServerFn({ method: "GET" })
  .validator((input: { status?: Payment["status"]; method?: string; provider?: string; page?: number }) => input)
  .handler(async ({ data }) => {
    const { payments, total, size } = await api<{
      payments: (Omit<Payment, "amount" | "detail"> & { amount: number; euros: number | null; zone: string; months: number; seats: number; at: number })[]; total: number; size: number;
    }>(`/admin/payments?${queryOf(data)}`);
    return {
      total, pages: Math.max(1, Math.ceil(total / size)),
      payments: payments.map(({ id, name, user, status, amount, euros, zone, months, seats, at, method, provider, test }): Payment => ({
        id, name, user, status, method, provider, test, amount: euros === null ? `${amount.toLocaleString("fr-FR")} FCFA` : (euros / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" }), detail: `${moment(at)} · ${months} mois${seats > 1 ? ` · ${seats} personnes` : ""}${zone === "monde" ? " · tarif international" : ""} · réf. ${id}`,
      })),
    };
  });

// --- Boutique de Kora ---

export type Submission = { id: string; name: string; about: string; author: string; price: number; version: string; live: 0 | 1; sha256: string };

export const getSubmissions = createServerFn({ method: "GET" }).handler(() =>
  api<{ apps: Submission[]; live: Addon[] }>("/admin/shop"),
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
  .validator((input: { q?: string; before?: number }) => input)
  .handler(async ({ data }): Promise<Entry[]> => {
    const { entries } = await api<{ entries: (Omit<Entry, "at"> & { at: number })[] }>(
      `/admin/audit?${queryOf(data)}`,
    );
    return entries.map((entry) => ({ ...entry, at: moment(entry.at) }));
  });

/** Un tableau pour le tableur, avec les filtres de la page. */
export const exportCsv = createServerFn({ method: "GET" })
  .validator((input: { what: "users" | "payments" | "audit"; filters: Record<string, string | undefined> }) => input)
  .handler(async ({ data }) => (await api<{ csv: string }>(`/admin/export/${encodeURIComponent(data.what)}?${queryOf(data.filters)}`)).csv);

// --- Demandes ---

type TicketRow = {
  id: number; subject: string; waiting: boolean; closed: boolean; updated_at: number;
  user: { id: number; name: string; email: string; phone?: string };
};
export type Ticket = Omit<TicketRow, "updated_at"> & { date: string };
export type Conversation = Ticket & { messages: { team: boolean; text: string; date: string }[] };
export type TicketState = "attente" | "ouvertes" | "fermees" | "toutes";

const ticketOf = ({ updated_at, ...row }: TicketRow): Ticket => ({ ...row, date: moment(updated_at) });
type FullTicket = TicketRow & { messages: { team: boolean; text: string; at: number }[] };
const threadOf = ({ messages, ...row }: FullTicket): Conversation => ({
  ...ticketOf(row), messages: messages.map(({ at, ...one }) => ({ ...one, date: moment(at) })),
});

export const getTickets = createServerFn({ method: "GET" })
  .validator((input: { state?: TicketState; page?: number }) => input)
  .handler(async ({ data }) => {
    const { tickets, total, size } = await api<{ tickets: TicketRow[]; total: number; size: number }>(`/admin/tickets?${queryOf(data)}`);
    return { tickets: tickets.map(ticketOf), total, pages: Math.max(1, Math.ceil(total / size)) };
  });

export const getTicket = createServerFn({ method: "GET" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => threadOf(await api<FullTicket>(`/admin/tickets/${Number(data.id)}`)));

export const replyTicket = createServerFn({ method: "POST" })
  .validator((input: { id: number; text: string }) => input)
  .handler(async ({ data }) => threadOf(await api<FullTicket>(`/admin/tickets/${Number(data.id)}`, "POST", { text: data.text })));

export const closeTicket = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => threadOf(await api<FullTicket>(`/admin/tickets/${Number(data.id)}/close`, "POST", {})));

export type Lead = { id: number; name: string; contact: string; need: string; budget: string; deadline: string; done: boolean; date: string };

export const getLeads = createServerFn({ method: "GET" })
  .validator((input: { page?: number }) => input)
  .handler(async ({ data }) => {
    const { leads, total, size } = await api<{ leads: (Omit<Lead, "date"> & { at: number })[]; total: number; size: number }>(`/admin/leads?${queryOf(data)}`);
    return { leads: leads.map(({ at, ...lead }): Lead => ({ ...lead, date: moment(at) })), total, pages: Math.max(1, Math.ceil(total / size)) };
  });

export const setLead = createServerFn({ method: "POST" })
  .validator((input: { id: number; done: boolean }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/leads/${Number(data.id)}`, "PATCH", { done: data.done });
  });

export const removeLead = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/admin/leads/${Number(data.id)}`, "DELETE");
  });
