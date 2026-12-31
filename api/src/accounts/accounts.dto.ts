import { Transform } from "class-transformer";
import { ArrayMaxSize, Equals, IsArray, IsBoolean, IsObject, IsOptional, IsString, Matches, MaxLength, ValidateIf } from "class-validator";
import { Free, Password, plain, Word } from "../common/validation.js";

/** Le nom que la personne verra dans la liste de ses appareils. */
export const deviceOf = (value: unknown, otherwise = "un navigateur") =>
  plain(typeof value === "string" ? value : "").slice(0, 60) || otherwise;

export class SignInDto {
  @Word("l'adresse e-mail", 200) email: string;
  @Password() password: string;
  @Free(20) otp: string = "";
  /** Le jeton d'un appareil qui n'a plus à donner de code. */
  @Free(64) trust: string = "";
  @IsOptional() @IsBoolean({ message: "remember : vrai ou faux." }) remember: boolean = false;
  @Transform(({ value }) => deviceOf(value)) @IsString() device: string = deviceOf("");
}

export class SignUpDto {
  @Word("le nom", 80) name: string;
  @Word("l'adresse e-mail", 200) email: string;
  @Password() password: string;
  @Equals(true, { message: "Il faut accepter les conditions d'utilisation." }) terms: boolean;
  @Free(20) referral: string = "";
  @Transform(({ value }) => deviceOf(value)) @IsString() device: string = deviceOf("");
}

/** La réponse d'une clé d'accès : la bibliothèque la vérifie entière. */
export class KeyDto {
  @IsObject({ message: "Il manque : la clé d'accès." }) @Transform(({ obj }) => (obj as { answer: unknown }).answer) answer: object;
  @Transform(({ value }) => deviceOf(value)) @IsString() device: string = deviceOf("");
}
export class NewKeyDto extends KeyDto {
  @Word("le nom de la clé", 60) name: string;
}
export class PhoneDto {
  /** « 6 72 00 59 34 » devient « 237672005934 » : wa.me veut l'indicatif, sans le « + ». */
  @Transform(({ value }) => {
    const digits = (typeof value === "string" ? value : "").replace(/\D/g, "").replace(/^00/, "");
    return /^[62]\d{8}$/.test(digits) ? `237${digits}` : digits;
  })
  @Matches(/^(\d{8,15})?$/, { message: "Ce numéro n'est pas valable." })
  phone: string;
}

export class TokenDto {
  @Word("code", 100) code: string;
  @Word("verifier", 200) verifier: string;
}

export class RefreshDto {
  @Word("refresh", 100) refresh: string;
}

/** Les comptes ouverts sur un même tableau de bord. */
export const MAX_ACCOUNTS = 5;
export class OpenedDto {
  @IsArray({ message: "Il manque : les jetons." })
  @ArrayMaxSize(2 * MAX_ACCOUNTS, { message: "Trop de comptes à la fois." })
  @Matches(/^[0-9a-f]{64}$/, { each: true, message: "Ce jeton n'est pas valable." })
  refresh: string[];
}
export class TicketDto {
  @Word("le billet", 100) ticket: string;
}

export class RenameDto {
  @Word("le nom", 80) name: string;
}

export class BioDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MaxLength(1000)
  bio: string;
}

export const MAX_AVATAR = 700_000;
export class AvatarDto {
  /** Une image déjà réduite ; le SVG, qui peut contenir du code, est refusé. */
  @ValidateIf((dto: AvatarDto) => dto.picture !== null)
  @Matches(new RegExp(`^(?=[^]{1,${MAX_AVATAR}}$)data:image/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$`),
    { message: "Une image PNG ou JPEG de 500 Ko au plus." })
  picture: string | null;
}

export class ChangePasswordDto {
  @Password("Il manque un mot de passe.") old: string;
  @Password("Il manque un mot de passe.") new: string;
}

export class PasswordDto {
  @Password() password: string;
}

export class EmailDto {
  @Word("l'adresse e-mail", 200) email: string;
}
export class ChangeEmailDto extends EmailDto {
  @Password() password: string;
}
export class LinkDto {
  @Word("le jeton du lien", 100) token: string;
}
export class ResetDto extends LinkDto {
  @Password("Il manque un mot de passe.") password: string;
}

export class OtpDto {
  @Word("le code", 20) code: string;
}
/** L'identifiant d'une clé d'accès est long, et choisi par l'appareil. */
export class LongIdDto {
  @Word("la clé", 1500) id: string;
}
