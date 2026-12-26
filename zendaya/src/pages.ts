import { services } from "./services";

/** Toutes les pages du site, sans la langue. `undefined` : l'accueil. Le plan du site en sort aussi. */
export const pages = [undefined, "about", "cgu", "projets/ujamora", "kora"];
export const servicePages = services.map((service) => ({ service, page: `services/${service.slug}` }));
