import { useRouter } from "@tanstack/react-router";
import { createContext, use, type ReactNode } from "react";
import type { Prefs } from "../server/prefs";
import { english } from "./en";

const Context = createContext<Prefs>({ language: "fr", dark: false });
export const PrefsProvider = ({ prefs, children }: { prefs: Prefs; children: ReactNode }) => <Context value={prefs}>{children}</Context>;
export const usePrefs = () => use(Context);

/**
 * Le texte français sert de clé : une phrase sans traduction s'affiche en
 * français plutôt que de disparaître. Les messages de l'API passent aussi ici.
 */
export function useT() {
  const { language } = usePrefs();
  return (text: string, values: Record<string, string | number> = {}) => {
    const found = language === "en" ? english[text.replaceAll("’", "'")] ?? text : text;
    return found.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
  };
}

/** Un choix d'affichage, gardé un an sur cet appareil. Le serveur le relit pour servir la page. */
export function useSetPref() {
  const router = useRouter();
  return (name: "langue" | "theme", value: string) => {
    document.cookie = `zendaya_${name}=${value}; path=/; max-age=31536000; samesite=lax`;
    return router.invalidate();
  };
}

export const amount = (value: number) => `${value.toLocaleString("fr-FR")} FCFA`;
