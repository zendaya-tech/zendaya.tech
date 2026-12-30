import { applyDecorators, type ArgumentMetadata, Injectable, ValidationPipe } from "@nestjs/common";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, Matches, MaxLength, type ValidationError } from "class-validator";
import { Refusal } from "./refusal.js";

function firstMessage(errors: ValidationError[]): string {
  const [first] = errors;
  if (!first) return "Demande mal écrite.";
  return first.constraints ? Object.values(first.constraints)[0]! : firstMessage(first.children ?? []);
}

/** Vérifie chaque corps et chaque requête d'après sa classe (les fichiers *.dto.ts). */
@Injectable()
export class RequestPipe extends ValidationPipe {
  constructor() {
    super({
      transform: true,
      whitelist: true,
      stopAtFirstError: true,
      exceptionFactory: (errors) => new Refusal(400, firstMessage(errors)),
    });
  }

  override async transform(value: unknown, metadata: ArgumentMetadata) {
    // « @Param("id", Id) » : un seul morceau, que son propre lecteur vérifie.
    if (metadata.data !== undefined) return value;
    if (metadata.type === "body" && value === undefined) throw new Refusal(415, "Envoie du JSON.");
    if (metadata.type === "body" && (typeof value !== "object" || value === null || Array.isArray(value)))
      throw new Refusal(400, "Un objet JSON est attendu.");
    return super.transform(value, metadata);
  }
}

/** PostgreSQL refuse le caractère nul dans un texte. */
export const plain = (text: string) => text.replaceAll("\0", "").trim();

/** Un texte obligatoire, sans espaces autour. */
export const Word = (name: string, max: number) =>
  applyDecorators(
    Transform(({ value }) => (typeof value === "string" ? plain(value) : value)),
    IsString({ message: `Il manque : ${name}.` }),
    IsNotEmpty({ message: `Il manque : ${name}.` }),
    MaxLength(max, { message: `${name} : trop long.` }),
  );

/** Un texte facultatif, coupé s'il est trop long. À déclarer avec `= ""`. */
export const Free = (max: number) =>
  applyDecorators(
    Transform(({ value }) => plain(typeof value === "string" ? value : "").slice(0, max)),
    IsString(),
  );

/** Un mot de passe : on n'en rogne pas les espaces. */
export const Password = (message = "Il manque : le mot de passe.") =>
  applyDecorators(IsString({ message }), IsNotEmpty({ message }));

/** « 6 72 00 59 34 » devient « 237672005934 ». À déclarer avec `= ""`. */
export const PayPhone = () =>
  applyDecorators(
    Transform(({ value }) => {
      const digits = (typeof value === "string" ? value : "").replace(/\D/g, "").replace(/^(00)?237(?=\d{9}$)/, "");
      return digits && `237${digits}`;
    }),
    Matches(/^(2376\d{8})?$/, { message: "Le numéro Mobile Money : neuf chiffres, et il commence par 6." }),
  );
