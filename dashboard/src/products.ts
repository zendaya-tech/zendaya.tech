import forge from "./icones/forge.png";
import kora from "./icones/kora.svg";
import riizlou from "./icones/riizlou.png";
import ujamora from "./icones/ujamora.png";

/** Nos produits en ligne. Une adresse change rarement : pas besoin de l'API pour cela. */
export const products: { slug: string; name: string; tagline: string; url: string; icon: string }[] = [
  { slug: "kora", name: "Kora", tagline: "Le navigateur avec une IA qui travaille pour vous.", url: "https://zendaya.tech/kora/", icon: kora },
  { slug: "riizlou", name: "Riizlou", tagline: "Création de sites et d’applications par l’IA.", url: "https://riizlou.com/", icon: riizlou },
  { slug: "forge", name: "Forge", tagline: "Logiciel de gestion : plannings, stocks, finances.", url: "https://forge.domilix.com", icon: forge },
  { slug: "ujamora", name: "Ujamora", tagline: "Canaux de fichiers et communautés.", url: "https://ujamora.zendaya.tech", icon: ujamora },
];

/** L'icône du produit que ce texte nomme : « IA de Kora… », « riizlou ». */
export const iconOf = (text: string) => products.find(({ slug }) => new RegExp(`\\b${slug}\\b`, "i").test(text))?.icon;
