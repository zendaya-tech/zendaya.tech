import { localizedHref, type Locale } from "./i18n";

type Mock = "web" | "app" | "auto" | "marketing";
type Offering = { id: string; title: string; text: string };
/** `mocks` : les écrans d'exemple (components/ServiceMock.astro), le premier en haut de la page. */
export const services: { slug: string; label: string; title: string; description: string; mocks: Mock[]; offerings: Offering[]; example?: { name: string; text: string; href: string } }[] = [
  {
    slug: "app-development",
    label: "App Development",
    title: "Des applications pensées pour vos équipes.",
    description: "Nous concevons des applications web et mobiles qui simplifient le travail de terrain et la gestion au bureau.",
    mocks: ["app", "auto"],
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
    mocks: ["web"],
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
    mocks: ["marketing"],
    offerings: [
      { id: "referencement", title: "Référencement naturel", text: "Organisez vos pages autour des recherches de vos clients et corrigez les points techniques qui freinent leur visibilité." },
      { id: "contenu", title: "Contenu et pages de campagne", text: "Expliquez une offre avec des messages clairs et une page qui aide à passer à l’action." },
      { id: "campagnes", title: "Campagnes et mesure", text: "Choisissez vos canaux, définissez les actions à mesurer et utilisez les résultats pour ajuster les campagnes." },
    ],
  },
];

export const serviceHref = (slug: string, locale: Locale = "fr") => localizedHref(locale, `/services/${slug}/`);

const english = {
  "app-development": {
    title: "Applications built around your teams.",
    description: "We design web and mobile applications that simplify field work and office operations.",
    offerings: [
      { title: "Business applications", text: "Manage requests, inventory, schedules or field operations in one tool built for your workflow." },
      { title: "Mobile apps", text: "Give your teams and customers an interface designed for the way they use their phones." },
      { title: "Integrations and automation", text: "Connect your tools and automate data entry, approvals and notifications." },
    ],
    example: "An ERP that brings scheduling, inventory and finances together.",
  },
  "web-development": {
    title: "Websites that work for your business.",
    description: "We build websites, online stores and web platforms that are easy to use on desktop and mobile.",
    offerings: [
      { title: "Business websites", text: "Explain your services clearly and give visitors an easy way to contact you." },
      { title: "E-commerce", text: "Organise your catalogue and make the journey from discovering a product to placing an order easier." },
      { title: "Redesign and performance", text: "Improve navigation, load times and page structure on an existing website." },
    ],
    example: "A web platform for communities to share files.",
  },
  marketing: {
    title: "Help the right customers find you.",
    description: "We work on search, content and campaigns to make your offer easier to find and understand.",
    offerings: [
      { title: "Search engine optimisation", text: "Organise your pages around what customers search for and fix technical issues that limit visibility." },
      { title: "Content and campaign pages", text: "Explain your offer in clear language and build a page that helps visitors take the next step." },
      { title: "Campaigns and measuring results", text: "Choose your channels, decide what to track and use the results to refine campaigns." },
    ],
    example: "",
  },
};

const frenchLabels: Record<string, string> = {
  "app-development": "Développement d’applications",
  "web-development": "Développement web",
  marketing: "Marketing digital",
};

export function localizedService(service: (typeof services)[number], locale: Locale) {
  if (locale === "fr") return { ...service, label: frenchLabels[service.slug] ?? service.label };
  const copy = english[service.slug as keyof typeof english];
  return {
    ...service,
    title: copy.title,
    description: copy.description,
    offerings: service.offerings.map((item, index) => ({ ...item, ...copy.offerings[index] })),
    example: service.example ? { ...service.example, text: copy.example } : undefined,
  };
}
