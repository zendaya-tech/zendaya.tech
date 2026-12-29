/** L'offre choisie sur zendaya.tech, gardée dans cet onglet le temps de se connecter et de payer. */
export const PLAN = "zendaya_offre";
export const DURATIONS = [1, 3, 6, 12];

export type Choice = { slug: string; months: number; seats: number };

/** Lue une seule fois : revenir sur la page ne rouvre pas la fenêtre. */
export function takeChoice(): Choice | null {
  const asked = new URLSearchParams(sessionStorage.getItem(PLAN) ?? "");
  sessionStorage.removeItem(PLAN);
  const slug = asked.get("offre");
  if (!slug) return null;
  const [months, seats] = [Number(asked.get("mois")), Number(asked.get("personnes"))];
  return { slug, months: DURATIONS.includes(months) ? months : 1, seats: Number.isInteger(seats) && seats >= 1 && seats <= 50 ? seats : 1 };
}
