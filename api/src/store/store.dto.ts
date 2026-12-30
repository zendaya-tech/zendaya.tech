import { applyDecorators } from "@nestjs/common";
import { Transform } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from "class-validator";
import { Refusal } from "../common/refusal.js";
import { Free, PayPhone, plain, Word } from "../common/validation.js";
import { type Method, METHODS } from "../payments/till.js";
import { ProductState, PurchaseStatus } from "../generated/prisma/client.js";

const MAX_PHOTO = 500_000;
const PNG = "89504e470d0a1a0a";

/** `undefined` : garder celle qui est là. Le type annoncé ne compte pas : on lit les premiers octets. */
function readPhoto(value: unknown): Buffer<ArrayBuffer> | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const data = typeof value === "string" ? /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)?.[1] : undefined;
  const photo = Buffer.from(data ?? "", "base64");
  const known = photo.subarray(0, 8).toString("hex") === PNG || photo.subarray(0, 3).toString("hex") === "ffd8ff";
  if (!known || photo.length > MAX_PHOTO) throw new Refusal(400, "La photo : une image PNG ou JPEG de 500 Ko au plus.");
  return photo;
}

const priceMessage = { message: "Le prix : un nombre entier de francs CFA." };
const stockMessage = { message: "Le stock : un nombre entier, ou vide s'il n'est pas compté." };
const percentMessage = { message: "Pour les revendeurs : un nombre entier de 0 à 50 %." };
const optionsMessage = { message: "Douze choix au plus." };

export class ProductDto {
  @Word("le nom", 80) name: string;
  @Free(80) name_en: string = "";
  @Free(300) about: string = "";
  @Free(300) about_en: string = "";
  @Free(30) category: string = "";
  /** Zéro : seulement pour un article à venir. */
  @IsInt(priceMessage) @Min(0, priceMessage) @Max(10_000_000, priceMessage) price: number;
  /** Les tailles ou les couleurs ; vide, il n'y a rien à choisir. */
  @Transform(({ value }) => (Array.isArray(value) ? [...new Set(value.map((one) => (typeof one === "string" ? plain(one) : one)))] : value ?? []))
  @IsArray(optionsMessage) @ArrayMaxSize(12, optionsMessage) @Matches(/^.{1,30}$/, { each: true, message: "Un choix : de 1 à 30 caractères." })
  options: string[] = [];
  @IsOptional() @IsInt(stockMessage) @Min(0, stockMessage) @Max(1_000_000, stockMessage) stock: number | null = null;
  @IsOptional() @IsEnum(ProductState, { message: "Cet état n'existe pas." }) state: ProductState = "vente";
  @IsOptional() @IsBoolean({ message: "hidden : vrai ou faux." }) hidden: boolean = false;
  /** Avec le code d'un revendeur : la réduction du client, et la commission du revendeur, en pour cent. */
  @IsOptional() @IsInt(percentMessage) @Min(0, percentMessage) @Max(50, percentMessage) resale_off: number = 5;
  @IsOptional() @IsInt(percentMessage) @Min(0, percentMessage) @Max(50, percentMessage) resale_cut: number = 10;
  @Transform(({ value }) => readPhoto(value)) @IsOptional() photo?: Buffer<ArrayBuffer>;
  /** Le numéro d'un fichier envoyé : l'article se télécharge. Absent : celui qui est là reste. */
  @IsOptional() @IsUUID(undefined, { message: "Ce fichier n'existe pas." }) file?: string;
}

const sizeMessage = { message: "Ce fichier est vide." };
export class NewFileDto {
  @Word("le nom du fichier", 160) name: string;
  @IsInt(sizeMessage) @Min(12, sizeMessage) size: number;
}
export class FilePartDto {
  @IsInt({ message: "Morceau mal écrit." }) @Min(0, { message: "Morceau mal écrit." }) at: number;
  @Matches(/^[A-Za-z0-9+/]+={0,2}$/, { message: "Morceau mal écrit." }) data: string;
}

export class PurchaseStatusDto {
  @IsEnum(PurchaseStatus, { message: "Cet état n'existe pas." }) status: PurchaseStatus;
}

/** `quote` : le prix du jour où l'article est entré au panier, signé par l'API (prices.ts). */
export type CartLine = { id: number; option: string; count: number; quote: string };

/** Le code d'un revendeur, comme on le tape. */
export const ResellerCode = () => applyDecorators(
  Transform(({ value }) => (typeof value === "string" ? value.replace(/[\s-]/g, "").toUpperCase() : "")),
  Matches(/^([A-Z0-9]{4,12})?$/, { message: "Ce code de revendeur n'existe pas." }),
);

function readCart(value: unknown): CartLine[] {
  let cart: unknown;
  try { cart = JSON.parse(String(value)); } catch { cart = null; }
  if (!Array.isArray(cart) || cart.length === 0) throw new Refusal(400, "Votre panier est vide.");
  if (cart.length > 30) throw new Refusal(400, "Trente articles différents au plus.");
  const lines = cart.map((one: Partial<CartLine> | null) => ({ id: Number(one?.id), option: String(one?.option ?? "").slice(0, 30), count: Number(one?.count), quote: String(one?.quote ?? "").slice(0, 60) }));
  if (lines.some(({ id, count }) => !Number.isInteger(id) || id < 1 || id > 999_999_999 || !Number.isInteger(count) || count < 1 || count > 50))
    throw new Refusal(400, "Le nombre d'articles : de 1 à 50.");
  if (new Set(lines.map(({ id, option }) => `${id} ${option}`)).size < lines.length) throw new Refusal(400, "Un article est deux fois dans le panier.");
  return lines;
}

/** Le panier de zendaya.tech. Le navigateur dit quoi et combien ; les prix, c'est la base qui les donne. */
export class PurchaseDto {
  /** Tirée par le navigateur : le même envoi, deux fois, ne fait qu'une commande. */
  @Matches(/^[0-9a-f-]{36}$/, { message: "Commande mal écrite." }) key: string;
  @Transform(({ value }) => readCart(value)) @IsArray() cart: CartLine[];
  @Word("votre nom", 80) name: string;
  @Word("votre téléphone ou votre e-mail", 120) contact: string;
  @Word("la ville et le quartier", 200) place: string;
  @Free(500) note: string = "";
  @IsOptional() @IsIn(["xaf", "eur"], { message: "Cette monnaie n'existe pas." }) currency: "xaf" | "eur" = "xaf";
  @ResellerCode() reseller: string = "";
  /** Un champ que personne ne voit : seul un robot le remplit. */
  @Free(200) @IsString() site: string = "";
}

/** Le même, depuis un compte. */
export class MyPurchaseDto {
  @IsUUID(undefined, { message: "Commande mal écrite." }) key: string;
  @Transform(({ value }) => readCart(JSON.stringify(value))) @IsArray() cart: CartLine[];
  /** Vide : l'adresse e-mail du compte. */
  @Free(120) contact: string = "";
  /** Seulement s'il y a une livraison. */
  @Free(200) place: string = "";
  @Free(500) note: string = "";
  @IsOptional() @IsIn(["xaf", "eur"], { message: "Cette monnaie n'existe pas." }) currency: "xaf" | "eur" = "xaf";
  @IsOptional() @IsIn(METHODS, { message: "Ce moyen de paiement n'existe pas." }) method?: Method;
  /** Le numéro Mobile Money à qui demander l'argent. Vide : la page du service. */
  @PayPhone() phone: string = "";
  @ResellerCode() reseller: string = "";
  /** Le total que la page a montré, en FCFA : s'il a changé entre-temps, on le dit au lieu d'encaisser. */
  @IsOptional() @IsInt({ message: "Commande mal écrite." }) total?: number;
}
