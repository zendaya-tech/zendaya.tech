import { createServerFn } from "@tanstack/react-start";
import { redirect } from "@tanstack/react-router";
import { apiLive, callApi } from "./session.ts";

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
  /** Photo de profil, ou null : l'interface retombe alors sur les initiales. */
  avatarUrl: string | null;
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
  avatarUrl: null,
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
 * Produits et applications autorisées : l'API ne les sert pas
 * encore. Ils restent un jeu d'exemple même quand elle est branchée, et le
 * bandeau de la page le dit. Pointer vers des routes inexistantes ferait
 * échouer la page, ce qui serait pire.
 */
const stillSample = <T,>(sample: T): T => sample;

/** Initiales affichées quand il n'y a pas de photo. */
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts[1][0] + parts[0][0];
  return letters.toUpperCase();
}

/**
 * Le compte de la personne connectée, ou null quand personne ne l'est.
 * Sans API, on rend le compte d'exemple : l'application reste montrable.
 */
export const getAccount = createServerFn({ method: "GET" }).handler(
  async (): Promise<Account | null> => {
    if (!apiLive) return demoAccount;

    const response = await callApi("/account");
    if (!response) return null;
    if (!response.ok) throw new Error(`L'API a répondu ${response.status} sur /account.`);
    const user = (await response.json()) as {
      name: string;
      email: string;
      avatar: string | null;
    };

    // Le nombre d'appareils vient d'une autre route ; s'il manque, on
    // préfère afficher 1 plutôt que de faire échouer toute la page.
    let sessions = 1;
    const open = await callApi("/account/sessions");
    if (open?.ok) {
      const body = (await open.json()) as { sessions: unknown[] };
      sessions = Array.isArray(body.sessions) ? body.sessions.length : 1;
    }

    return {
      name: user.name,
      email: user.email,
      initials: initialsOf(user.name),
      avatarUrl: user.avatar,
      // L'API ne sait encore ni confirmer une adresse, ni gérer la double
      // authentification : l'interface montre donc « à faire », pas « fait ».
      emailVerified: false,
      twoFactor: false,
      sessions,
    };
  },
);

export const getProducts = createServerFn({ method: "GET" }).handler(() =>
  stillSample(demoProducts),
);

export const getConnectedApps = createServerFn({ method: "GET" }).handler(() =>
  stillSample(demoApps),
);

/**
 * true tant que des données d'exemple sont affichées. Le compte est réel dès
 * que l'API est branchée, mais produits et applications n'ont
 * pas encore de route chez elle : le bandeau reste donc affiché.
 */
export const isDemo = createServerFn({ method: "GET" }).handler(() => true);

/**
 * Le compte, ou une redirection vers la page de connexion. À utiliser dans
 * les loaders : aucune page du compte ne doit s'afficher sans session.
 */
export async function requireAccount(): Promise<Account> {
  const account = await getAccount();
  if (!account) throw redirect({ to: "/connexion" });
  return account;
}

/* ------------------------------------------------------------------
   Abonnements

   Les trois offres Zendaya, les mêmes que sur le site public
   (zendaya/src/data/offres.ts) : modifier les deux, jusqu'au jour où
   l'API servira les offres et l'abonnement de chaque compte.
   ------------------------------------------------------------------ */

export type Subscription = {
  slug: string;
  name: string;
  /**
   * Sigle affiché dans la pastille. Donné explicitement : deux offres
   * peuvent commencer par la même lettre.
   */
  code: string;
  /** Ce que couvre l'offre, en une phrase. */
  summary: string | null;
  /** Ce que l'offre apporte, point par point. Chaque palier reprend le précédent. */
  benefits: string[];
  /** Prix déjà mis en forme par l'API (« 15 000 FCFA / mois »). */
  price: string | null;
  status: "active" | "inactive";
  /** Prochaine échéance d'un abonnement actif. */
  renewsOn: string | null;
  mark: { background: string; color: string };
};

/** Personne n'a encore souscrit en ligne : aucune n'est affichée comme active. */
const plans: Subscription[] = [
  {
    slug: "serval",
    code: "SV",
    name: "Zendaya Serval",
    summary: "Léger et rapide : votre site en ligne pour vous lancer.",
    benefits: [
      "Riizlou Starter : 100 crédits IA par mois",
      "Jusqu’à 5 sites en ligne sur une adresse Riizlou",
      "Kora Browser avec vos favoris et réglages synchronisés",
    ],
    price: "2 500 FCFA / mois",
    status: "inactive",
    renewsOn: null,
    mark: { background: "#26200f", color: "#cbc078" },
  },
  {
    slug: "caracal",
    code: "CA",
    name: "Zendaya Caracal",
    summary: "Il saute plus haut : votre site et votre gestion ensemble.",
    benefits: [
      "Tout ce que contient Serval",
      "Forge Starter : 2 utilisateurs et 5 projets actifs",
      "Une retouche de votre site faite par notre équipe chaque mois",
    ],
    price: "5 000 FCFA / mois",
    status: "inactive",
    renewsOn: null,
    mark: { background: "#1b1430", color: "#a88bff" },
  },
  {
    slug: "lion",
    code: "LI",
    name: "Zendaya Lion",
    summary: "Le plus fort : plus de place pour vos sites, et nos réponses en premier.",
    benefits: [
      "Tout ce que contient Caracal",
      "Riizlou Pro : 500 crédits IA reportables à la place de 100",
      "Sites illimités et votre propre nom de domaine",
      "Réponse prioritaire sous 24 h ouvrées",
    ],
    price: "10 000 FCFA / mois",
    status: "inactive",
    renewsOn: null,
    mark: { background: "#2b1b11", color: "#e0a06a" },
  },
];

export const getSubscriptions = createServerFn({ method: "GET" }).handler(() =>
  plans,
);

/* ------------------------------------------------------------------
   Photo de profil

   Le navigateur envoie une image déjà réduite, en data URL. On la
   vérifie ici avant de la transmettre : l'octet reçu d'un client n'est
   jamais de confiance, et une image sans limite de taille est un moyen
   simple de saturer le stockage.
   ------------------------------------------------------------------ */

/** L'API n'accepte que du PNG ou du JPEG, et refuse le SVG, qui porte du code. */
const AVATAR_TYPES = ["image/png", "image/jpeg"];
/** 500 Ko décodés : la limite de l'API. */
const AVATAR_MAX_BYTES = 500_000;

export const saveAvatar = createServerFn({ method: "POST" })
  .validator((input: { dataUrl: string | null }) => {
    if (input.dataUrl === null) return { dataUrl: null };
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(input.dataUrl);
    if (!match) throw new Error("Ce fichier n'est pas une image valide.");
    const [, mime, base64] = match;
    if (!AVATAR_TYPES.includes(mime)) throw new Error("Formats acceptés : PNG ou JPEG.");
    // 4 caractères de base64 pour 3 octets : inutile de décoder pour mesurer.
    const bytes = Math.floor((base64.length * 3) / 4);
    if (bytes > AVATAR_MAX_BYTES) throw new Error("Cette image est trop lourde. Choisissez-en une plus petite.");
    return { dataUrl: input.dataUrl };
  })
  .handler(async ({ data }) => {
    if (!apiLive) return { saved: false as const, avatarUrl: data.dataUrl };
    const response = await callApi("/account/avatar", {
      method: "PUT",
      body: JSON.stringify({ picture: data.dataUrl }),
    });
    if (!response) throw new Error("Votre session a expiré. Reconnectez-vous.");
    if (!response.ok) {
      const detail = (await response.json().catch(() => null)) as { message?: string } | null;
      throw new Error(detail?.message ?? "La photo n'a pas pu être enregistrée. Réessayez.");
    }
    const body = (await response.json()) as { avatar: string | null };
    return { saved: true as const, avatarUrl: body.avatar };
  });

/** Le nom affiché sur le compte. */
export const saveName = createServerFn({ method: "POST" })
  .validator((input: { name: string }) => {
    const name = input.name.trim();
    if (name.length < 2) throw new Error("Indiquez le nom à afficher sur votre compte.");
    if (name.length > 80) throw new Error("Ce nom est trop long.");
    return { name };
  })
  .handler(async ({ data }) => {
    if (!apiLive) return { saved: false as const, name: data.name };
    const response = await callApi("/account", {
      method: "PATCH",
      body: JSON.stringify({ name: data.name }),
    });
    if (!response) throw new Error("Votre session a expiré. Reconnectez-vous.");
    if (!response.ok) throw new Error("Ce nom n'a pas pu être enregistré. Réessayez.");
    const body = (await response.json()) as { name: string };
    return { saved: true as const, name: body.name };
  });
