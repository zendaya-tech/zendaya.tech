import { createHmac, timingSafeEqual } from "node:crypto";

const DAY = 86_400_000;
/** Un article mis au panier garde son prix trente jours, même s'il augmente entre-temps. */
export const KEPT_DAYS = 30;
const today = () => Math.floor(Date.now() / DAY);
const sign = (key: Buffer, product: number, price: number, day: number) =>
  createHmac("sha256", key).update(`prix ${product} ${price} ${day}`).digest("base64url").slice(0, 22);

/**
 * Le prix du jour, signé : « 2500.20452.abc… ». Le panier vit dans le
 * navigateur ; sans signature, chacun écrirait le prix qu'il veut.
 */
export const quote = (key: Buffer, product: number, price: number, day = today()) => `${price}.${day}.${sign(key, product, price, day)}`;

/** Le prix promis, s'il l'a bien été par nous et depuis moins de trente jours. */
export function quoted(key: Buffer, product: number, text: string): number | null {
  const [price, day] = text.split(".").map(Number);
  if (!Number.isInteger(price) || !Number.isInteger(day) || day! > today() || day! < today() - KEPT_DAYS) return null;
  const [given, right] = [Buffer.from(text), Buffer.from(quote(key, product, price!, day))];
  return given.length === right.length && timingSafeEqual(given, right) ? price! : null;
}

/** Le prix du client d'un revendeur, au franc près. */
export const reduced = (price: number, off: number) => Math.max(1, Math.round((price * (100 - off)) / 100));
