import { services } from "./services";

/** Toutes les pages du site, sans la langue. `undefined` : l'accueil. Le plan du site en sort aussi. */
export const pages = [undefined, "kora", "projets", "projets/ujamora", "services", "abonnements", "boutique", "panier", "about", "logos", "cgu"];
export const servicePages = services.map((service) => ({ service, page: `services/${service.slug}` }));
