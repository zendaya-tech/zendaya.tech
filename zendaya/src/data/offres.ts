import type { Locale } from "../i18n";
import { translate } from "../i18n";

/**
 * Les trois abonnements Zendaya : un félin d'Afrique par palier, du plus léger
 * au plus fort. Chacun réunit nos produits et l'aide de l'équipe.
 *
 * Les limites de Riizlou et de Forge sont celles de leurs propres plans
 * (Starter, Pro) : si elles changent là-bas, les changer ici.
 *
 * Le tableau de bord affiche les mêmes offres (dashboard/src/server/account.ts) :
 * modifier les deux, jusqu'au jour où l'API les servira.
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
        "Light and quick: your site online to get started.",
      ),
      benefits: [
        t("Riizlou Starter : 100 crédits IA par mois", "Riizlou Starter: 100 AI credits a month"),
        t("Jusqu’à 5 sites en ligne sur une adresse Riizlou", "Up to 5 live sites on a Riizlou address"),
        t("Kora Browser avec vos favoris et réglages synchronisés", "Kora Browser with your bookmarks and settings synced"),
      ],
      price: t("2 500 FCFA / mois", "2,500 FCFA / month"),
    },
    {
      slug: "caracal",
      name: "Zendaya Caracal",
      summary: t(
        "Il saute plus haut : votre site et votre gestion ensemble.",
        "Jumps higher: your site and your back office together.",
      ),
      benefits: [
        t("Tout ce que contient Serval", "Everything in Serval"),
        t("Forge Starter : 2 utilisateurs et 5 projets actifs", "Forge Starter: 2 users and 5 active projects"),
        t("Une retouche de votre site faite par notre équipe chaque mois", "One edit to your site made by our team every month"),
      ],
      price: t("5 000 FCFA / mois", "5,000 FCFA / month"),
      featured: true,
    },
    {
      slug: "lion",
      name: "Zendaya Lion",
      summary: t(
        "Le plus fort : plus de place pour vos sites, et nos réponses en premier.",
        "The strongest: more room for your sites, and our replies first.",
      ),
      benefits: [
        t("Tout ce que contient Caracal", "Everything in Caracal"),
        t("Riizlou Pro : 500 crédits IA reportables à la place de 100", "Riizlou Pro: 500 AI credits that roll over, instead of 100"),
        t("Sites illimités et votre propre nom de domaine", "Unlimited sites and your own domain name"),
        t("Réponse prioritaire sous 24 h ouvrées", "Priority reply within 24 working hours"),
      ],
      price: t("10 000 FCFA / mois", "10,000 FCFA / month"),
    },
  ];
}
