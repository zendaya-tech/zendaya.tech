import { createServerFn } from "@tanstack/react-start";

/**
 * Données de la console d'administration.
 *
 * Même principe que le dashboard : sans ZENDAYA_API_URL, on sert un jeu
 * d'exemple pour que la console reste utilisable avant que l'API existe.
 */

export type Operator = { name: string; email: string; initials: string };

export type Metric = { label: string; value: string; hint: string };

export type User = {
  id: string;
  name: string;
  email: string;
  status: "actif" | "invité" | "suspendu";
  createdAt: string;
};

export type OauthClient = {
  id: string;
  name: string;
  clientId: string;
  redirectUris: string[];
  scopes: string[];
};

export type AuditEntry = {
  id: string;
  at: string;
  actor: string;
  action: string;
};

const API = process.env.ZENDAYA_API_URL ?? "";

const demoOperator: Operator = {
  name: "Brandon Follah",
  email: "brandon@zendaya.tech",
  initials: "FB",
};

const demoMetrics: Metric[] = [
  { label: "Comptes", value: "—", hint: "En attente de l’API" },
  { label: "Applications déclarées", value: "3", hint: "Clients OAuth actifs" },
  { label: "Connexions 24 h", value: "—", hint: "En attente de l’API" },
];

const demoUsers: User[] = [
  {
    id: "u1",
    name: "Nguewo Fossong Christian",
    email: "christian@zendaya.tech",
    status: "actif",
    createdAt: "3 mars 2026",
  },
  {
    id: "u2",
    name: "Follah Pokem Brandon",
    email: "brandon@zendaya.tech",
    status: "actif",
    createdAt: "3 mars 2026",
  },
];

const demoClients: OauthClient[] = [
  {
    id: "c1",
    name: "Forge",
    clientId: "forge-web",
    redirectUris: ["https://forge.domilix.com/auth/callback"],
    scopes: ["openid", "profile", "email"],
  },
  {
    id: "c2",
    name: "Ujamora",
    clientId: "ujamora-web",
    redirectUris: ["https://ujamora.zendaya.tech/auth/callback"],
    scopes: ["openid", "profile", "email", "files"],
  },
  {
    id: "c3",
    name: "Domilix",
    clientId: "domilix-web",
    redirectUris: ["https://domilix.com/auth/callback"],
    scopes: ["openid", "profile"],
  },
];

const demoAudit: AuditEntry[] = [
  { id: "a1", at: "23 déc. 2026, 09:14", actor: "brandon@zendaya.tech", action: "Connexion à la console" },
  { id: "a2", at: "21 déc. 2026, 16:02", actor: "système", action: "Client OAuth « Domilix » déclaré" },
  { id: "a3", at: "14 nov. 2026, 11:37", actor: "système", action: "Client OAuth « Forge » déclaré" },
];

async function fromApi<T>(path: string, fallback: T): Promise<T> {
  if (!API) return fallback;
  try {
    const response = await fetch(`${API}${path}`, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) return fallback;
    return (await response.json()) as T;
  } catch {
    return fallback;
  }
}

export const getOperator = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/admin/me", demoOperator),
);

export const getMetrics = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/admin/metrics", demoMetrics),
);

export const getUsers = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/admin/users", demoUsers),
);

export const getClients = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/admin/clients", demoClients),
);

export const getAudit = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/admin/audit", demoAudit),
);

export const isDemo = createServerFn({ method: "GET" }).handler(() => API === "");
