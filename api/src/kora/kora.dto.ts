import { IsOptional, IsString, Matches } from "class-validator";

/** Ce que zendaya.tech envoie quand quelqu'un clique sur « Télécharger ». */
export class DownloadDto {
  @IsString({ message: "Il manque : la version." }) @Matches(/^\d{1,3}\.\d{1,3}\.\d{1,4}$/, { message: "Cette version n'existe pas." }) version: string;
  /** Le fuseau de l'appareil, « Africa/Douala » : une idée du pays, sans adresse. */
  @IsOptional() @IsString() @Matches(/^([A-Za-z0-9_+-]{1,30}(\/[A-Za-z0-9_+-]{1,30}){0,2})?$/, { message: "Ce fuseau n'est pas valable." }) zone: string = "";
  /** Le site d'où vient la personne. */
  @IsOptional() @IsString() @Matches(/^([a-z0-9.-]{1,60})?$/, { message: "Cette origine n'est pas valable." }) source: string = "";
}
