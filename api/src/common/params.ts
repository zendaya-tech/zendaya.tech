import type { PipeTransform } from "@nestjs/common";
import type { Request } from "express";
import { AppConfig } from "../config/config.js";
import { Refusal } from "./refusal.js";

const nothing = () => new Refusal(404, "Il n'y a rien ici.");

/** Le numéro d'une ligne, dans l'adresse. Au-delà de neuf chiffres, aucune n'existe. */
export const Id: PipeTransform<string, number> = {
  transform(value) {
    if (!/^\d{1,9}$/.test(value)) throw nothing();
    return Number(value);
  },
};

const matching = (pattern: RegExp): PipeTransform<string, string> => ({
  transform(value) {
    if (!pattern.test(value)) throw nothing();
    return value;
  },
});
export const Slug = matching(/^[a-z0-9-]{1,60}$/);
export const DeviceId = matching(/^[0-9a-f]{12}$/);
export const OrderId = matching(/^[0-9a-f]{32}$/);

/** L'application d'une adresse : « ?app=caisse ». */
export const App: PipeTransform<unknown, string> = {
  transform(value) {
    if (typeof value !== "string" || !APP_ID.test(value)) throw new Refusal(400, "Il manque : app.");
    return value;
  },
};
export const APP_ID = /^[^/\\:\x00-\x1f]{1,80}$/;

/** L'adresse du visiteur, pour compter ses essais. */
export const readIp = (request: Request, config: AppConfig) => {
  const real = config.proxied ? request.headers["x-real-ip"] : undefined;
  return (typeof real === "string" && real) || request.socket.remoteAddress || "";
};

/** Un formulaire ou une requête : un seul texte par nom. */
export function fieldsOf(source: unknown): Record<string, string> {
  const pairs = Object.entries((source ?? {}) as Record<string, unknown>);
  return Object.fromEntries(pairs.map(([name, value]) => {
    const one = Array.isArray(value) ? value[0] : value;
    return [name, typeof one === "string" ? one.replaceAll("\0", "") : ""];
  }));
}

