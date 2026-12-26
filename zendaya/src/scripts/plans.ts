import { API_URL } from "../config";

/**
 * Les prix se règlent dans la console d'administration. La page porte ceux de
 * data/offres.ts ; si l'API en donne d'autres, on les affiche à la place.
 */
const locale = document.documentElement.lang.startsWith("en") ? "en" : "fr";

async function refresh() {
  const response = await fetch(`${API_URL}/api/plans`, { signal: AbortSignal.timeout(6_000) });
  if (!response.ok) return;
  const { plans } = (await response.json()) as { plans: { slug: string; price: number }[] };
  for (const { slug, price } of plans) {
    const spot = document.querySelector(`[data-plan="${CSS.escape(slug)}"] .studio-plan__price`);
    if (!spot || !Number.isInteger(price)) continue;
    if (price === 0) spot.textContent = locale === "en" ? "Free" : "Gratuit";
    else spot.textContent = `${price.toLocaleString(locale)} FCFA / ${locale === "en" ? "month" : "mois"}`;
  }
}

// Une panne ou un réseau lent : les prix de la page restent.
refresh().catch(() => {});
