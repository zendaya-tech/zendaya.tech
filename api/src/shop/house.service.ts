import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Injectable } from "@nestjs/common";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";

type Item = { id: string; name: string; about: string; author: string; version: string; sha256: string; types?: string[]; color?: string; icon?: string };

const ID = /^[a-z0-9-]{1,60}$/;

/**
 * Les addons de la maison : un dossier avec `catalogue.json` et les fichiers
 * .zip. `outils\publier-addon.ps1`, dans Kora, prépare les deux.
 */
@Injectable()
export class HouseService {
  constructor(private readonly config: AppConfig) {}

  async list(): Promise<Item[]> {
    const text = await readFile(join(this.config.shopDir, "catalogue.json"), "utf8").catch(() => null);
    if (text === null) return [];
    return (JSON.parse(text) as { addons: Item[] }).addons.filter((item) => ID.test(item.id));
  }

  async has(id: string): Promise<boolean> {
    return (await this.list()).some((item) => item.id === id);
  }

  async file(id: string): Promise<Buffer> {
    if (!(await this.has(id))) throw new Refusal(404, "Cet addon n'est pas dans la boutique.");
    return readFile(join(this.config.shopDir, `${id}.zip`));
  }
}
