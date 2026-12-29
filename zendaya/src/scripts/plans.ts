import { API_URL, contactHref } from "../config";
import { prices, request } from "../data/offres";

/**
 * Les offres se règlent dans la console d'administration. La page porte celles
 * de data/offres.ts ; l'API donne les vraies, on les met à la place.
 */
const locale = document.documentElement.lang.startsWith("en") ? "en" : "fr";
type Plan = { slug: string; name: string; summary: string; summary_en: string; benefits: string[]; benefits_en: string[]; featured: boolean; price: number; world: number };

function fill(card: HTMLElement, plan: Plan) {
  const put = (what: string, text: string) => { card.querySelector(`[data-${what}]`)!.textContent = text; };
  put("name", plan.name);
  put("summary", locale === "en" && plan.summary_en ? plan.summary_en : plan.summary);
  for (const { currency, market, text } of prices(plan, locale)) card.querySelector(`[data-price=${currency}][data-for=${market}]`)!.textContent = text;
  card.querySelector<HTMLElement>("[data-flag]")!.hidden = !plan.featured;
  const choose = card.querySelector<HTMLAnchorElement>("[data-choose]")!;
  choose.href = contactHref(...request(plan.name, locale));
  choose.textContent = `${locale === "en" ? "Choose" : "Choisir"} ${plan.name.replace("Zendaya ", "")}`;
  const list = card.querySelector("[data-benefits]");
  if (!list) return;
  const line = list.querySelector("li")!;
  list.replaceChildren(...(locale === "en" && plan.benefits_en.length > 0 ? plan.benefits_en : plan.benefits).map((text) => {
    const copy = line.cloneNode() as HTMLElement;
    copy.textContent = text;
    return copy;
  }));
}

async function refresh(grid: HTMLElement) {
  const response = await fetch(`${API_URL}/api/plans`, { signal: AbortSignal.timeout(6_000) });
  if (!response.ok) return;
  const { plans } = (await response.json()) as { plans: Plan[] };
  if (plans.length === 0 || plans.some((plan) => typeof plan.world !== "number")) return;
  const known = new Map([...grid.querySelectorAll<HTMLElement>("[data-plan]")].map((card) => [card.dataset.plan, card]));
  const model = [...known.values()][0]!;
  grid.replaceChildren(...plans.map((plan) => {
    let card = known.get(plan.slug);
    if (!card) {
      // Une offre créée depuis : la carte la plus simple, à son nom.
      card = model.cloneNode(true) as HTMLElement;
      card.classList.remove(`plan--${model.dataset.plan}`);
      card.dataset.plan = plan.slug;
    }
    fill(card, plan);
    return card;
  }));
}

// Une panne, un réseau lent ou une API plus ancienne : les offres de la page restent.
for (const grid of document.querySelectorAll<HTMLElement>("[data-plans]")) refresh(grid).catch(() => {});
