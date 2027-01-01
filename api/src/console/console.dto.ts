import { applyDecorators } from "@nestjs/common";
import { Transform } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min,
} from "class-validator";
import { isPermission } from "../accounts/team.js";
import { SCOPES } from "../clients/clients.service.js";
import { Refusal } from "../common/refusal.js";
import { OrderStatus as PaymentState } from "../generated/prisma/client.js";
import { PAY_PROVIDERS } from "../payments/providers.js";
import { type Method, METHODS } from "../payments/till.js";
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
  /** Seulement une image déjà réduite par la console : ni adresse, ni SVG. */
  @Transform(({ value }) => (value === undefined ? "" : value))
  @IsString() @MaxLength(60_000, { message: "Le logo est trop lourd." })
  @Matches(/^(data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2})?$/, { message: "Le logo : une image PNG ou JPEG." })
  logo: string = "";
  @Transform(({ value }) => readRedirects(value)) @IsArray({ message: "Il faut entre une et dix adresses de retour." }) redirects: string[];
  @Transform(({ value }) => readScopes(value)) @IsArray({ message: "Il faut au moins un droit." }) scopes: string[];
}
export class NewClientDto extends ClientFieldsDto {
  @Matches(SLUG, slugMessage) id: string;
}
export class ClientDto extends ClientFieldsDto {
  @Truth("disabled") disabled: boolean;
}

/** Des jetons d'IA par semaine : mille font un crédit. */
const Tokens = () => applyDecorators(
  IsInt({ message: "La limite : un nombre entier de jetons." }),
  Min(0, { message: "La limite : zéro ou plus." }), Max(1_000_000_000, { message: "La limite : trop grande." }),
);

const benefitsMessage = { message: "Entre un et huit avantages." };
const worldMessage = { message: "Le prix international : de 0 à 10 000 €." };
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
  /** Vides, le site montre le français. */
  @Free(200) summary_en: string = "";
  @Transform(({ value }) => (Array.isArray(value) ? value.map((one) => (typeof one === "string" ? one.trim() : one)) : value ?? []))
  @IsArray(benefitsMessage) @ArrayMaxSize(8, benefitsMessage)
  @Matches(/^[^\0]{1,160}$/, { each: true, message: "Un avantage : de 1 à 160 caractères." })
  benefits_en: string[] = [];
  @IsOptional() @Truth("featured") featured: boolean = false;
  /** Le prix d'Afrique. */
  @IsInt(priceMessage) @Min(0, priceMessage) @Max(100_000_000, priceMessage) price: number;
  /** Le prix international, en centimes d'euro. Zéro : le même qu'en Afrique. Absent : inchangé. */
  @IsOptional() @IsInt(worldMessage) @Min(0, worldMessage) @Max(1_000_000, worldMessage) world?: number;
  @Tokens() ai_weekly: number;
}
export class NewPlanDto extends PlanFieldsDto {
  @Matches(SLUG, slugMessage) slug: string;
}
export class PlanDto extends PlanFieldsDto {
  @Truth("retired") retired: boolean;
}

const askedMessage = { message: "Les questions par jour : un nombre entre 0 et 100 000." };
export class AiLimitsDto {
  @Word("le fournisseur", 40) provider: string;
  @Tokens() free: number;
  /** Les questions par jour depuis zendaya.tech ; 0 ferme. */
  @IsOptional() @IsInt(askedMessage) @Min(0, askedMessage) @Max(100_000, askedMessage) site?: number;
}
export class AiProviderDto {
  /** Vide : garder celle qui est là. */
  @Free(400) @Matches(/^[\x21-\x7e]*$/, { message: "Cette clé contient un espace ou un accent." }) key: string = "";
  @Word("le modèle", 80) model: string;
}

export class PayKeysDto {
  /** Les champs dépendent du service : `payments/providers.ts` les vérifie. */
  @IsObject({ message: "Il manque : les clés." }) keys: Record<string, unknown>;
  @Truth("test") test: boolean;
}
export class PayRoutesDto {
  @IsOptional() @IsString() @MaxLength(40) orange?: string | null;
  @IsOptional() @IsString() @MaxLength(40) mtn?: string | null;
  @IsOptional() @IsString() @MaxLength(40) carte?: string | null;
}

const portMessage = { message: "Le port : 465 ou 587, le plus souvent." };
export class MailServerDto {
  @Word("le serveur", 200) @Matches(/^[a-z0-9.-]+$/i, { message: "Le serveur : une adresse comme smtp.exemple.com." }) host: string;
  @IsInt(portMessage) @Min(1, portMessage) @Max(65_535, portMessage) port: number;
  @Free(200) user: string = "";
  /** Vide : garder celui qui est là. */
  @IsOptional() @IsString() @MaxLength(400, { message: "Le mot de passe : trop long." }) password: string = "";
  @Word("l'adresse d'envoi", 200)
  @Matches(/^([^<>"\r\n]{1,80} <[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)$/, { message: "L'adresse d'envoi : contact@zendaya.tech, ou Zendaya <contact@zendaya.tech>." })
  from: string;
}

export class NoticeDto {
  @Word("le titre", 100) title: string;
  @Word("le message", 2000) text: string;
  /** Une page du tableau de bord, jamais une adresse ailleurs. */
  @Free(60) @Matches(/^(\/[a-z-]*)?$/, { message: "Le lien : une page du tableau de bord." }) path: string = "";
}

/** Une ligne de la bande, en haut de zendaya.tech. */
export class NewsDto {
  @Word("le texte", 140) text: string;
  @Free(140) text_en: string = "";
  @Free(300) @Matches(/^(\/(?![\/\\])[^\s\\]*|https:\/\/[^\s\\]+|tel:\+[0-9]{8,15}|mailto:[^\s@?&]+@[^\s@?&]+|#assistant)?$/, { message: "Le lien : une page du site comme /kora/, une adresse https://, un numéro ou un e-mail complet." }) url: string = "";
  @IsOptional() @Matches(/^#[0-9a-f]{6}$/, { message: "La couleur : six chiffres ou lettres, comme #5b32ce." }) color: string = "#5b32ce";
  @IsOptional() @Truth("button") button: boolean = false;
  @Free(24) label: string = "";
  @Free(24) label_en: string = "";
  @IsOptional() @Transform(({ value }) => readDay(value)) @IsString() until: string | null = null;
}

export class SuspendDto {
  @Truth("suspended") suspended: boolean;
}

function readPermissions(value: unknown): string[] {
  const given = [...new Set(Array.isArray(value) ? value : [])];
  if (!given.every(isPermission)) throw new Refusal(400, "Cette permission n'existe pas.");
  return given;
}
const rolesMessage = { message: "Ce rôle n'existe pas." };

/** Tout l'accès d'une personne à la console, d'un coup. */
export class AccessDto {
  @Truth("admin") admin: boolean;
  @IsArray(rolesMessage) @ArrayMaxSize(50, rolesMessage) @IsInt({ each: true, ...rolesMessage }) roles: number[];
  @Transform(({ value }) => readPermissions(value)) @IsArray() permissions: string[];
}
export class TeamRoleDto {
  @Word("le nom du rôle", 40) name: string;
  @Free(120) about: string = "";
  @Transform(({ value }) => readPermissions(value)) @ArrayMinSize(1, { message: "Un rôle : au moins une permission." }) permissions: string[];
}

export class SubscriptionDto {
  @Word("l'offre", 40) plan: string;
  @IsOptional() @Transform(({ value }) => readDay(value)) @IsString() renews: string | null = null;
}

/** Les adresses, sans doublon et comme les comptes les gardent. Trente : tout part d'un seul bloc. */
function readEmails(value: unknown): string[] {
  const given = [...new Set((Array.isArray(value) ? value : []).map((one) => String(one).trim().toLowerCase()).filter(Boolean))];
  if (given.length === 0 || given.length > 30) throw new Refusal(400, "Il faut entre une et trente adresses e-mail.");
  const wrong = given.find((one) => one.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(one));
  if (wrong !== undefined) throw new Refusal(400, `Cette adresse n'est pas valable : ${wrong.slice(0, 60)}.`);
  return given;
}
export class GiftDto {
  @Transform(({ value }) => readEmails(value)) @IsArray({ message: "Il faut entre une et trente adresses e-mail." }) emails: string[];
  @Word("l'offre", 40) plan: string;
  @IsIn([1, 3, 6, 12], { message: "La durée : 1, 3, 6 ou 12 mois." }) months: number;
}

const Page = () => applyDecorators(Transform(({ value }) => Math.min(1e6, Math.max(0, Math.trunc(Number(value)) || 0))), IsInt());
const STATES = ["abonnes", "essais", "expires", "suspendus", "equipe"] as const;
export class UsersQuery {
  @Free(100) q: string = "";
  @IsOptional() @IsIn(STATES, { message: "Ce filtre n'existe pas." }) state?: (typeof STATES)[number];
  @Free(40) plan: string = "";
  @Page() page: number = 0;
}
export class PaymentsQuery {
  @IsOptional() @IsIn(Object.values(PaymentState), { message: "Ce filtre n'existe pas." }) status?: PaymentState;
  @IsOptional() @IsIn(METHODS, { message: "Ce filtre n'existe pas." }) method?: Method;
  @IsOptional() @IsIn(Object.keys(PAY_PROVIDERS), { message: "Ce filtre n'existe pas." }) provider?: string;
  @Page() page: number = 0;
}
export class TicketsQuery {
  @IsOptional() @IsIn(["attente", "ouvertes", "fermees", "toutes"], { message: "Ce filtre n'existe pas." }) state: string = "ouvertes";
  @Page() page: number = 0;
}
export class LeadDoneDto {
  @Truth("done") done: boolean;
}
export class AuditQuery {
  @Free(100) q: string = "";
  @IsOptional() @Transform(({ value }) => Math.min(2 ** 31 - 1, Math.trunc(Number(value))) || undefined) @IsInt() before?: number;
}
