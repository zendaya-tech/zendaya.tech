import type { APIRoute } from "astro";
import { localizedHref, locales } from "../i18n";
import { pages, servicePages } from "../pages";

/** Le plan du site : chaque page, avec son autre langue. */
export const GET: APIRoute = ({ site }) => {
  const url = (locale: (typeof locales)[number], page: string) => new URL(localizedHref(locale, `/${page}`), site).href;
  const entries = [...pages.map((page) => page ?? ""), ...servicePages.map(({ page }) => page)].flatMap((page) => {
    const others = locales.map((locale) => `<xhtml:link rel="alternate" hreflang="${locale}" href="${url(locale, page)}"/>`).join("");
    return locales.map((locale) => `<url><loc>${url(locale, page)}</loc>${others}</url>`);
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`,
    { headers: { "content-type": "application/xml; charset=utf-8" } },
  );
};
