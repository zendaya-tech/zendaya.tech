import { createServerFn } from "@tanstack/react-start";
import { api, ask, clearSession, enter, readOptions } from "./session.ts";

export type { AuthResult } from "./session.ts";

const device = "le tableau de bord";

// L'API vérifie chaque champ et compte les essais : rien n'est redoublé ici.
export const signIn = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string; otp: string }) => input)
  .handler(({ data }) => enter("/browser/auth/sign-in", { ...data, device }));

export const signUp = createServerFn({ method: "POST" })
  .validator((input: { email: string; password: string; name: string }) => input)
  .handler(({ data }) => enter("/browser/auth/sign-up", { ...data, device }));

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
