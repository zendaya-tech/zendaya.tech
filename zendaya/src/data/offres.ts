import type { Locale } from "../i18n";
import { translate } from "../i18n";

/**
 * Les trois abonnements Zendaya : un félin d'Afrique par palier, du plus léger
 * au plus fort. Chacun réunit nos produits et l'aide de l'équipe.
 *
 * Les limites de Riizlou sont celles de ses propres plans (Starter, Pro).
 * Un crédit d'IA vaut mille jetons ; sans abonnement, Kora en donne 500 par
 * semaine (AiSettings.freeWeekly).
 *
 * Les vraies offres sont dans la console, sous Offres : le site les affiche dès
 * que l'API répond. Celles-ci ne servent qu'au premier rendu, et si elle est en panne.
 */
export type Offre = {
  slug: string;
  name: string;
  summary: string;
  benefits: string[];
  /** Le prix d'Afrique : en FCFA, par mois. */
  price: number;
  /** Le prix international : en centimes d'euro, par mois. */
  world: number;
  /** Palier mis en avant : un seul, sinon plus aucun ne ressort. */
  featured?: boolean;
};

const free = (locale: Locale) => (locale === "en" ? "Free" : "Gratuit");
/** Un prix, par mois ; ce qui est gratuit le reste. */
const monthly = (written: string, amount: number, locale: Locale) => (amount === 0 ? written : `${written} / ${locale === "en" ? "month" : "mois"}`);

export const francs = (amount: number, locale: Locale) => (amount === 0 ? free(locale) : `${amount.toLocaleString(locale)} FCFA`);

/**
 * Un prix d'Afrique, écrit en euros : 655,957 FCFA pour un
 * euro (taux fixe), arrondi au ,99 du dessus. 2 500 donne 3,99 € ; 5 000, 7,99 € ; 10 000, 15,99 €.
 * L'API refait les mêmes calculs (api/src/common/money.ts).
 */
export const euroCents = (amount: number) => (amount === 0 ? 0 : Math.ceil(amount / 655.957) * 100 - 1);
export const showEuros = (cents: number, locale: Locale) => (cents / 100).toLocaleString(locale, { style: "currency", currency: "EUR" });
export const euros = (amount: number, locale: Locale) => (amount === 0 ? free(locale) : showEuros(euroCents(amount), locale));

/** Un prix international écrit en FCFA, à la dizaine du dessus : 5,99 € donnent 3 930. */
const francsOf = (cents: number) => Math.ceil((cents * 6.55957) / 10) * 10;

/** Les quatre écritures du prix d'une offre : deux tarifs, deux monnaies. La page en montre une (styles/cards.css). */
export const prices = ({ price, world }: { price: number; world: number }, locale: Locale) => ([
  ["xaf", "africa", francs(price, locale)], ["eur", "africa", euros(price, locale)],
  ["xaf", "world", francs(francsOf(world), locale)], ["eur", "world", world === 0 ? free(locale) : showEuros(world, locale)],
] as const).map(([currency, market, text]) => ({ currency, market, text: monthly(text, price, locale) }));

/** Une année se paie dix mois. Le dashboard et l'API comptent pareil. */
export const share = (months: number, people: number) => people * (months === 12 ? 10 : months);

/** Le total de `count` mois, dans la monnaie et au tarif montrés sur la page. */
export function total({ price, world }: { price: number; world: number }, count: number, currency: string, market: string, locale: Locale): string {
  if (market === "world") return currency === "xaf" ? francs(francsOf(world * count), locale) : showEuros(world * count, locale);
  return currency === "xaf" ? francs(price * count, locale) : showEuros(euroCents(price) * count, locale);
}

/** Le message déjà écrit pour prendre une offre, et son sujet. */
export const request = (name: string, locale: Locale): [string, string] => (locale === "en"
  ? [`Hello, I’d like to take the ${name} plan.`, "Zendaya plan"]
  : [`Bonjour, je voudrais prendre l’abonnement ${name}.`, "Abonnement Zendaya"]);

export function offres(locale: Locale): Offre[] {
  const t = translate(locale);
  return [
    {
      slug: "serval",
      name: "Zendaya Serval",
      summary: t(
        "Léger et rapide : votre site en ligne pour vous lancer.",
        "Light and fast: your website online to get you started.",
      ),
      benefits: [
        t("IA de Kora : 3 fois plus d’usage chaque semaine que sans abonnement", "Kora AI: 3 times more weekly usage than without a plan"),
        t("Synchronisation de Kora : favoris, réglages et sauvegardes sur tous vos PC", "Kora sync: bookmarks, settings and backups on all your PCs"),
        t("Riizlou Starter : 100 crédits IA par mois", "Riizlou Starter: 100 AI credits a month"),
        t("Jusqu’à 5 sites en ligne sur une adresse Riizlou", "Up to 5 live sites on a Riizlou address"),
      ],
      price: 2_500,
      world: 599,
    },
    {
      slug: "caracal",
      name: "Zendaya Caracal",
      summary: t(
        "Il saute plus haut : deux fois plus d’IA, et notre équipe sur votre site.",
        "It leaps higher: twice the AI, and our team on your site.",
      ),
      benefits: [
        t("Tout ce que contient Serval", "Everything in Serval"),
        t("IA de Kora : 6 fois plus d’usage chaque semaine que sans abonnement", "Kora AI: 6 times more weekly usage than without a plan"),
        t("Une retouche de votre site faite par notre équipe chaque mois", "One edit to your site made by our team every month"),
      ],
      price: 5_000,
      world: 1_199,
      featured: true,
    },
    {
      slug: "lion",
      name: "Zendaya Lion",
      summary: t(
        "Le plus fort : le plus d’IA, plus de place pour vos sites, et nos réponses en premier.",
        "The strongest: the most AI, more room for your sites, and our replies first.",
      ),
      benefits: [
        t("Tout ce que contient Caracal", "Everything in Caracal"),
        t("IA de Kora : 12 fois plus d’usage chaque semaine que sans abonnement", "Kora AI: 12 times more weekly usage than without a plan"),
        t("Riizlou Pro : 500 crédits IA reportables à la place de 100", "Riizlou Pro: 500 AI credits that roll over, instead of 100"),
        t("Sites illimités et votre propre nom de domaine", "Unlimited sites and your own domain name"),
        t("Réponse prioritaire sous 24 h ouvrées", "Priority reply within 24 working hours"),
      ],
      price: 10_000,
      world: 2_499,
    },
  ];
}
