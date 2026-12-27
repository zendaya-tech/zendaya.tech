import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { api, ask, clearSession, enter, readOptions } from "./session.ts";

export type { AuthResult } from "./session.ts";

/** Le nom de l'appareil, que la personne relira dans sa liste : « Tableau de bord, Chrome sur Windows ». */
function deviceName() {
  const agent = getRequestHeader("user-agent") ?? "";
  const browser = /Edg\//.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera" : /Firefox\//.test(agent) ? "Firefox"
    : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "navigateur";
  const system = /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iPhone" : /Windows/.test(agent) ? "Windows"
    : /Mac OS/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";
  return `Tableau de bord, ${browser}${system ? ` sur ${system}` : ""}`;
}

// L'API vérifie chaque champ et compte les essais : rien n'est redoublé ici.
export const signIn = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string; otp: string; remember: boolean }) => input)
  .handler(({ data }) => enter("/browser/auth/sign-in", { ...data, device: deviceName() }));

export const signUp = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string; name: string; referral: string; terms: boolean }) => input)
  .handler(({ data }) => enter("/browser/auth/sign-up", { ...data, device: deviceName() }));

/** La question que l'appareil signe avec sa clé d'accès, puis sa réponse. */
export const askPasskey = createServerFn({ method: "POST" }).handler(async () => JSON.stringify(await ask<unknown>("/browser/auth/passkey/options", {})));
export const signInWithPasskey = createServerFn({ method: "POST" })
  .validator((input: { answer: string }) => input)
  .handler(({ data }) => enter("/browser/auth/passkey", { answer: JSON.parse(data.answer) as unknown, device: deviceName() }));

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  // Côté API d'abord, pour que l'appareil quitte aussi la liste.
  await api("/browser/auth/logout", "POST").catch(() => null);
  clearSession();
});

// --- Les liens reçus par e-mail ---

export const getOptions = createServerFn({ method: "GET" }).handler(() => readOptions());

export const forgotPassword = createServerFn({ method: "POST" })
  .validator((input: { email: string }) => input)
  .handler(async ({ data }) => {
    await ask("/browser/auth/forgot", data);
  });

export const resetPassword = createServerFn({ method: "POST" })
  .validator((input: { token: string; password: string }) => input)
  .handler(async ({ data }) => {
    await ask("/browser/auth/reset", data);
  });

export const confirmEmail = createServerFn({ method: "POST" })
  .validator((input: { token: string }) => input)
  .handler(({ data }) => ask<{ email: string }>("/browser/auth/confirm-email", data));
