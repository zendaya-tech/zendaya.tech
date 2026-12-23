import { createServerFn } from "@tanstack/react-start";

/**
 * Accès aux données du compte.
 *
 * Tant que api.zendaya.tech n'est pas déployée, ZENDAYA_API_URL est vide et
 * ces fonctions renvoient un jeu d'exemple : l'application reste utilisable
 * et montrable. Dès que la variable est définie, elles appellent l'API et
 * rien d'autre ne change dans l'interface.
 */

export type Account = {
  name: string;
  email: string;
  initials: string;
  emailVerified: boolean;
  twoFactor: boolean;
  sessions: number;
};

export type Product = {
  slug: string;
  name: string;
  tagline: string;
  url: string;
  mark: { background: string; color: string };
};

export type ConnectedApp = {
  id: string;
  name: string;
  scopes: string[];
  connectedAt: string;
  mark: { background: string; color: string };
};

const API = process.env.ZENDAYA_API_URL ?? "";

const demoAccount: Account = {
  name: "Christian Nguewo",
  email: "christian@zendaya.tech",
  initials: "NC",
  emailVerified: true,
  twoFactor: false,
  sessions: 3,
};

const demoProducts: Product[] = [
  {
    slug: "forge",
    name: "Forge",
    tagline: "ERP métier — plannings, stocks, finances.",
    url: "https://forge.domilix.com",
    mark: { background: "#15224a", color: "#7aa6f0" },
  },
  {
    slug: "ujamora",
    name: "Ujamora",
    tagline: "Canaux de fichiers et communautés.",
    url: "https://ujamora.zendaya.tech",
    mark: { background: "#0f2a25", color: "#67c9b1" },
  },
  {
    slug: "riizlou",
    name: "Riizlou",
    tagline: "Création de sites et d’applications par l’IA.",
    url: "https://riizlou.com/",
    mark: { background: "#26200f", color: "#cbc078" },
  },
];

const demoApps: ConnectedApp[] = [
  {
    id: "forge",
    name: "Forge",
    scopes: ["Profil", "Adresse e-mail"],
    connectedAt: "14 novembre 2026",
    mark: { background: "#15224a", color: "#7aa6f0" },
  },
  {
    id: "ujamora",
    name: "Ujamora",
    scopes: ["Profil", "Adresse e-mail", "Fichiers"],
    connectedAt: "2 octobre 2026",
    mark: { background: "#0f2a25", color: "#67c9b1" },
  },
  {
    id: "domilix",
    name: "Domilix",
    scopes: ["Profil"],
    connectedAt: "21 décembre 2026",
    mark: { background: "#2b1b11", color: "#e0a06a" },
  },
];

/**
 * Le jeu d'exemple ne sert QUE tant qu'aucune API n'est configurée.
 *
 * Une fois ZENDAYA_API_URL définie, une panne doit remonter : se rabattre
 * sur les données d'exemple afficherait le compte d'un inconnu comme s'il
 * s'agissait de celui du visiteur, sans même le bandeau d'avertissement,
 * puisque isDemo serait alors faux.
 */
async function fromApi<T>(path: string, fallback: T): Promise<T> {
  if (!API) return fallback;
  const response = await fetch(`${API}${path}`, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`L'API a répondu ${response.status} sur ${path}.`);
  }
  return (await response.json()) as T;
}

export const getAccount = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/me", demoAccount),
);

export const getProducts = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/me/products", demoProducts),
);

export const getConnectedApps = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/me/authorizations", demoApps),
);

/** true tant que l'API n'est pas branchée : l'interface le signale. */
export const isDemo = createServerFn({ method: "GET" }).handler(() => API === "");

/* ------------------------------------------------------------------
   Clés des fournisseurs d'IA (DeepSeek, etc.)

   Règle de sécurité tenue des deux côtés : une clé entre, elle ne
   ressort jamais. L'interface n'affiche qu'un aperçu masqué, calculé
   ici, et l'API devra la chiffrer au repos. Aucune clé n'est écrite
   dans un journal.
   ------------------------------------------------------------------ */

export type ProviderKey = {
  provider: "deepseek";
  label: string;
  /** Aperçu masqué, du type « sk-…a1b2 ». Jamais la clé entière. */
  preview: string | null;
  updatedAt: string | null;
};

const demoKeys: ProviderKey[] = [
  { provider: "deepseek", label: "DeepSeek", preview: null, updatedAt: null },
];

export const getProviderKeys = createServerFn({ method: "GET" }).handler(() =>
  fromApi("/me/provider-keys", demoKeys),
);

/** Ne renvoie que l'aperçu : la clé transmise n'est jamais réémise. */
export const saveProviderKey = createServerFn({ method: "POST" })
  .validator((input: { provider: string; key: string }) => {
    const key = input.key.trim();
    if (key.length < 20) throw new Error("Cette clé est trop courte.");
    return { provider: input.provider, key };
  })
  .handler(async ({ data }) => {
    const preview = `${data.key.slice(0, 3)}…${data.key.slice(-4)}`;
    if (!API) return { preview, saved: false as const };
    const response = await fetch(`${API}/me/provider-keys`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      throw new Error("La clé n'a pas pu être enregistrée. Réessayez.");
    }
    return { preview, saved: true as const };
  });
