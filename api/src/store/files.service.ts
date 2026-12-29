import { randomUUID } from "node:crypto";
import { mkdir, open as openFile, rm, stat, statfs } from "node:fs/promises";
import { join } from "node:path";
import { Injectable } from "@nestjs/common";
import { open, seal } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";

const MAX_FILE = 1_000_000_000;
/** Ce qu'on laisse toujours libre : la base est sur le même disque. */
const SPARE = 2_000_000_000;
const DAY = 86_400_000;
/** Un lien de téléchargement vaut une demi-journée : un gros fichier, une connexion lente, une reprise. */
const LINK = DAY / 2;

const ZIP = /^504b0304/;
const VIDEO = /^.{8}66747970/;
/** Ce qui se vend, et par quoi chaque fichier commence : le nom seul ne prouve rien. */
const KINDS: Record<string, RegExp> = {
  pdf: /^25504446/, zip: ZIP, apk: ZIP, epub: ZIP, docx: ZIP, xlsx: ZIP, pptx: ZIP, rar: /^526172211a07/, "7z": /^377abcaf271c/,
  exe: /^4d5a/, msi: /^d0cf11e0a1b11ae1/, mp4: VIDEO, mov: VIDEO, m4a: VIDEO, webm: /^1a45dfa3/, mkv: /^1a45dfa3/,
  mp3: /^(494433|ff[ef])/, wav: /^52494646/,
};
export const kindOf = (name: string) => /\.([a-z0-9]{2,4})$/i.exec(name)?.[1]!.toLowerCase() ?? "";
export const shownFile = (file: { name: string; size: number } | null) => file && { type: kindOf(file.name).toUpperCase(), size: file.size };

/** Les fichiers en vente. Ils sont hors du site : on n'y arrive qu'avec un lien signé, après un achat. */
@Injectable()
export class FilesService {
  constructor(private readonly prisma: PrismaService, private readonly config: AppConfig) {}

  /** Le numéro vient de la base ou d'un UUID vérifié : jamais un chemin. */
  path = (id: string) => join(this.config.filesDir, id);

  async begin(name: string, size: number) {
    if (!Object.hasOwn(KINDS, kindOf(name))) throw new Refusal(400, `Ce type de fichier ne se vend pas ici. Acceptés : ${Object.keys(KINDS).join(", ")}.`);
    if (size > MAX_FILE) throw new Refusal(400, "Un fichier de 1 Go au plus.");
    await mkdir(this.config.filesDir, { recursive: true });
    await this.clean();
    const disk = await statfs(this.config.filesDir);
    if (disk.bavail * disk.bsize - size < SPARE) throw new Refusal(507, "Il n'y a plus assez de place sur le serveur pour ce fichier.");
    const id = randomUUID();
    await (await openFile(this.path(id), "wx", 0o600)).close();
    await this.prisma.storeFile.create({ data: { id, name, size } });
    return { id };
  }

  /** Un morceau, à la suite. Renvoyé après une coupure, il n'est écrit qu'une fois. */
  async append(id: string, at: number, data: Buffer) {
    const file = await this.prisma.storeFile.findUnique({ where: { id }, include: { product: { select: { id: true } } } });
    if (!file || file.product) throw new Refusal(404, "Cet envoi n'existe plus. Recommencez.");
    const { size: there } = await stat(this.path(id));
    if (at + data.length <= there) return { received: there };
    if (at !== there || at + data.length > file.size) throw new Refusal(409, "L'envoi s'est mélangé. Recommencez.");
    const handle = await openFile(this.path(id), "r+");
    try { await handle.write(data, 0, data.length, at); } finally { await handle.close(); }
    return { received: at + data.length };
  }

  /** Entier, et bien ce que dit son nom. */
  async ready(id: string, db: Db) {
    const file = await db.storeFile.findUnique({ where: { id }, include: { product: { select: { id: true } } } });
    if (!file || file.product) throw new Refusal(404, "Ce fichier n'existe plus. Envoyez-le de nouveau.");
    const { size } = await stat(this.path(id));
    if (size !== file.size) throw new Refusal(409, "Le fichier n'est pas arrivé en entier. Envoyez-le de nouveau.");
    const head = Buffer.alloc(12);
    const handle = await openFile(this.path(id), "r");
    try { await handle.read(head, 0, 12, 0); } finally { await handle.close(); }
    if (!KINDS[kindOf(file.name)]!.test(head.toString("hex"))) throw new Refusal(400, `Ce fichier n'est pas un vrai .${kindOf(file.name)}.`);
  }

  /** Les envois abandonnés et les fichiers remplacés, un jour après. */
  private async clean() {
    const old = await this.prisma.storeFile.findMany({ where: { product: null, at: { lt: new Date(Date.now() - DAY) } }, select: { id: true } });
    for (const { id } of old) {
      const { count } = await this.prisma.storeFile.deleteMany({ where: { id, product: null } });
      if (count > 0) await rm(this.path(id), { force: true });
    }
  }

  // --- Télécharger ---

  link(purchase: number, product: number) {
    const sealed = seal(this.config.dataKey, JSON.stringify(["fichier", purchase, product, Date.now() + LINK]));
    return `${this.config.host}/api/store/files/${sealed.toString("base64url")}`;
  }

  /** Le lien ne suffit pas : l'achat doit encore valoir. */
  async read(token: string) {
    let given: unknown[] = [];
    try { given = JSON.parse(open(this.config.dataKey, Buffer.from(token, "base64url"))) as unknown[]; } catch { /* lien inventé */ }
    const [what, purchase, product, until] = given;
    if (what !== "fichier" || !(Number(until) > Date.now())) throw new Refusal(410, "Ce lien a expiré. Rouvrez « Mes achats » dans votre compte Zendaya.");
    const [bought, item] = await Promise.all([
      this.prisma.purchase.count({ where: { id: Number(purchase), status: { in: ["confirmee", "livree"] }, lines: { array_contains: [{ id: Number(product) }] } } }),
      this.prisma.product.findUnique({ where: { id: Number(product) }, select: { file: true } }),
    ]);
    if (bought === 0 || !item?.file) throw new Refusal(404, "Ce fichier n'est plus disponible.");
    return { path: this.path(item.file.id), name: item.file.name };
  }
}
