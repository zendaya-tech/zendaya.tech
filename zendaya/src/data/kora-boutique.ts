/** Les applications de la boutique. Le catalogue vient de Kora
 * (`outils/publier-addon.ps1`) ; ici, seulement sa traduction. */
import catalogue from "./kora-boutique.json";

const english: Record<string, [name: string, about: string]> = {
  ambiance: ["Ambiance", "Changes the backgrounds and the rounded frame around the page, and writes on it"],
  caisse: ["Till", "Sell, print the receipt, track your stock. As a team: the seller sells, the manager sees everything"],
  "compteur-de-temps": ["Time counter", "The time spent in Kora today, and the clock"],
  eleve: ["Student", "Grades, homework, lessons and revision. The AI writes questions from your lessons"],
  "ma-boutique": ["My shop", "Products, customers and expenses in a single app with several pages"],
  "mes-depenses": ["My expenses", "Note your spending and follow your monthly budget. The AI can add some for you"],
  "prospects-whatsapp": ["WhatsApp leads", "Who to follow up with, when, and with which message"],
  "suivi-mobile-money": ["Mobile Money tracker", "Paste your operator’s texts: money in, money out, fees and matched sales"],
  "tri-par-site": ["Sort by site", "Puts each new tab in the group of its site"],
};

export const apps = catalogue.addons.map((app) => {
  const [nameEn, aboutEn] = english[app.id] ?? [app.name, app.about];
  return { ...app, nameEn, aboutEn };
});

export const products = [
  { name: "Riizlou", url: "https://riizlou.com/", color: "#e0457b", about: "Crée des sites et des applications avec l’IA", aboutEn: "Builds websites and apps with AI" },
  { name: "Forge", url: "https://forge.domilix.com", color: "#e2703a", about: "Ventes, stocks et comptes de l’entreprise", aboutEn: "Sales, stock and accounts for your business" },
  { name: "Ujamora", url: "/projets/ujamora", color: "#0f9d74", about: "Des espaces pour faire vivre une communauté", aboutEn: "Spaces to keep a community alive" },
];
