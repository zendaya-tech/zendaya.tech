export const locales = ["fr", "en"] as const;
export type Locale = (typeof locales)[number];

export function language(path: string): Locale {
  return /^\/en(?:\/|$)/.test(path) ? "en" : "fr";
}

export function localizedHref(locale: Locale, href: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const end = href.search(/[?#]/);
  const path = end < 0 ? href : href.slice(0, end);
  const base = path.replace(/^\/(fr|en)(?=\/|$)/, "").replace(/\/+$/, "");
  // Preserve the full suffix, including a fragment after a query.
  return `/${locale}${base}/${href.slice(path.length)}`;
}

export const translate = (locale: Locale) => (fr: string, en: string) => locale === "en" ? en : fr;
