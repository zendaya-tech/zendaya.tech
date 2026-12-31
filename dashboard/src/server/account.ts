import { createServerFn } from "@tanstack/react-start";
import { renderSVG } from "uqr";
import { locale } from "./prefs.ts";
import { api, clearSession, day as dayIn, moment as momentIn } from "./session.ts";

const day = (at: number) => dayIn(at, locale());
const moment = (at: number) => momentIn(at, locale());

/** Les données du compte, telles que l'API les donne, mises en forme pour l'écran. */

export type Account = {
  name: string;
  bio: string;
  phone: string;
  email: string;
  emailVerified: boolean;
  initials: string;
  /** Photo de profil, ou null : l'interface retombe alors sur les initiales. */
  avatarUrl: string | null;
  twoFactor: boolean;
  passwordChanged: string | null;
};

export type Mark = { background: string; color: string };

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[1][0] + parts[0][0]).toUpperCase();
}

const MARKS: Mark[] = [
  { background: "#26200f", color: "#cbc078" },
  { background: "#1b1430", color: "#a88bff" },
  { background: "#2b1b11", color: "#e0a06a" },
  { background: "#15224a", color: "#7aa6f0" },
  { background: "#0f2a25", color: "#67c9b1" },
];
const markOf = (id: string) => MARKS[[...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % MARKS.length];

export const getAccount = createServerFn({ method: "GET" }).handler(async (): Promise<Account> => {
  const user = await api<{
    name: string; bio?: string; phone: string; email: string; email_verified: boolean; avatar: string | null; two_factor: boolean; password_at: number | null;
  }>("/browser/account");
  return {
    name: user.name,
    bio: user.bio ?? "",
    phone: user.phone,
    email: user.email,
    emailVerified: user.email_verified,
    initials: initialsOf(user.name),
    avatarUrl: user.avatar,
    twoFactor: user.two_factor,
    passwordChanged: user.password_at === null ? null : day(user.password_at),
  };
});

export const saveName = createServerFn({ method: "POST" })
  .validator((input: { name: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account", "PATCH", data);
  });

export const saveBio = createServerFn({ method: "POST" })
  .validator((input: { bio: string }) => input)
  .handler(async ({ data }) => {
    const { bio } = await api<{ bio: string }>("/browser/account/bio", "PUT", data);
    return bio;
  });

export const savePhone = createServerFn({ method: "POST" })
  .validator((input: { phone: string }) => input)
  .handler(async ({ data }) => (await api<{ phone: string }>("/browser/account/phone", "PUT", data)).phone);

/** Un lien part à la nouvelle adresse : rien ne change avant qu'il soit ouvert. */
export const changeEmail = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account/email", "POST", data);
  });

export const verifyEmail = createServerFn({ method: "POST" }).handler(async () => {
  await api("/browser/account/email/verify", "POST", {});
});

/** Tout ce que l'API garde sur ce compte, prêt à enregistrer. */
export const exportAccount = createServerFn({ method: "GET" }).handler(async () =>
  JSON.stringify(await api<unknown>("/browser/account/export"), null, 2),
);

export const deleteAccount = createServerFn({ method: "POST" })
  .validator((input: { password: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account/delete", "POST", data);
    clearSession();
  });

/** L'API n'accepte que du PNG ou du JPEG de 500 Ko au plus. */
export const saveAvatar = createServerFn({ method: "POST" })
  .validator((input: { dataUrl: string | null }) => input)
  .handler(async ({ data }) => {
    const { avatar } = await api<{ avatar: string | null }>("/browser/account/avatar", "PUT", { picture: data.dataUrl });
    return { avatarUrl: avatar };
  });

// --- Sécurité ---

export type Device = { id: number; name: string; seen: string; current: boolean };

export const getDevices = createServerFn({ method: "GET" }).handler(async (): Promise<Device[]> => {
  const { sessions } = await api<{
    sessions: { id: number; device: string; seen_at: number; current: boolean }[];
  }>("/browser/account/sessions");
  return sessions.map((one) => ({ id: one.id, name: one.device, seen: moment(one.seen_at), current: one.current }));
});

export const closeDevice = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/browser/account/sessions/${Number(data.id)}`, "DELETE");
  });

export const closeOtherDevices = createServerFn({ method: "POST" }).handler(async () => {
  await api("/browser/account/sessions", "DELETE");
});

export const changePassword = createServerFn({ method: "POST" })
  .validator((input: { old: string; new: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account/password", "POST", data);
  });

export const startTwoFactor = createServerFn({ method: "POST" }).handler(async () => {
  const { secret, uri } = await api<{ secret: string; uri: string }>("/browser/account/two-factor", "POST", {});
  // Dessiné ici : la clé ne part chez aucun service de QR codes.
  return { secret, qr: `data:image/svg+xml,${encodeURIComponent(renderSVG(uri))}` };
});

export const confirmTwoFactor = createServerFn({ method: "POST" })
  .validator((input: { code: string }) => input)
  .handler(({ data }) => api<{ recovery: string[] }>("/browser/account/two-factor/confirm", "POST", data));

export const stopTwoFactor = createServerFn({ method: "POST" })
  .validator((input: { password: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account/two-factor/stop", "POST", data);
  });

/** Les navigateurs où la page de connexion se souvient de moi. */
export type Browser = { name: string; since: string; signedIn: boolean; trusted: boolean };
export const getBrowsers = createServerFn({ method: "GET" }).handler(async (): Promise<Browser[]> => {
  const { browsers } = await api<{ browsers: { name: string; created_at: number; signed_in: boolean; trusted: boolean }[] }>("/browser/account/browsers");
  return browsers.map((one) => ({ name: one.name, since: day(one.created_at), signedIn: one.signed_in, trusted: one.trusted }));
});
export const forgetBrowsers = createServerFn({ method: "POST" }).handler(async () => {
  await api("/browser/account/browsers", "DELETE");
});

// --- Clés d'accès ---

export type Passkey = { id: string; name: string; since: string; used: string | null };
export const getPasskeys = createServerFn({ method: "GET" }).handler(async (): Promise<Passkey[]> => {
  const { passkeys } = await api<{ passkeys: { id: string; name: string; created_at: number; used_at: number | null }[] }>("/browser/account/passkeys");
  return passkeys.map((one) => ({ id: one.id, name: one.name, since: day(one.created_at), used: one.used_at === null ? null : moment(one.used_at) }));
});
export const startPasskey = createServerFn({ method: "POST" })
  .validator((input: { password: string }) => input)
  // En texte : la bibliothèque du navigateur connaît la forme exacte, pas nous.
  .handler(async ({ data }) => JSON.stringify(await api<unknown>("/browser/account/passkeys/options", "POST", data)));
export const addPasskey = createServerFn({ method: "POST" })
  .validator((input: { name: string; answer: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account/passkeys", "POST", { name: data.name, answer: JSON.parse(data.answer) as unknown });
  });
export const removePasskey = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    await api("/browser/account/passkeys/remove", "POST", data);
  });

// --- Applications externes ---

export type ConnectedApp = { id: string; name: string; scopes: string[]; connectedAt: string; logo: string; mark: Mark };

const SCOPES: Record<string, string> = { openid: "Identité", profile: "Nom et photo", email: "Adresse e-mail" };

export const getConnectedApps = createServerFn({ method: "GET" }).handler(async (): Promise<ConnectedApp[]> => {
  const { apps } = await api<{
    apps: { id: string; name: string; scopes: string[]; logo: string; created_at: number }[];
  }>("/browser/account/apps");
  return apps.map((app) => ({
    id: app.id,
    name: app.name,
    scopes: app.scopes.map((one) => SCOPES[one] ?? one),
    connectedAt: day(app.created_at),
    logo: app.logo,
    mark: markOf(app.id),
  }));
});

export const revokeApp = createServerFn({ method: "POST" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => {
    await api(`/browser/account/apps/${encodeURIComponent(data.id)}`, "DELETE");
  });

// --- Abonnement ---

export type Offer = {
  slug: string; code: string; name: string; summary: string; benefits: string[]; amount: number;
  /** Des centimes : le prix d'Afrique en euros, et le tarif international. */
  euros: number; world: number; mark: Mark; active: boolean;
};
export type Subscription = {
  offers: Offer[];
  current: { slug: string; name: string; due: string | null; overdue: boolean; seats: number; trial: boolean } | null;
  /** Une place offerte par quelqu'un d'autre. */
  shared: { name: string; from: string } | null;
  trial: { plan: string; days: number } | null;
};

export const getSubscription = createServerFn({ method: "GET" }).handler(async (): Promise<Subscription> => {
  const { plans, subscription: mine, shared, trial } = await api<{
    plans: { slug: string; code: string; name: string; summary: string; benefits: string[]; price: number; euros: number; world: number }[];
    subscription: { plan: string; renews_at: number | null; seats: number; trial: boolean } | null;
    shared: Subscription["shared"]; trial: Subscription["trial"];
  }>("/browser/account/subscription");
  return {
    offers: plans.map(({ price, ...plan }) => ({ ...plan, amount: price, mark: markOf(plan.slug), active: plan.slug === mine?.plan })),
    current: mine && {
      slug: mine.plan, name: plans.find(({ slug }) => slug === mine.plan)?.name ?? mine.plan, seats: mine.seats, trial: mine.trial,
      due: mine.renews_at === null ? null : day(mine.renews_at), overdue: mine.renews_at !== null && mine.renews_at < Date.now(),
    },
    shared, trial,
  };
});

/** `percent` : la part de la semaine déjà utilisée. Le nombre de jetons, lui, ne sort pas de ce serveur. */
export type Usage = { percent: number; resets: string; devices: { name: string; at: string }[]; backups: number };
export const getUsage = createServerFn({ method: "GET" }).handler(async (): Promise<Usage> => {
  const { ai, sync } = await api<{
    ai: { used: number; limit: number; resets_at: number }; sync: { devices: { name: string; at: number }[]; backups: number };
  }>("/browser/account/usage");
  const share = ai.limit === 0 ? 100 : Math.floor((ai.used / ai.limit) * 100);
  return {
    percent: Math.min(100, Math.max(ai.used > 0 ? 1 : 0, share)), resets: day(ai.resets_at),
    devices: sync.devices.map(({ name, at }) => ({ name, at: moment(at) })), backups: sync.backups,
  };
});

export type Method = "orange" | "mtn" | "carte";
/** `test` : un compte d'essai, que seule l'équipe voit. `direct` : se paie ici, avec un numéro Mobile Money. */
export type OpenMethod = { id: Method; test: boolean; euros: boolean; direct: boolean };
export type PayState = "attente" | "payee" | "refusee";
export type Payment = {
  id: string; name: string; date: string; months: number; seats: number; amount: number; euros: number | null; status: "attente" | "payee" | "refusee"; method: Method | ""; test: boolean;
};

export const getPayments = createServerFn({ method: "GET" }).handler(async (): Promise<{ open: boolean; methods: OpenMethod[]; payments: Payment[] }> => {
  const { open, methods, payments } = await api<{ open: boolean; methods: OpenMethod[]; payments: (Omit<Payment, "date"> & { at: number })[] }>("/browser/account/payments");
  return {
    open, methods,
    payments: payments.map(({ id, name, at, months, seats, amount, euros, status, method, test }) => ({ id, name, date: day(at), months, seats, amount, euros, status, method, test })),
  };
});

/** Avec un numéro, la demande arrive sur ce téléphone ; sinon, `url` est la page du service. */
export const buyPlan = createServerFn({ method: "POST" })
  .validator((input: { plan: string; months: number; seats: number; method?: Method; phone?: string; zone: "cfa" | "afrique" | "monde" }) => input)
  .handler(({ data }) => api<{ payment: string; url: string | null; ussd: string }>("/browser/account/payments", "POST", data));

export const getPayState = createServerFn({ method: "GET" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => (await api<{ status: PayState }>(`/browser/account/payments/${encodeURIComponent(data.id)}/state`)).status);

/** Le reçu, un PDF en base64. */
export const getReceipt = createServerFn({ method: "GET" })
  .validator((input: { id: string }) => input)
  .handler(async ({ data }) => (await api<{ pdf: string }>(`/browser/account/payments/${encodeURIComponent(data.id)}/receipt`)).pdf);

export const startTrial = createServerFn({ method: "POST" }).handler(async () => {
  await api("/browser/account/trial", "POST", {});
});

// --- Les places, et le parrainage ---

export type Team = { seats: number; members: { id: number; email: string; name: string | null; joined: boolean }[] };
export const getTeam = createServerFn({ method: "GET" }).handler(async (): Promise<Team> => {
  const { seats, members } = await api<{ seats: number; members: { id: number; email: string; name: string | null; joined_at: number | null }[] }>("/browser/account/team");
  return { seats, members: members.map(({ joined_at, ...one }) => ({ ...one, joined: joined_at !== null })) };
});
export const inviteMember = createServerFn({ method: "POST" })
  .validator((input: { email: string }) => input)
  .handler(({ data }) => api<{ url: string }>("/browser/account/team", "POST", data));
export const removeMember = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    await api(`/browser/account/team/${Number(data.id)}`, "DELETE");
  });
export const joinTeam = createServerFn({ method: "POST" })
  .validator((input: { token: string }) => input)
  .handler(({ data }) => api<{ from: string }>("/browser/account/team/join", "POST", data));
export const leaveTeam = createServerFn({ method: "POST" }).handler(async () => {
  await api("/browser/account/team/leave", "POST", {});
});

export type Referral = { url: string; joined: number; rewarded: number };
export const getReferral = createServerFn({ method: "GET" }).handler(() => api<Referral>("/browser/account/referral"));

// --- Notifications ---

export type Notice = { id: number; title: string; text: string; path: string; date: string; team: boolean; fresh: boolean };
export const getNotices = createServerFn({ method: "GET" }).handler(async (): Promise<Notice[]> => {
  const { notices } = await api<{ notices: (Omit<Notice, "date"> & { at: number })[] }>("/browser/account/notices");
  return notices.map(({ at, ...one }) => ({ ...one, date: moment(at) }));
});
export const countNotices = createServerFn({ method: "GET" }).handler(async () => (await api<{ fresh: number }>("/browser/account/notices/fresh")).fresh);
export const seeNotices = createServerFn({ method: "POST" }).handler(async () => {
  await api("/browser/account/notices/seen", "POST", {});
});

// --- Aide ---

export type Ticket = { id: number; subject: string; date: string; waiting: boolean; closed: boolean };
export type Conversation = Ticket & { messages: { team: boolean; text: string; date: string }[] };
type RawTicket = { id: number; subject: string; updated_at: number; waiting: boolean; closed: boolean };
const ticketOf = ({ id, subject, updated_at, waiting, closed }: RawTicket): Ticket => ({ id, subject, date: moment(updated_at), waiting, closed });
const conversationOf = (raw: RawTicket & { messages: { team: boolean; text: string; at: number }[] }): Conversation => ({
  ...ticketOf(raw), messages: raw.messages.map(({ team, text, at }) => ({ team, text, date: moment(at) })),
});

export const getTickets = createServerFn({ method: "GET" }).handler(async () =>
  (await api<{ tickets: RawTicket[] }>("/browser/account/tickets")).tickets.map(ticketOf));
export const getTicket = createServerFn({ method: "GET" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => conversationOf(await api(`/browser/account/tickets/${Number(data.id)}`)));
export const openTicket = createServerFn({ method: "POST" })
  .validator((input: { subject: string; text: string }) => input)
  .handler(async ({ data }) => conversationOf(await api("/browser/account/tickets", "POST", data)));
export const answerTicket = createServerFn({ method: "POST" })
  .validator((input: { id: number; text: string }) => input)
  .handler(async ({ data: { id, text } }) => conversationOf(await api(`/browser/account/tickets/${Number(id)}`, "POST", { text })));
