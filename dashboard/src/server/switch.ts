import { createServerFn } from "@tanstack/react-start";
import { MAX, type Opened } from "../accounts.ts";
import { initialsOf } from "./account.ts";
import { close, every, who } from "./aside.ts";
import { api, clearSession, PUBLIC, readAside, readSession, writeAside, writeSession } from "./session.ts";

/**
 * Plusieurs comptes sur le même appareil. Un seul est ouvert ; les autres
 * attendent dans leur propre cookie httpOnly. L'API dit de qui est chaque
 * jeton : la page ne reçoit que des noms, jamais les jetons.
 */

/** Les comptes ouverts ici. `others` : sans celui de la page. Une panne ne montre personne. */
const opened = async (others: boolean): Promise<Opened[]> => {
  const active = readSession();
  const all = others ? readAside() : every();
  const people = await who(all).catch(() => []);
  return people.flatMap((one, index) => (one ? [{ ...one, initials: initialsOf(one.name), current: !others && active !== null && index === 0 }] : []));
};
export const getOthers = createServerFn({ method: "GET" }).handler(() => opened(true));
export const getOpened = createServerFn({ method: "GET" }).handler(() => opened(false));

export const switchTo = createServerFn({ method: "POST" })
  .validator((input: { id: number }) => input)
  .handler(async ({ data }) => {
    const all = every();
    const people = await who(all);
    const at = people.findIndex((one) => one?.id === data.id);
    if (at < 0) throw new Error("Ce compte s'est déconnecté. Connectez-vous de nouveau.");
    writeSession(all[at]!);
    writeAside(all.filter((_, index) => index !== at && people[index]));
  });

/** Fermer un compte d'ici, ou tous. Côté API d'abord : tant qu'elle n'a pas répondu, il est encore ouvert. */
export const signOut = createServerFn({ method: "POST" })
  .validator((input: { id?: number; everyone?: boolean }) => input)
  .handler(async ({ data }) => {
    const active = readSession();
    const aside = readAside();
    if (data.everyone) {
      await close(every().slice(0, 2 * MAX));
      clearSession();
      return writeAside([]);
    }
    if (data.id === undefined) {
      if (active) await close([active]);
      return clearSession();
    }
    const all = every();
    const people = await who(all);
    const gone = all.filter((_, index) => people[index]?.id === data.id);
    await close(gone);
    if (active && gone.includes(all[0]!)) clearSession();
    writeAside(aside.filter((one) => !gone.some(({ refresh }) => refresh === one.refresh)));
  });

/** Un billet que le navigateur porte lui-même à l'API : ce compte se propose alors à Kora et aux applications (auth.controller.ts). */
export const shareAccount = createServerFn({ method: "POST" }).handler(async () => ({
  ...await api<{ ticket: string }>("/browser/auth/ticket", "POST", {}), url: `${PUBLIC}/api/browser/auth/keep`,
}));
