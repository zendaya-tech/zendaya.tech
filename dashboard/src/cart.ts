import type { CartLine, Product } from "./server/purchases";

/** Le panier venu de zendaya.tech, gardé dans cet onglet le temps de se connecter et de commander. */
export const CART = "zendaya_panier";
/** Le code du revendeur venu avec lui. */
export const CODE = "zendaya_revendeur";
/** Le numéro de la commande partie se payer sur la page du service. */
export const LEFT = "zendaya_commande";
export const SHOP = "https://zendaya.tech";

export function readCart(): CartLine[] {
  try {
    const cart: unknown = JSON.parse(sessionStorage.getItem(CART) ?? "[]");
    return Array.isArray(cart) ? cart.filter((one) => Number.isInteger(one?.id) && typeof one.option === "string" && one.count >= 1 && one.count <= 50) : [];
  } catch {
    return [];
  }
}
export const readCode = () => (sessionStorage.getItem(CODE) ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 12);

/** La commande est partie. Le site garde le même panier de son côté : ce cookie lui dit de le vider. */
export function forgetCart() {
  sessionStorage.removeItem(CART);
  sessionStorage.removeItem(CODE);
  const shared = window.location.hostname.endsWith(".zendaya.tech") ? "; domain=.zendaya.tech; secure" : "";
  document.cookie = `panier_commande=${Date.now()}; path=/; max-age=2592000; samesite=lax${shared}`;
}

/** Le même panier, rendu au site pour le changer. */
export const cartUrl = (cart: CartLine[]) => `${SHOP}/panier/#panier=${encodeURIComponent(JSON.stringify(cart))}`;

/** Le prix du jour où l'article est entré au panier vaut trente jours, s'il est plus bas. L'API vérifie sa signature et refait le calcul. */
export function keptPrice({ quote = "" }: CartLine, product: Product): { price: number; since: Date | null } {
  const [price, day] = quote.split(".").map(Number);
  const kept = Number.isInteger(price) && price! < product.price && day! >= Math.floor(Date.now() / 86_400_000) - 30;
  return kept ? { price: price!, since: new Date(day! * 86_400_000) } : { price: product.price, since: null };
}
/** Avec un code de revendeur, au franc près, comme l'API. */
export const reduced = (price: number, off: number) => Math.max(1, Math.round((price * (100 - off)) / 100));

export const sizeOf = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1_000))} Ko` : `${Math.round(bytes / 1_000_000).toLocaleString("fr-FR")} Mo`);
