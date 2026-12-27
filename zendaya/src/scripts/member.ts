import { ACCOUNT_URL } from "../config";

/**
 * Qui est connecté ? Le tableau de bord le dit, avec le nom et la photo : ils
 * remplacent « Se connecter ». Gardés le temps de l'onglet, pour que le
 * portrait soit là dès l'ouverture de la page suivante.
 */
type Member = { name: string; avatar: string | null };
const KEEP = "zendaya-membre";
const ours = /(^|\.)zendaya\.tech$/;

function show(member: Member | null): void {
  for (const link of document.querySelectorAll<HTMLElement>("[data-guest]")) link.hidden = member !== null;
  for (const link of document.querySelectorAll<HTMLElement>("[data-member]")) {
    link.hidden = member === null;
    if (!member) continue;
    const portrait = link.querySelector<HTMLElement>("[data-portrait]")!;
    const words = member.name.split(/\s+/).filter(Boolean);
    portrait.textContent = words.slice(0, 2).map((word) => word[0]).join("").toUpperCase();
    if (member.avatar?.startsWith("data:image/")) {
      const image = new Image(40, 40);
      image.alt = "";
      image.src = member.avatar;
      portrait.replaceChildren(image);
    }
    link.title = member.name;
    const name = link.querySelector("[data-name]");
    if (name) name.textContent = member.name;
  }
}

if (ACCOUNT_URL && (import.meta.env.PUBLIC_ACCOUNT_URL || ours.test(location.hostname))) {
  const kept = sessionStorage.getItem(KEEP);
  if (kept) show(JSON.parse(kept) as Member);
  void fetch(`${ACCOUNT_URL}/moi`, { credentials: "include", signal: AbortSignal.timeout(8_000) })
    .then(async (answer) => {
      if (!answer.ok) return;
      const member = (await answer.json()) as Member | null;
      show(member);
      if (member) sessionStorage.setItem(KEEP, JSON.stringify(member));
      else sessionStorage.removeItem(KEEP);
    })
    // Le tableau de bord ne répond pas : l'en-tête reste comme il est.
    .catch(() => undefined);
}
