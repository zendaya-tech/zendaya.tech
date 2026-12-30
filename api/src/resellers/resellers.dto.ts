import { Transform } from "class-transformer";
import { IsIn, IsInt, IsNotEmpty, IsOptional, Max, Min } from "class-validator";
import { Refusal } from "../common/refusal.js";
import { Free, PayPhone, Word } from "../common/validation.js";

const HEAVY = 3_000_000;
/** Ce que le navigateur annonce ne compte pas : on lit les premiers octets. */
const TYPES: [head: string, type: string][] = [["ffd8ff", "image/jpeg"], ["89504e470d0a1a0a", "image/png"], ["25504446", "application/pdf"]];
export type Document = { type: string; data: string };

const Paper = (name: string) => Transform(({ value }): Document | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  const data = typeof value === "string" ? /^data:[a-z/]+;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)?.[1] ?? "" : "";
  const bytes = Buffer.from(data, "base64");
  const head = bytes.subarray(0, 8).toString("hex");
  const type = TYPES.find(([start]) => head.startsWith(start))?.[1];
  if (!type || bytes.length > HEAVY) throw new Refusal(400, `${name} : une photo ou un PDF de 3 Mo au plus.`);
  return { type, data };
});
const missing = (name: string) => ({ message: `Il manque : ${name}.` });

export class ApplyDto {
  @Word("votre nom, comme sur votre pièce d'identité", 100) name: string;
  @Word("votre ville", 80) city: string;
  @PayPhone() @IsNotEmpty(missing("le numéro Mobile Money")) phone: string;
  @Paper("Le recto de la pièce d'identité") @IsNotEmpty(missing("le recto de la pièce d'identité")) front: Document;
  /** Un passeport n'en a pas. */
  @Paper("Le verso de la pièce d'identité") @IsOptional() back?: Document;
  @Paper("L'acte de naissance") @IsNotEmpty(missing("l'acte de naissance")) birth: Document;
}

const amountMessage = { message: "Le montant : un nombre entier de francs CFA." };
export class PayoutDto {
  @IsInt(amountMessage) @Min(1, amountMessage) @Max(100_000_000, amountMessage) amount: number;
  @PayPhone() @IsNotEmpty(missing("le numéro Mobile Money")) phone: string;
}

export class DecideDto {
  @IsIn(["valide", "refuse", "suspendu"], { message: "Cet état n'existe pas." }) state: "valide" | "refuse" | "suspendu";
  /** La raison, que la personne lit. */
  @Free(300) note: string = "";
}
export class SettlePayoutDto {
  @IsIn(["paye", "refuse"], { message: "Cet état n'existe pas." }) state: "paye" | "refuse";
  @Free(300) note: string = "";
}
