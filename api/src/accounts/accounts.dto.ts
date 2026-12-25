import { Transform } from "class-transformer";
import { IsString, Matches, MaxLength, ValidateIf } from "class-validator";
import { Free, Password, plain, Word } from "../common/validation.js";

/** Le nom que la personne verra dans la liste de ses appareils. */
export const deviceOf = (value: unknown, otherwise = "un navigateur") =>
  plain(typeof value === "string" ? value : "").slice(0, 60) || otherwise;

export class SignInDto {
  @Word("ton adresse", 200) email: string;
  @Password() password: string;
  @Free(20) otp: string = "";
  @Transform(({ value }) => deviceOf(value)) @IsString() device: string = deviceOf("");
}

export class SignUpDto {
  @Word("ton nom", 80) name: string;
  @Word("ton adresse", 200) email: string;
  @Password() password: string;
  @Transform(({ value }) => deviceOf(value)) @IsString() device: string = deviceOf("");
}

export class TokenDto {
  @Word("code", 100) code: string;
  @Word("verifier", 200) verifier: string;
}

export class RefreshDto {
  @Word("refresh", 100) refresh: string;
}

export class RenameDto {
  @Word("ton nom", 80) name: string;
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
  @Word("ton adresse", 200) email: string;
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
