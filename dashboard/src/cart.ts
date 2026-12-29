import type { CartLine } from "./server/purchases";

/** Le panier venu de zendaya.tech, gardé dans cet onglet le temps de se connecter et de commander. */
export const CART = "zendaya_panier";
export const SHOP = "https://zendaya.tech";

export function readCart(): CartLine[] {
  try {
    const cart: unknown = JSON.parse(sessionStorage.getItem(CART) ?? "[]");
    return Array.isArray(cart) ? cart.filter((one) => Number.isInteger(one?.id) && typeof one.option === "string" && one.count >= 1 && one.count <= 50) : [];
  } catch {
    return [];
  }
}

/** Le même panier, rendu au site pour le changer. */
export const cartUrl = (cart: CartLine[]) => `${SHOP}/panier/#panier=${encodeURIComponent(JSON.stringify(cart))}`;

export const sizeOf = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1_000))} Ko` : `${Math.round(bytes / 1_000_000).toLocaleString("fr-FR")} Mo`);
