import { Transform } from "class-transformer";
import { IsBoolean, IsInstance, IsInt, IsNumber, Matches, Max, Min } from "class-validator";
import { Refusal } from "../common/refusal.js";
import { Free, Word } from "../common/validation.js";

const MAX_PRICE = 500_000;
const MAX_ZIP = 5_000_000;

function readZip(value: unknown): Buffer<ArrayBuffer> {
  const zip = Buffer.from(typeof value === "string" ? value : "", "base64");
  if (zip.length > MAX_ZIP || zip.subarray(0, 2).toString() !== "PK") throw new Refusal(400, "Une archive .zip de 5 Mo au plus.");
  return zip;
}

function readPrice(value: unknown): number {
  const price = Number(value ?? 0);
  if (!Number.isInteger(price) || price < 0 || price > MAX_PRICE || price % 5 !== 0)
    throw new Refusal(400, `Le prix : de 0 à ${MAX_PRICE} F, par 5 F.`);
  if (price > 0 && price < 100) throw new Refusal(400, "Le plus petit prix est 100 F.");
  return price;
}

export class ProposalDto {
  @Matches(/^[a-z0-9-]{1,60}$/, { message: "Le dossier de l'application : a-z, 0-9 et - seulement." }) id: string;
  @Word("le nom", 60) name: string;
  @Free(300) about: string = "";
  @Transform(({ value }) => readPrice(value)) @IsNumber() price: number = 0;
  @Free(20) version: string = "";
  @Transform(({ obj }) => readZip(obj.zip)) @IsInstance(Buffer, { message: "Une archive .zip de 5 Mo au plus." }) zip: Buffer<ArrayBuffer>;
}

export class VerdictDto {
  @Transform(({ value }) => value === true) @IsBoolean() accept: boolean = false;
  @Free(300) note: string = "";
  /** L'empreinte du fichier lu, pour ne pas accepter autre chose à la place. */
  @Free(64) sha256: string = "";
}

const stars = { message: "De 1 à 5 étoiles." };
export class ReviewDto {
  @Transform(({ value }) => Number(value)) @IsInt(stars) @Min(1, stars) @Max(5, stars) stars: number;
  @Free(1_000) text: string = "";
}
