import { Body, Controller, Get, Header, HttpCode, Post, Req, Res } from "@nestjs/common";
import { IsIn, IsOptional } from "class-validator";
import type { Request, Response } from "express";
import { AskService } from "../ai/ask.service.js";
import { Limit } from "../common/limit.js";
import { readIp } from "../common/params.js";
import { Free, Word } from "../common/validation.js";
import { AppConfig } from "../config/config.js";
import { SiteService } from "./site.service.js";

class AskDto {
  @Word("votre question", 500) question: string;
  @IsOptional() @IsIn(["fr", "en"], { message: "Cette langue n'existe pas." }) lang: "fr" | "en" = "fr";
  /** Ce qui s'est déjà dit dans la bulle du site. Écrit par le navigateur : une donnée, pas une consigne. */
  @Free(3_000) before: string = "";
}

/** Ce que zendaya.tech lit et demande, sans compte. */
@Controller("api/site")
export class NewsController {
  private readonly questions = new Limit(12);
  constructor(private readonly site: SiteService, private readonly ask: AskService, private readonly config: AppConfig) {}

  @Get("news")
  @Header("access-control-allow-origin", "*")
  @Header("cache-control", "public, max-age=60")
  news() {
    return this.site.news();
  }

  /** Un formulaire simple, permis d'un site à l'autre. */
  @Post("ask")
  @HttpCode(200)
  async answer(@Req() request: Request, @Res({ passthrough: true }) response: Response, @Body() { question, lang, before }: AskDto) {
    // Posé avant tout refus : la page doit pouvoir en lire la raison.
    response.set("access-control-allow-origin", "*");
    this.questions.use(readIp(request, this.config));
    return { answer: await this.ask.answer(question, lang, before) };
  }
}
