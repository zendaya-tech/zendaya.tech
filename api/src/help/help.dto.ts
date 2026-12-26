import { IsOptional, IsString, Matches } from "class-validator";
import { Free, Word } from "../common/validation.js";

export class TicketDto {
  @Word("le sujet", 120) subject: string;
  @Word("le message", 4_000) text: string;
}
export class ReplyDto {
  @Word("le message", 4_000) text: string;
}

/** Le formulaire « Votre projet » de zendaya.tech. */
export class LeadDto {
  @Word("votre nom", 80) name: string;
  @Word("votre téléphone ou votre e-mail", 120) contact: string;
  @Word("votre besoin", 2_000) need: string;
  @Free(60) budget: string = "";
  @Free(60) deadline: string = "";
  /** Un champ que personne ne voit : seul un robot le remplit. */
  @Free(200) site: string = "";
}

export class VisitDto {
  @IsString({ message: "Il manque : la page." }) @Matches(/^\/[a-z0-9/_-]{0,100}$/, { message: "Cette page n'existe pas." }) path: string;
  @IsOptional() @IsString() @Matches(/^([a-z0-9.-]{1,60})?$/, { message: "Cette origine n'est pas valable." }) source: string = "";
}
