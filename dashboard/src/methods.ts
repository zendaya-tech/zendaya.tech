import type { Method } from "./server/account";

/** Les moyens de paiement : leur nom, et la couleur où chacun les reconnaît. */
export const METHODS: Record<Method, { name: string; color: string }> = {
  orange: { name: "Orange Money", color: "#ff7900" },
  mtn: { name: "MTN MoMo", color: "#ffcc00" },
  carte: { name: "Carte bancaire", color: "#5b32ce" },
};
