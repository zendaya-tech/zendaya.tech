import { SetMetadata } from "@nestjs/common";
import type { Role } from "../generated/prisma/client.js";

/** Les parties de la console, et qui les ouvre. L'administrateur ouvre tout. */
export type Area = "equipe" | "comptes" | "deconnexion" | "abonnements" | "paiements" | "offres" | "chiffres" | "boutique" | "aide";

const AREAS: Record<Exclude<Role, "admin">, readonly Area[]> = {
  member: [],
  support: ["equipe", "comptes", "deconnexion", "aide"],
  comptable: ["equipe", "comptes", "abonnements", "paiements", "offres", "chiffres"],
  boutique: ["equipe", "boutique"],
};

export const may = (role: Role, area: Area | undefined) =>
  role === "admin" || (area !== undefined && AREAS[role].includes(area));
export const areasOf = (role: Role): readonly Area[] | "tout" => (role === "admin" ? "tout" : AREAS[role]);

export const AREA = "zendaya:partie";
/** La partie de la console qu'une route ouvre. Sans ce mot, elle reste à l'administrateur. */
export const Needs = (area: Area) => SetMetadata(AREA, area);
