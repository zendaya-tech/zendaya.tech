export const services = [
  {
    slug: "app-development",
    label: "App Development",
    title: "Des applications pensées pour vos équipes.",
    description: "Nous concevons des applications web et mobiles qui simplifient le travail de terrain et la gestion au bureau.",
    image: "service-app.webp",
    offerings: [
      { id: "applications-metier", title: "Applications métier", text: "Centralisez les demandes, les stocks, les plannings ou les interventions dans un outil adapté à vos opérations." },
      { id: "applications-mobiles", title: "Applications mobiles", text: "Donnez à vos équipes et à vos clients une interface conçue pour leurs usages sur téléphone." },
      { id: "automatisation", title: "Intégrations et automatisation", text: "Reliez vos outils et automatisez la saisie, les validations et les notifications." },
    ],
    example: { name: "Forge", text: "Un ERP qui réunit planning, stocks et finances.", href: "https://forge.domilix.com" },
  },
  {
    slug: "web-development",
    label: "Web Development",
    title: "Des sites web qui servent votre activité.",
    description: "Nous créons des vitrines, des boutiques et des plateformes web faciles à utiliser sur ordinateur comme sur mobile.",
    image: "service-web.webp",
    offerings: [
      { id: "sites-vitrines", title: "Sites vitrines", text: "Présentez clairement vos services et donnez à vos visiteurs un moyen simple de vous contacter." },
      { id: "commerce-en-ligne", title: "Commerce en ligne", text: "Structurez votre catalogue et fluidifiez le parcours, de la découverte du produit à la commande." },
      { id: "refonte", title: "Refonte et performance", text: "Améliorez la navigation, les temps de chargement et la structure des pages d’un site existant." },
    ],
    example: { name: "Ujamora", text: "Une plateforme web pour partager des fichiers au sein de communautés.", href: "/projets/ujamora" },
  },
  {
    slug: "marketing",
    label: "Marketing",
    title: "Aidez les bons clients à vous trouver.",
    description: "Nous travaillons sur le référencement, les contenus et les campagnes pour rendre votre offre plus visible et plus claire.",
    image: "service-marketing.webp",
    offerings: [
      { id: "referencement", title: "Référencement naturel", text: "Organisez vos pages autour des recherches de vos clients et corrigez les points techniques qui freinent leur visibilité." },
      { id: "contenu", title: "Contenu et pages de campagne", text: "Expliquez une offre avec des messages clairs et une page qui aide à passer à l’action." },
      { id: "campagnes", title: "Campagnes et mesure", text: "Choisissez vos canaux, définissez les actions à mesurer et utilisez les résultats pour ajuster les campagnes." },
    ],
  },
];

export const serviceHref = (slug: string) => `/services/${slug}/`;
