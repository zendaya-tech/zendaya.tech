import { localizedHref, translate, type Locale } from "../i18n";

/**
 * Nos produits, du plus international au plus local. L'accueil montre les quatre
 * premiers ; la page /projets/ les montre tous.
 */
export function projects(locale: Locale) {
  const t = translate(locale);
  return [
    {
      name: "Kora", category: t("Navigateur", "Browser"), theme: "kora", image: t("kora/partage-clair.webp", "kora/partage-en-clair.webp"), width: 1730, height: 1064, mockup: true,
      alt: t("La fenêtre de Kora : une barre latérale avec les onglets, et deux pages côte à côte, Kyoto et Le Cap.", "The Kora window: a sidebar with tabs, and two pages side by side, Kyoto and Cape Town."),
      headline: t("Le navigateur avec une IA qui travaille pour vous.", "The browser with an AI that works for you."),
      description: t("Demandez, et l’assistant agit dans vos pages. Kora range aussi vos onglets par Espaces et réunit vos outils dans une seule fenêtre.", "Ask, and the assistant works inside your pages. Kora also sorts your tabs into Spaces and brings your tools into one window."),
      url: localizedHref(locale, "/kora/"),
      linkLabel: t("Découvrir Kora", "Explore Kora"),
    },
    {
      name: "Riizlou", category: t("Création avec l’IA", "AI website builder"), theme: "riizlou", image: "riizlou-garyson.webp", width: 1600, height: 804, mockup: true,
      alt: t("Éditeur Riizlou avec la conversation à gauche et l’aperçu du site de couture Garyson Clothing à droite", "Riizlou editor with the conversation on the left and a preview of the Garyson Clothing website on the right"),
      headline: t("Créer un site ou une application en décrivant son idée.", "Describe an idea and turn it into a website or app."),
      description: t("Une plateforme pour concevoir, modifier et publier des sites web, des boutiques et des applications métier avec l’IA.", "A platform for designing, editing and publishing websites, online stores and business apps with AI."),
      url: "https://riizlou.com/",
      linkLabel: t("Découvrir Riizlou", "Explore Riizlou"),
    },
    {
      // Photo : Pavel Danilyuk, Pexels 7674983.
      name: "Forge", category: t("ERP pour les commerces", "Retail ERP"), theme: "forge", image: "forge-commandes.webp", width: 1280, height: 800,
      alt: t("Deux personnes emballent des articles dans des cartons d’expédition.", "Two people pack items into shipping boxes."),
      headline: t("Gérez vos ventes, vos stocks et vos finances au même endroit.", "Manage sales, inventory and finances in one place."),
      description: t("Un ERP pour les commerces de tous types, de la boutique au grossiste, en magasin comme en ligne.", "An ERP for every kind of retailer, from small shops to wholesalers, in store and online."),
      url: "https://forge.domilix.com",
      linkLabel: t("Voir le site", "Visit website"),
    },
    {
      // Photo : fahribaabdullah14, Pixabay 5842784.
      name: "Ujamora", category: t("Communauté", "Community"), theme: "ujamora", image: "ujamora-salle-blanche.webp", width: 1280, height: 800,
      alt: t("Une équipe échange dans un bureau aux murs blancs.", "A team talks together in an office with white walls."),
      headline: t("Un canal pour votre groupe, avec tous ses fichiers.", "A channel for your group, with all its files."),
      description: t("Une école, une association ou une équipe y range ses cours, vidéos et documents. Chacun les ouvre sur place, et vous choisissez qui peut entrer.", "A school, an association or a team keeps its courses, videos and documents there. Members open them on the spot, and you choose who can come in."),
      url: localizedHref(locale, "/projets/ujamora/"),
      linkLabel: t("Découvrir Ujamora", "Explore Ujamora"),
    },
    {
      name: "Cacao BIM", category: t("En développement", "In development"), theme: "cacao-bim", image: "cacao-bim.webp", width: 1200, height: 800,
      alt: "",
      headline: t("Faciliter la réception de virements internationaux en Afrique.", "Make it easier to receive international transfers in Africa."),
      description: t("Nous développons Cacao BIM pour aider les particuliers et les entreprises en Afrique à recevoir des virements bancaires depuis l’étranger.", "We’re developing Cacao BIM to help people and businesses in Africa receive bank transfers from abroad."),
    },
  ];
}
