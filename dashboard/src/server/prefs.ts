import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import { getCookie, getRequestHeader } from "@tanstack/react-start/server";

export type Language = "fr" | "en";
export type Prefs = { language: Language; dark: boolean };

/** Le choix de la personne, sinon la langue de son navigateur. */
const readLanguage = createServerOnlyFn((): Language => {
  const chosen = getCookie("zendaya_langue");
  if (chosen === "fr" || chosen === "en") return chosen;
  return /^en\b/i.test(getRequestHeader("accept-language") ?? "") ? "en" : "fr";
});
export const locale = createServerOnlyFn(() => (readLanguage() === "en" ? "en-GB" : "fr-FR"));

export const getPrefs = createServerFn({ method: "GET" }).handler((): Prefs => ({
  language: readLanguage(), dark: getCookie("zendaya_theme") === "dark",
}));
