import { redirect } from "@tanstack/react-router";
import { deleteCookie, getCookie, getRequestHeader, setCookie } from "@tanstack/react-start/server";

/**
 * La session, et les appels à l'API.
 *
 * Les jetons vivent dans un cookie httpOnly : le JavaScript de la page ne les
 * voit jamais, seul ce serveur les lit. Le même fichier existe dans dashboard/
 * et admin/, au nom du cookie près : corriger les deux. Seul celui-ci sert
 * aussi plusieurs comptes à la fois (aside.ts, switch.ts) : d'où ses exports.
 */

const ORIGIN = process.env.ZENDAYA_API_URL || "http://127.0.0.1:3003";
const NAME = "zendaya_session";
/** Le rafraîchissement dure 60 jours côté API : le cookie suit. */
const MAX_AGE = 60 * 24 * 3600;
/** L'API, vue du navigateur : les photos publiques, et la liste des comptes de l'appareil. */
export const PUBLIC = process.env.ZENDAYA_API_PUBLIC_URL || (process.env.NODE_ENV === "production" ? "https://api.zendaya.tech" : "http://127.0.0.1:3003");

export type Tokens = { access: string; refresh: string };

const apiUrl = (path: string) => `${ORIGIN}/api${path}`;

const isTokens = (given: unknown): given is Tokens =>
  typeof given === "object" && given !== null && "access" in given && typeof given.access === "string" && "refresh" in given && typeof given.refresh === "string";
/** Un cookie abîmé vaut un cookie absent. */
export function readCookie(name: string): unknown {
  try {
    return JSON.parse(getCookie(name) ?? "");
  } catch {
    return null;
  }
}
export function readSession(): Tokens | null {
  const given = readCookie(NAME);
  return isTokens(given) ? { access: given.access, refresh: given.refresh } : null;
}

export const hasSession = () => readSession() !== null;

export const writeSession = ({ access, refresh }: Tokens) => keepCookie(NAME, { access, refresh });
export const dropCookie = (name: string) => deleteCookie(name, { path: "/" });
export function keepCookie(name: string, value: object) {
  setCookie(name, JSON.stringify(value), {
    httpOnly: true,
    sameSite: "lax",
    // En développement on est en http : un cookie secure ne reviendrait jamais.
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export const clearSession = () => dropCookie(NAME);

/** Les autres comptes ouverts ici, mis de côté : le même secret, la même durée. */
const ASIDE = "zendaya_comptes";
export const readAside = (): Tokens[] => {
  const given = readCookie(ASIDE);
  return Array.isArray(given) ? given.filter(isTokens).map(({ access, refresh }) => ({ access, refresh })) : [];
};
export const writeAside = (all: Tokens[]) => (all.length > 0 ? keepCookie(ASIDE, all) : dropCookie(ASIDE));

/**
 * Un jeton de rafraîchissement ne sert qu'une fois : le renvoyer après coup
 * ressemble à un vol, et l'API ferme la session. Or une page charge plusieurs
 * choses à la fois. Tous ceux qui arrivent avec le même jeton partagent donc
 * la même réponse, gardée une minute.
 */
const renewing = new Map<string, Promise<Tokens | null>>();

function renew(refresh: string): Promise<Tokens | null> {
  const known = renewing.get(refresh);
  if (known) return known;
  const asked = fetch(apiUrl("/browser/auth/refresh"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refresh }),
  }).then(async (response) => {
    if (response.ok) return (await response.json()) as Tokens;
    if (response.status === 401) return null;
    // Une panne n'est pas une session finie : on ne déconnecte personne.
    throw new Error("Le service des comptes ne répond pas. Réessayez.");
  });
  renewing.set(refresh, asked);
  asked.catch(() => renewing.delete(refresh));
  setTimeout(() => renewing.delete(refresh), 60_000).unref();
  return asked;
}

async function explain(response: Response): Promise<Error> {
  const body = (await response.json().catch(() => null)) as { message?: string } | null;
  return new Error(body?.message ?? "Le service des comptes ne répond pas. Réessayez.");
}

/** Appelle l'API au nom de la personne connectée ; sans session, renvoie à la connexion. */
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const session = readSession();
  if (!session) throw redirect({ to: "/connexion" });
  const send = (access: string) =>
    fetch(apiUrl(path), {
      method,
      headers: {
        authorization: `Bearer ${access}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let response = await send(session.access);
  if (response.status === 401) {
    const tokens = await renew(session.refresh);
    if (!tokens) {
      clearSession();
      throw redirect({ to: "/connexion" });
    }
    writeSession(tokens);
    response = await send(tokens.access);
  }
  if (!response.ok) throw await explain(response);
  return (await response.json()) as T;
}

export type AuthResult = { ok: true } | { ok: false; otp: boolean; strong: boolean; taken: boolean; message: string };

/** L'appareil où le code à six chiffres n'est plus demandé, pendant trente jours. */
const TRUST = `${NAME}_confiance`;

/** Sans session : une connexion, un lien reçu par e-mail. */
function knock(path: string, body: object): Promise<Response> {
  // Sans l'adresse du visiteur, l'API compterait les essais de tout le monde ensemble.
  const ip = getRequestHeader("x-real-ip");
  return fetch(apiUrl(path), {
    method: "POST",
    headers: { "content-type": "application/json", ...(ip ? { "x-real-ip": ip } : {}) },
    body: JSON.stringify(body),
  });
}

/** Ouvre une session. Le mot de passe ne fait que passer : ni gardé, ni journalisé. `before` range le compte déjà ouvert. */
export async function enter(path: string, body: object, before?: (made: Tokens) => Promise<void>): Promise<AuthResult> {
  const response = await knock(path, { ...body, trust: getCookie(TRUST) ?? "" });
  if (!response.ok) {
    const { code, message } = (await response.json().catch(() => ({}))) as { code?: string; message?: string };
    return { ok: false, otp: code === "otp", strong: code === "strong", taken: response.status === 409, message: message ?? "Le service des comptes ne répond pas. Réessayez." };
  }
  const { trust, ...tokens } = (await response.json()) as Tokens & { trust?: string };
  await before?.(tokens);
  writeSession(tokens);
  if (trust) setCookie(TRUST, trust, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 24 * 3600,
  });
  return { ok: true };
}

/** Un appel ouvert à tous, au nom du visiteur. */
export async function ask<T>(path: string, body: object): Promise<T> {
  const response = await knock(path, body);
  if (!response.ok) throw await explain(response);
  return (await response.json()) as T;
}

/** Ce que l'API sait faire ici. Une panne ne doit pas cacher la page de connexion. */
export async function readOptions(): Promise<{ mail: boolean }> {
  const response = await fetch(apiUrl("/browser/auth/options")).catch(() => null);
  return response?.ok ? ((await response.json()) as { mail: boolean }) : { mail: false };
}

const TIME_ZONE = "Africa/Douala";
/** Écrites ici, pas dans la page : serveur et navigateur donneraient deux textes différents. */
export const day = (at: number, locale = "fr-FR") => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: TIME_ZONE }).format(at);
export const moment = (at: number, locale = "fr-FR") =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE }).format(at);
