import { ACCOUNT_URL, API_URL, contactHref, hasAccounts } from "../config";
import { prices, request, share, total } from "../data/offres";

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
  card.dataset.amount = String(plan.price);
  card.dataset.world = String(plan.world);
  for (const { currency, market, text } of prices(plan, locale)) card.querySelector(`[data-price=${currency}][data-for=${market}]`)!.textContent = text;
  card.querySelector<HTMLElement>("[data-flag]")!.hidden = !plan.featured;
  const choose = card.querySelector<HTMLAnchorElement>("[data-choose]")!;
  choose.href = hasAccounts ? `${ACCOUNT_URL}/acheter#offre=${encodeURIComponent(plan.slug)}` : contactHref(...request(plan.name, locale));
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
      // Une offre créée depuis : la carte la plus simple, à son nom, avec notre logo.
      card = model.cloneNode(true) as HTMLElement;
      card.classList.remove(`plan--${model.dataset.plan}`);
      card.dataset.plan = plan.slug;
      const image = card.querySelector<HTMLImageElement>("[data-animal]")!;
      image.src = "/assets/logos/symbole-violet.svg";
      image.classList.add("is-logo");
    }
    fill(card, plan);
    return card;
  }));
}

// Une panne, un réseau lent ou une API plus ancienne : les offres de la page restent.
for (const grid of document.querySelectorAll<HTMLElement>("[data-plans]")) refresh(grid).catch(() => {});

/** La fenêtre : une durée, un nombre de personnes, le total, puis le paiement dans le compte Zendaya. */
const order = document.querySelector<HTMLDialogElement>("[data-order]");
if (order) {
  const get = <T extends HTMLElement>(what: string) => order.querySelector<T>(`[data-order-${what}]`)!;
  const form = order.querySelector("form")!;
  const people = form.elements.namedItem("people") as HTMLInputElement;
  const root = document.documentElement.dataset;
  let card: HTMLElement | null = null;

  const count = () => Math.min(50, Math.max(1, Math.trunc(people.valueAsNumber) || 1));
  const tell = () => {
    if (!card) return;
    const months = Number(new FormData(form).get("months"));
    const plan = { price: Number(card.dataset.amount), world: Number(card.dataset.world) };
    const [currency, market] = [root.currency ?? "xaf", root.market ?? "africa"];
    get("total").textContent = total(plan, share(months, count()), currency, market, locale);
    get("price").textContent = card.querySelector(`[data-price=${currency}][data-for=${market}]`)!.textContent;
    get<HTMLAnchorElement>("pay").href = `${order.dataset.account}#${new URLSearchParams({ offre: card.dataset.plan!, mois: String(months), personnes: String(count()) })}`;
  };

  document.addEventListener("click", (event) => {
    const link = (event.target as Element).closest<HTMLElement>("[data-choose]");
    const chosen = link?.closest<HTMLElement>("[data-plan]");
    // Une offre gratuite n'a rien à régler : le compte suffit. Ctrl + clic ouvre un onglet, comme partout.
    if (!chosen || chosen.dataset.amount === "0" || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    card = chosen;
    form.reset();
    const name = chosen.querySelector("[data-name]")!.textContent!;
    get("name").textContent = name;
    get("art").dataset.orderArt = chosen.dataset.plan;
    get("art").querySelector("img")!.src = chosen.querySelector<HTMLImageElement>("[data-animal]")!.src;
    const ask = order.querySelector<HTMLAnchorElement>("[data-order-ask]");
    if (ask) ask.href = contactHref(...request(name, locale));
    tell();
    order.showModal();
  });
  form.addEventListener("input", tell);
  people.addEventListener("change", () => { people.value = String(count()); tell(); });
  for (const [what, step] of [["less", -1], ["more", 1]] as const)
    form.querySelector(`[data-${what}]`)!.addEventListener("click", () => { people.value = String(Math.min(50, Math.max(1, count() + step))); tell(); });
  // Entrée dans un champ envoie le formulaire : on avance, on ne ferme pas.
  people.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); get<HTMLAnchorElement>("pay").click(); } });
  // Un clic sur le fond ferme.
  order.addEventListener("click", (event) => { if (event.target === order) order.close(); });
}
