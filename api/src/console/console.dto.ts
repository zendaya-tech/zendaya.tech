import { Transform } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min,
} from "class-validator";
import { SCOPES } from "../clients/clients.service.js";
import { Refusal } from "../common/refusal.js";
import { Free, plain, Word } from "../common/validation.js";

/** Les listes de la console vont de cinquante en cinquante. */
export const PAGE = 50;

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const slugMessage = { message: "L'identifiant : 3 à 40 lettres minuscules, chiffres ou tirets." };
const Truth = (name: string) => IsBoolean({ message: `${name} : vrai ou faux.` });

/** En https, sauf sur sa propre machine : le code de connexion y passe. */
function readRedirects(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 10)
    throw new Refusal(400, "Il faut entre une et dix adresses de retour.");
  return [...new Set(value.map((one) => {
    const url = typeof one === "string" && one.length <= 300 ? URL.parse(one.trim()) : null;
    if (!url) throw new Refusal(400, "Une adresse de retour n'est pas valable.");
    const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !local) throw new Refusal(400, "Une adresse de retour commence par https://.");
    if (url.hash || url.username || url.password) throw new Refusal(400, "Une adresse de retour n'a ni « # » ni identifiants.");
    return url.href;
  }))];
}

function readScopes(value: unknown): string[] {
  const given = [...new Set(Array.isArray(value) ? value.map(String) : [])];
  const unknown = given.find((one) => !Object.hasOwn(SCOPES, one));
  if (unknown !== undefined) throw new Refusal(400, `Ce droit n'existe pas : ${unknown.slice(0, 40)}.`);
  if (given.length === 0) throw new Refusal(400, "Il faut au moins un droit.");
  return given;
}

/** « 2027-01-25 » ; 2027-02-31 est accepté par certains lecteurs de dates, et devient mars. */
function readDay(value: unknown): string | null {
  if (value === null || value === "") return null;
  const day = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : null;
  if (!day || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value)
    throw new Refusal(400, "Cette date n'est pas valable.");
  return value as string;
}

class ClientFieldsDto {
  @Word("le nom", 60) name: string;
  @Free(200) about: string = "";
  @Transform(({ value }) => readRedirects(value)) @IsArray({ message: "Il faut entre une et dix adresses de retour." }) redirects: string[];
  @Transform(({ value }) => readScopes(value)) @IsArray({ message: "Il faut au moins un droit." }) scopes: string[];
}
export class NewClientDto extends ClientFieldsDto {
  @Matches(SLUG, slugMessage) id: string;
}
export class ClientDto extends ClientFieldsDto {
  @Truth("disabled") disabled: boolean;
}

const benefitsMessage = { message: "Entre un et huit avantages." };
const priceMessage = { message: "Le prix : un nombre entier de francs CFA." };
class PlanFieldsDto {
  @Transform(({ value }) => (typeof value === "string" ? plain(value).toUpperCase() : value))
  @IsString({ message: "Il manque : le sigle." }) @MaxLength(3, { message: "le sigle : trop long." }) @Matches(/\S/, { message: "Il manque : le sigle." })
  code: string;
  @Word("le nom", 60) name: string;
  @Free(200) summary: string = "";
  @Transform(({ value }) => (Array.isArray(value) ? value.map((one) => (typeof one === "string" ? one.trim() : one)) : value))
  @IsArray(benefitsMessage) @ArrayMinSize(1, benefitsMessage) @ArrayMaxSize(8, benefitsMessage)
  @Matches(/^[^\0]{1,160}$/, { each: true, message: "Un avantage : de 1 à 160 caractères." })
  benefits: string[];
  @IsInt(priceMessage) @Min(0, priceMessage) @Max(100_000_000, priceMessage) price: number;
}
export class NewPlanDto extends PlanFieldsDto {
  @Matches(SLUG, slugMessage) slug: string;
}
export class PlanDto extends PlanFieldsDto {
  @Truth("retired") retired: boolean;
}

export class EditUserDto {
  @IsOptional() @Truth("admin") admin?: boolean;
  @IsOptional() @Truth("suspended") suspended?: boolean;
}

export class SubscriptionDto {
  @Word("l'offre", 40) plan: string;
  @IsOptional() @Transform(({ value }) => readDay(value)) @IsString() renews: string | null = null;
}

export class UsersQuery {
  @Free(100) q: string = "";
  @Transform(({ value }) => Math.min(1e6, Math.max(0, Math.trunc(Number(value)) || 0))) @IsInt() page: number = 0;
}
export class AuditQuery {
  @IsOptional() @Transform(({ value }) => Math.min(2 ** 31 - 1, Math.trunc(Number(value))) || undefined) @IsInt() before?: number;
}
