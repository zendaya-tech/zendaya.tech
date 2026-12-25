import { createServerFn } from "@tanstack/react-start";
import { apiLive, apiUrl, callApi, clearSession, writeSession } from "./session.ts";

/**
 * Connexion et création de compte, contre l'API Zendaya.
 *
 * Le mot de passe ne sert qu'à construire la requête vers l'API : il n'est
 * ni journalisé, ni renvoyé au navigateur, ni conservé ici. Les jetons
 * repartent dans un cookie httpOnly, jamais dans la réponse.
 */

export type AuthResult =
  | { ok: true }
  /** L'API n'est pas branchée : aucun compte n'a été créé ni ouvert. */
  | { ok: false; reason: "not-open" }
  | { ok: false; reason: "rejected"; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Règles minimales côté serveur : le navigateur n'est jamais de confiance. */
function check(input: { email: string; password: string; name?: string }) {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Error("Cette adresse e-mail n’est pas valide.");
  if (input.password.length < 10) {
    throw new Error("Le mot de passe doit faire au moins 10 caractères.");
  }
  if (input.password.length > 200) throw new Error("Ce mot de passe est trop long.");
  const name = input.name?.trim() ?? "";
  if (input.name !== undefined && name.length < 2) {
    throw new Error("Indiquez le nom à afficher sur votre compte.");
  }
  return { email, password: input.password, name };
}

async function enter(path: string, body: Record<string, string>): Promise<AuthResult> {
  if (!apiLive) return { ok: false, reason: "not-open" };
  const response = await fetch(apiUrl(path), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, device: "le tableau de bord" }),
  });
  if (!response.ok) {
    // L'API renvoie un message lisible ; sinon on reste vague plutôt que
    // de révéler si l'adresse existe déjà.
    const detail = (await response.json().catch(() => null)) as { message?: string } | null;
    return {
      ok: false,
      reason: "rejected",
      message: detail?.message ?? "Ces identifiants n’ont pas été acceptés.",
    };
  }
  const tokens = (await response.json()) as { access: string; refresh: string };
  writeSession({ access: tokens.access, refresh: tokens.refresh });
  return { ok: true };
}

export const signIn = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string }) => check(input))
  .handler(({ data }) => enter("/auth/sign-in", { email: data.email, password: data.password }));

export const signUp = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string; name: string }) => check(input))
  .handler(({ data }) =>
    enter("/auth/sign-up", { email: data.email, password: data.password, name: data.name }),
  );

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  // On ferme la session côté API avant d'oublier le cookie, pour qu'elle
  // disparaisse aussi de la liste des appareils connectés.
  await callApi("/auth/logout", { method: "POST" }).catch(() => null);
  clearSession();
  return { ok: true as const };
});
