import type { Mark } from "./server/account";

/** Nos produits en ligne. Une adresse change rarement : pas besoin de l'API pour cela. */
export const products: { slug: string; name: string; tagline: string; url: string; mark: Mark }[] = [
  {
    slug: "forge",
    name: "Forge",
    tagline: "Logiciel de gestion : plannings, stocks, finances.",
    url: "https://forge.domilix.com",
    mark: { background: "#15224a", color: "#7aa6f0" },
  },
  {
    slug: "ujamora",
    name: "Ujamora",
    tagline: "Canaux de fichiers et communautés.",
    url: "https://ujamora.zendaya.tech",
    mark: { background: "#0f2a25", color: "#67c9b1" },
  },
  {
    slug: "riizlou",
    name: "Riizlou",
    tagline: "Création de sites et d’applications par l’IA.",
    url: "https://riizlou.com/",
    mark: { background: "#26200f", color: "#cbc078" },
  },
];
