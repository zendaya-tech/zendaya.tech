/**
 * La boutique d'addons de Kora : un dossier avec `catalogue.json` et les
 * fichiers .zip. `outils\publier-addon.ps1`, dans Kora, prépare les deux.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Refusal } from "./http.ts";

type Item = { id: string; name: string; about: string; author: string; version: string; sha256: string };

const ID = /^[a-z0-9-]{1,60}$/;

export class Shop {
  folder: string;
  constructor(folder: string) {
    this.folder = folder;
  }

  async list(): Promise<Item[]> {
    const text = await readFile(join(this.folder, "catalogue.json"), "utf8");
    const items = (JSON.parse(text) as { addons: Item[] }).addons;
    return items.filter((item) => ID.test(item.id));
  }

  async file(id: string): Promise<Buffer> {
    const known = ID.test(id) && (await this.list()).some((item) => item.id === id);
    if (!known) throw new Refusal(404, "Cet addon n'est pas dans la boutique.");
    return readFile(join(this.folder, `${id}.zip`));
  }
}
