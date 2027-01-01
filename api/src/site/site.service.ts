import { Injectable } from "@nestjs/common";
import { Refusal } from "../common/refusal.js";
import type { News } from "../generated/prisma/client.js";
import { type Db, PrismaService } from "../prisma/prisma.service.js";

/** `until` : le dernier jour où elle se voit, « 2027-01-25 », ou rien. */
export type NewsFields = { text: string; text_en: string; url: string; color: string; button: boolean; label: string; label_en: string; until: string | null };

/** La bande n'en fait pas défiler plus. */
const SHOWN = 5;
/** Le jour change à minuit, heure de Douala. */
const today = () => new Date(new Date(Date.now() + 3_600_000).toISOString().slice(0, 10));
const card = ({ id, text, textEn, url, color, button, label, labelEn }: News) => ({ id, text, text_en: textEn, url, color, button, label, label_en: labelEn });
const row = ({ text, text_en, url, color, button, label, label_en, until }: NewsFields) => ({ text, textEn: text_en, url, color, button, label, labelEn: label_en, until: until === null ? null : new Date(until) });

/** La bande d'actualités, tout en haut de zendaya.tech. */
@Injectable()
export class SiteService {
  constructor(private readonly prisma: PrismaService) {}

  async news() {
    const rows = await this.prisma.news.findMany({ where: { OR: [{ until: null }, { until: { gte: today() } }] }, orderBy: { id: "desc" }, take: SHOWN });
    return { news: rows.map(card) };
  }

  // --- La console ---

  async all() {
    const rows = await this.prisma.news.findMany({ orderBy: { id: "desc" }, take: 100 });
    return { news: rows.map((one) => ({ ...card(one), until: one.until?.toISOString().slice(0, 10) ?? null, over: one.until !== null && one.until < today() })) };
  }

  async add(fields: NewsFields, db: Db) {
    return card(await db.news.create({ data: row(fields) }));
  }

  async edit(id: number, fields: NewsFields, db: Db) {
    const { count } = await db.news.updateMany({ where: { id }, data: row(fields) });
    if (count === 0) throw new Refusal(404, "Cette actualité n'existe pas.");
  }

  async remove(id: number, db: Db) {
    const known = await db.news.findUnique({ where: { id } });
    if (!known) throw new Refusal(404, "Cette actualité n'existe pas.");
    await db.news.delete({ where: { id } });
    return known.text;
  }
}
