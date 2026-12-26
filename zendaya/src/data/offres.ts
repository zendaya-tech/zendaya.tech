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
 * L'API garde ces mêmes offres dans sa base et les sert au tableau de bord :
 * un avantage changé ici se change aussi dans la console, sous Offres.
 */
export type Offre = {
  slug: string;
  name: string;
  summary: string;
  benefits: string[];
  /** « 5 000 FCFA / mois ». null : la carte dit « Tarif sur demande ». */
  price: string | null;
  /** Palier mis en avant : un seul, sinon plus aucun ne ressort. */
  featured?: boolean;
};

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
        t("IA de Kora : 1 500 crédits par semaine, 3 fois plus que sans abonnement", "Kora AI: 1,500 credits a week, 3 times more than without a plan"),
        t("Synchronisation de Kora : favoris, réglages et sauvegardes sur tous vos PC", "Kora sync: bookmarks, settings and backups on all your PCs"),
        t("Riizlou Starter : 100 crédits IA par mois", "Riizlou Starter: 100 AI credits a month"),
        t("Jusqu’à 5 sites en ligne sur une adresse Riizlou", "Up to 5 live sites on a Riizlou address"),
      ],
      price: t("2 500 FCFA / mois", "2,500 FCFA / month"),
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
        t("IA de Kora : 3 000 crédits par semaine, 6 fois plus que sans abonnement", "Kora AI: 3,000 credits a week, 6 times more than without a plan"),
        t("Une retouche de votre site faite par notre équipe chaque mois", "One edit to your site made by our team every month"),
      ],
      price: t("5 000 FCFA / mois", "5,000 FCFA / month"),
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
        t("IA de Kora : 6 000 crédits par semaine, 12 fois plus que sans abonnement", "Kora AI: 6,000 credits a week, 12 times more than without a plan"),
        t("Riizlou Pro : 500 crédits IA reportables à la place de 100", "Riizlou Pro: 500 AI credits that roll over, instead of 100"),
        t("Sites illimités et votre propre nom de domaine", "Unlimited sites and your own domain name"),
        t("Réponse prioritaire sous 24 h ouvrées", "Priority reply within 24 working hours"),
      ],
      price: t("10 000 FCFA / mois", "10,000 FCFA / month"),
    },
  ];
}
