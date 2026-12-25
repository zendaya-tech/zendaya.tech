import { getCookie, setCookie, deleteCookie } from "@tanstack/react-start/server";

/**
 * La session du tableau de bord.
 *
 * Les jetons de l'API vivent dans un cookie httpOnly : le JavaScript de la
 * page ne les voit jamais, seul le serveur du tableau de bord les lit pour
 * appeler l'API. Quand l'accès expire, le jeton de rafraîchissement en
 * obtient un nouveau et le cookie est réécrit.
 */

const ORIGIN = process.env.ZENDAYA_API_URL ?? "";

/** true quand api.zendaya.tech est branchée. */
export const apiLive = ORIGIN.length > 0;

/** L'API range tout ce qui concerne le compte sous /api/browser. */
export const apiUrl = (path: string) => `${ORIGIN}/api/browser${path}`;

const NAME = "zendaya_session";
/** Le rafraîchissement dure 60 jours côté API : le cookie suit. */
const MAX_AGE = 60 * 24 * 3600;

export type Tokens = { access: string; refresh: string };

export function readSession(): Tokens | null {
  const raw = getCookie(NAME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Tokens>;
    if (typeof parsed.access !== "string" || typeof parsed.refresh !== "string") return null;
    return { access: parsed.access, refresh: parsed.refresh };
  } catch {
    return null;
  }
}

export function writeSession(tokens: Tokens): void {
  setCookie(NAME, JSON.stringify(tokens), {
    httpOnly: true,
    sameSite: "lax",
    // En développement le tableau de bord tourne en http : un cookie secure
    // ne serait jamais renvoyé.
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export function clearSession(): void {
  deleteCookie(NAME, { path: "/" });
}

/**
 * Appelle l'API au nom de la personne connectée. Si l'accès a expiré, tente
 * une fois le rafraîchissement, puis rejoue l'appel.
 * Rend null quand personne n'est connecté : à l'appelant de rediriger.
 */
export async function callApi(
  path: string,
  init: RequestInit = {},
): Promise<Response | null> {
  const session = readSession();
  if (!session) return null;

  const send = (access: string) =>
    fetch(apiUrl(path), {
      ...init,
      headers: {
        accept: "application/json",
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...init.headers,
        authorization: `Bearer ${access}`,
      },
    });

  let response = await send(session.access);
  if (response.status !== 401) return response;

  const renewed = await fetch(apiUrl("/auth/refresh"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refresh: session.refresh }),
  });
  if (!renewed.ok) {
    clearSession();
    return null;
  }
  const tokens = (await renewed.json()) as Tokens;
  writeSession({ access: tokens.access, refresh: tokens.refresh });
  response = await send(tokens.access);
  return response;
}
