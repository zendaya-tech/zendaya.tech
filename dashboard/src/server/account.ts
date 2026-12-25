import { createServerFn } from "@tanstack/react-start";
import { renderSVG } from "uqr";
import { api, clearSession, day, moment } from "./session.ts";

/** Les données du compte, telles que l'API les donne, mises en forme pour l'écran. */

export type Account = {
  name: string;
  bio: string;
  email: string;
  emailVerified: boolean;
  initials: string;
  /** Photo de profil, ou null : l'interface retombe alors sur les initiales. */
  avatarUrl: string | null;
  twoFactor: boolean;
  passwordChanged: string | null;
};

export type Mark = { background: string; color: string };

function initialsOf(name: string): string {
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
    name: string; bio?: string; email: string; email_verified: boolean; avatar: string | null; two_factor: boolean; password_at: number | null;
  }>("/browser/account");
  return {
    name: user.name,
    bio: user.bio ?? "",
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

// --- Applications externes ---

export type ConnectedApp = { id: string; name: string; scopes: string[]; connectedAt: string; mark: Mark };

const SCOPES: Record<string, string> = { openid: "Identité", profile: "Nom et photo", email: "Adresse e-mail" };

export const getConnectedApps = createServerFn({ method: "GET" }).handler(async (): Promise<ConnectedApp[]> => {
  const { apps } = await api<{
    apps: { id: string; name: string; scopes: string[]; created_at: number }[];
  }>("/browser/account/apps");
  return apps.map((app) => ({
    id: app.id,
    name: app.name,
    scopes: app.scopes.map((one) => SCOPES[one] ?? one),
    connectedAt: day(app.created_at),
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
  slug: string; code: string; name: string; summary: string; benefits: string[]; price: string; amount: number; mark: Mark;
  active: boolean;
  /** « Échéance le 25 janvier 2027 », pour l'offre en cours. */
  due: string | null;
};

export const getOffers = createServerFn({ method: "GET" }).handler(async (): Promise<Offer[]> => {
  const { plans, subscription } = await api<{
    plans: { slug: string; code: string; name: string; summary: string; benefits: string[]; price: number }[];
    subscription: { plan: string; renews_at: number | null } | null;
  }>("/browser/account/subscription");
  return plans.map((plan) => {
    const active = plan.slug === subscription?.plan;
    const renews = active ? subscription.renews_at : null;
    return {
      ...plan,
      amount: plan.price,
      price: plan.price === 0 ? "Gratuit" : `${plan.price.toLocaleString("fr-FR")} FCFA / mois`,
      mark: markOf(plan.slug),
      active,
      due: renews === null ? null : `${renews < Date.now() ? "Échéance dépassée depuis le" : "Échéance le"} ${day(renews)}`,
    };
  });
});

export type Payment = { id: string; name: string; detail: string; amount: string; status: "attente" | "payee" | "refusee" };

export const getPayments = createServerFn({ method: "GET" }).handler(async (): Promise<{ open: boolean; payments: Payment[] }> => {
  const { open, payments } = await api<{
    open: boolean; payments: { id: string; name: string; months: number; amount: number; status: Payment["status"]; at: number }[];
  }>("/browser/account/payments");
  return {
    open,
    payments: payments.map((one) => ({
      id: one.id, name: one.name, status: one.status,
      detail: `${day(one.at)} · ${one.months} mois · réf. ${one.id.slice(0, 8)}`,
      amount: `${one.amount.toLocaleString("fr-FR")} FCFA`,
    })),
  };
});

/** Rend l'adresse de la page de paiement : c'est là, pas chez nous, qu'on paie. */
export const buyPlan = createServerFn({ method: "POST" })
  .validator((input: { plan: string; months: number }) => input)
  .handler(async ({ data }) => (await api<{ url: string }>("/browser/account/payments", "POST", data)).url);
