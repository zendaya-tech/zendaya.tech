import { ACCOUNT_URL, API_URL } from "../config";
import { euroCents, francs, showEuros } from "../data/offres";

/** La boutique et le panier. Le panier vit dans ce navigateur ; les prix viennent toujours de l'API. */
export const locale = document.documentElement.lang.startsWith("en") ? "en" : "fr";
export const t = (fr: string, en: string) => (locale === "en" ? en : fr);
export type Product = {
  id: number; name: string; name_en: string; about: string; about_en: string; category: string;
  price: number; options: string[]; stock: number | null; photo: string;
  /** Un fichier à télécharger : il s'achète avec un compte, une seule fois. */
  file: { type: string; size: number } | null;
};
export type Line = { id: number; option: string; count: number };
export const MOST = 50;

export function readCart(): Line[] {
  try {
    const cart: unknown = JSON.parse(localStorage.getItem("panier") ?? "[]");
    return Array.isArray(cart) ? cart.filter((one) => Number.isInteger(one?.id) && typeof one.option === "string" && one.count >= 1 && one.count <= MOST) : [];
  } catch {
    return [];
  }
}
export function writeCart(cart: Line[]) {
  try { localStorage.setItem("panier", JSON.stringify(cart)); } catch { /* navigation privée */ }
  window.dispatchEvent(new CustomEvent("panier"));
}

export async function products(): Promise<Product[]> {
  const response = await fetch(`${API_URL}/api/store`, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(String(response.status));
  return ((await response.json()) as { products: Product[] }).products;
}
/** Commander avec son compte. Le panier est après le « # » : il n'est envoyé à aucun serveur. */
export const accountHref = (cart: Line[]) => `${ACCOUNT_URL}/acheter#panier=${encodeURIComponent(JSON.stringify(cart))}`;
export const sizeOf = (bytes: number) => {
  const [value, unit] = bytes < 1_000_000 ? [bytes / 1_000, t("Ko", "KB")] : [bytes / 1_000_000, t("Mo", "MB")];
  return `${Math.max(1, Math.round(value)).toLocaleString(locale)} ${unit}`;
};
export const nameOf = (one: Product) => (locale === "en" && one.name_en) || one.name;
export const aboutOf = (one: Product) => (locale === "en" && one.about_en) || one.about;
export const photoOf = (one: Product) => API_URL + one.photo;

/** Les deux monnaies d'une somme ; la page montre la bonne. */
export function fillPrice(holder: Element, lines: { price: number; count: number }[]) {
  holder.querySelector("[data-price=xaf]")!.textContent = francs(lines.reduce((sum, one) => sum + one.price * one.count, 0), locale);
  holder.querySelector("[data-price=eur]")!.textContent = showEuros(lines.reduce((sum, one) => sum + euroCents(one.price) * one.count, 0), locale);
}
