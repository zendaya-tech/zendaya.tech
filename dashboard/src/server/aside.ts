import { MAX } from "../accounts.ts";
import { ask, enter, readAside, readSession, type Tokens, writeAside } from "./session.ts";

/** Les comptes mis de côté, côté serveur seulement : ici, on tient les jetons. */

export type Person = { id: number; name: string; email: string; avatar: string | null };
export const who = async (all: Tokens[]) =>
  all.length === 0 ? [] : (await ask<{ accounts: (Person | null)[] }>("/browser/auth/accounts", { refresh: all.map(({ refresh }) => refresh) })).accounts;
export const close = async (all: Tokens[]) => {
  if (all.length > 0) await ask("/browser/auth/close", { refresh: all.map(({ refresh }) => refresh) });
};
export const every = () => {
  const active = readSession();
  return [...(active ? [active] : []), ...readAside()];
};

/** Entrer sans quitter les comptes déjà ouverts. Le même compte ne se garde pas deux fois. */
export const join = (path: string, body: object) => enter(path, body, async (made) => {
  const known = every().slice(0, 2 * MAX - 1);
  // Une panne ici ne doit pas empêcher d'entrer : on garde tout, on triera la prochaine fois.
  const people = await who([made, ...known]).catch(() => null);
  const seen = new Set([people?.[0]?.id]);
  const kept = people ? known.filter((_, index) => {
    const id = people[index + 1]?.id;
    if (id === undefined || seen.has(id)) return false;
    return Boolean(seen.add(id));
  }).slice(0, MAX - 1) : known.slice(0, MAX - 1);
  await close(known.filter((one) => !kept.includes(one))).catch(() => null);
  writeAside(kept);
});
