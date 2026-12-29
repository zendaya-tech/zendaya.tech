import { useEffect, useState } from "react";
import { amount } from "./i18n";
import type { Offer } from "./server/account";

/** « cfa » : prix d'Afrique en FCFA. « afrique » : le même, en euros. « monde » : le tarif international, en euros. */
export type Zone = "cfa" | "afrique" | "monde";

/** D'après le fuseau de l'appareil, comme sur le site (zendaya/src/components/Currency.astro). */
function zoneOf(): Zone {
  const place = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  if (/^Africa\/(Douala|Libreville|Malabo|Brazzaville|Ndjamena|Bangui|Dakar|Abidjan|Bamako|Ouagadougou|Niamey|Lome|Porto-Novo|Bissau)$/.test(place)
    || (place === "Africa/Lagos" && !/-NG\b/.test(navigator.languages.join(" ")))) return "cfa";
  return /^Africa\/(?!Ceuta)|^Indian\/(Antananarivo|Comoro|Mauritius|Mahe)$|^Atlantic\/(Cape_Verde|St_Helena)$/.test(place) ? "afrique" : "monde";
}

/** Vide pendant le rendu du serveur, qui ne connaît pas l'appareil. */
export function useZone(): Zone | null {
  const [zone, setZone] = useState<Zone | null>(null);
  useEffect(() => setZone(zoneOf()), []);
  return zone;
}

export const euros = (cents: number) => `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €`;

/** Le prix de `count` mois. `inFrancs` : ce moyen de paiement n'encaisse que des FCFA. L'API refait le calcul. */
export function priceIn(zone: Zone, offer: Offer, count = 1, inFrancs = false): string {
  if (zone === "cfa" || (zone === "afrique" && inFrancs)) return amount(offer.amount * count);
  const cents = (zone === "monde" ? offer.world : offer.euros) * count;
  return inFrancs ? amount(Math.ceil((cents * 6.55957) / 10) * 10) : euros(cents);
}
