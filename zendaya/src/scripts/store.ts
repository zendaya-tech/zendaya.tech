import { ACCOUNT_URL, API_URL } from "../config";
import { euroCents, francs, showEuros } from "../data/offres";

/** La boutique et le panier. Le panier vit dans ce navigateur ; les prix viennent toujours de l'API. */
export const locale = document.documentElement.lang.startsWith("en") ? "en" : "fr";
export const t = (fr: string, en: string) => (locale === "en" ? en : fr);
export type Product = {
  id: number; name: string; name_en: string; about: string; about_en: string; category: string;
  price: number; options: string[]; stock: number | null; photo: string;
  /** En vente ; annoncé, sans se vendre encore ; plus de stock. */
  state: "vente" | "bientot" | "fini";
  /** Un fichier à télécharger : il s'achète avec un compte, une seule fois. */
  file: { type: string; size: number } | null;
  /** Le prix d'aujourd'hui, signé par l'API : le panier le garde. */
  quote: string;
  /** La réduction avec un code de revendeur, en pour cent. */
  resale_off: number;
};
export type Line = { id: number; option: string; count: number; quote?: string };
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
  try {
    localStorage.setItem("panier", JSON.stringify(cart));
    localStorage.setItem("panier_date", String(Date.now()));
  } catch { /* navigation privée */ }
  window.dispatchEvent(new CustomEvent("panier"));
}

/**
 * Le panier reste ici tant que la commande n'est pas partie. Le compte pose
 * alors ce cookie, avec l'heure : un panier changé depuis reste plein.
 */
const ordered = Number(/(?:^|; )panier_commande=(\d+)/.exec(document.cookie)?.[1] ?? 0);
try {
  if (ordered > Number(localStorage.getItem("panier_date") ?? 0) && readCart().length > 0) writeCart([]);
} catch { /* navigation privée */ }

/** Le prix du jour où l'article est entré au panier vaut trente jours, s'il est plus bas. L'API vérifie sa signature et refait le calcul. */
export function keptPrice({ quote = "" }: Line, product: Product): { price: number; since: Date | null } {
  const [price, day] = quote.split(".").map(Number);
  const kept = Number.isInteger(price) && price! < product.price && day! >= Math.floor(Date.now() / 86_400_000) - 30;
  return kept ? { price: price!, since: new Date(day! * 86_400_000) } : { price: product.price, since: null };
}

// --- Le code d'un revendeur, venu avec son lien et gardé trente jours ---

const CODE = "revendeur";
export const cleanCode = (text: string) => text.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 12);
export function readCode(): string {
  try {
    const { code, until } = JSON.parse(localStorage.getItem(CODE) ?? "{}") as { code?: string; until?: number };
    return code && Number(until) > Date.now() ? cleanCode(code) : "";
  } catch {
    return "";
  }
}
export function writeCode(code: string) {
  try {
    if (code) localStorage.setItem(CODE, JSON.stringify({ code, until: Date.now() + 30 * 86_400_000 }));
    else localStorage.removeItem(CODE);
  } catch { /* navigation privée */ }
}
const given = cleanCode(new URLSearchParams(location.search).get("revendeur") ?? "");
if (given) writeCode(given);

/** Un code inconnu s'oublie ; si l'API ne répond pas, on le garde sans rien promettre. */
export async function validCode(): Promise<string> {
  const code = readCode();
  if (!code) return "";
  const response = await fetch(`${API_URL}/api/store/resellers/${code}`, { signal: AbortSignal.timeout(12_000) }).catch(() => null);
  if (!response?.ok) return "";
  const { valid } = (await response.json()) as { valid: boolean };
  if (!valid) writeCode("");
  return valid ? code : "";
}
export const soldOut = ({ state, stock }: Product) => state === "fini" || (state === "vente" && stock === 0);
/** Au franc près, comme l'API. */
export const reduced = (price: number, off: number) => Math.max(1, Math.round((price * (100 - off)) / 100));

export async function products(): Promise<Product[]> {
  const response = await fetch(`${API_URL}/api/store`, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(String(response.status));
  return ((await response.json()) as { products: Product[] }).products;
}
/** Commander avec son compte. Le panier est après le « # » : il n'est envoyé à aucun serveur. */
export const accountHref = (cart: Line[]) => `${ACCOUNT_URL}/acheter#panier=${encodeURIComponent(JSON.stringify(cart))}${readCode() ? `&revendeur=${readCode()}` : ""}`;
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
