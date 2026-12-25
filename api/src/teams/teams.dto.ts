import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize, IsArray, IsInt, IsObject, IsOptional, IsString, Matches, Max, Min, ValidateNested,
} from "class-validator";
import { APP_ID } from "../common/params.js";
import { Refusal } from "../common/refusal.js";
import { Word } from "../common/validation.js";

export const CAN = ["lire", "ajouter", "modifier", "supprimer"] as const;
export type Can = (typeof CAN)[number];
export type Roles = Record<string, Can[]>;

const MAX_CHANGES = 500;
const MAX_INT = 2 ** 31 - 1;

const AppName = () => Matches(APP_ID, { message: "Il manque : app." });
const badRow = { message: "Une ligne est mal écrite." };

function readRoles(value: unknown): Roles {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Refusal(400, "Il manque : roles.");
  const roles = Object.entries(value);
  if (roles.length === 0 || roles.length > 20) throw new Refusal(400, "De 1 à 20 rôles.");
  return Object.fromEntries(roles.map(([name, can]) => {
    if (!/^[^\0]{1,30}$/.test(name) || !Array.isArray(can) || can.some((one) => !CAN.includes(one)))
      throw new Refusal(400, `Le rôle « ${name.slice(0, 30)} » est mal écrit.`);
    return [name, [...new Set(can as Can[])]];
  }));
}

export class RolesDto {
  @Transform(({ obj }) => readRoles(obj.roles)) @IsObject({ message: "Il manque : roles." }) roles: Roles;
}
export class NewTeamDto extends RolesDto {
  @AppName() app: string;
  @Word("le nom de l'équipe", 60) name: string;
}
export class JoinDto {
  /** Au téléphone, on a le code avant l'application. */
  @IsOptional() @AppName() app?: string;
  @Word("le code", 40) code: string;
}
export class RoleDto {
  @Word("le rôle", 30) role: string;
}

/** Une ligne changée sur l'appareil ; `value` vide : elle a été supprimée. */
export class Change {
  @IsString(badRow) @Matches(/^[^\0]{1,60}$/, badRow) kind: string;
  @IsString(badRow) @Matches(/^[^\0]{1,200}$/, badRow) id: string;
  @IsInt(badRow) @Min(0, badRow) @Max(Number.MAX_SAFE_INTEGER, badRow) made: number;
  @IsInt(badRow) @Min(0, badRow) @Max(Number.MAX_SAFE_INTEGER, badRow) changed: number;
  /** Telle quelle : l'API n'en connaît pas la forme. */
  @Transform(({ obj }) => obj.value ?? null) @IsOptional() value: unknown = null;
}
const badAsk = { message: "Demande mal écrite." };
const tooMany = { message: `${MAX_CHANGES} lignes au plus à la fois.` };
export class SyncRowsDto {
  @AppName() app: string;
  @IsOptional() @IsInt(badAsk) @Min(1, badAsk) @Max(MAX_INT, badAsk) team: number | null = null;
  @IsInt(badAsk) @Min(0, badAsk) @Max(MAX_INT, badAsk) after: number = 0;
  @IsArray(tooMany) @ArrayMaxSize(MAX_CHANGES, tooMany) @ValidateNested({ each: true, ...badRow }) @Type(() => Change)
  changes: Change[] = [];
}

const badPackage = { message: "Cette application est mal emballée." };
export class PackageDto {
  @IsString(badPackage) @Matches(/^[^\0]{1,80}$/, badPackage) name: string;
  @Transform(({ obj }) => obj.manifest) @IsObject(badPackage) manifest: object;
  /** Le nom de chaque fichier, et son texte. */
  @Transform(({ obj }) => {
    const { files } = obj;
    const fine = typeof files === "object" && files !== null && Object.values(files).every((file) => typeof file === "string");
    if (!fine) throw new Refusal(400, badPackage.message);
    return files;
  })
  @IsObject(badPackage) files: Record<string, string>;
}

export class WaitQuery {
  @Transform(({ value }) => Math.min(MAX_INT, Math.trunc(Number(value)) || 0)) @IsInt() after: number = 0;
}
