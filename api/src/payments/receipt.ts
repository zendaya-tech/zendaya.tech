import PDFDocument from "pdfkit";
import type { Payment, Plan, User } from "../generated/prisma/client.js";
import { LOGO } from "../accounts/logo.js";
import { isPayProvider, payProvider } from "./providers.js";

const day = (at: Date) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Douala" }).format(at);
/** Les polices de base du PDF n'ont pas l'espace fine des nombres français. */
const francs = (amount: number) => `${amount.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;
/** Ni ce qu'elles ne savent pas écrire. */
const plain = (text: string) => text.replaceAll("’", "'").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");

const METHODS: Record<string, string> = { orange: "Orange Money", mtn: "MTN Mobile Money", carte: "Carte bancaire" };
const paidWith = ({ method, provider }: Payment) =>
  `${METHODS[method] ?? "Mobile Money"}, par ${isPayProvider(provider) ? payProvider(provider).name : "CinetPay"}`;

/** Un reçu d'une page. Ce n'est pas une facture fiscale, et il le dit. */
export function receipt(payment: Payment & { plan: Plan; user: User }): Promise<Buffer> {
  const { id, at, paidAt, months, seats, amount, plan, user, test } = payment;
  const doc = new PDFDocument({ size: "A4", margin: 56, info: { Title: `Reçu ${id.slice(0, 8)}`, Author: "Zendaya Technology" } });
  const parts: Buffer[] = [];
  const made = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (part: Buffer) => parts.push(part)).on("end", () => resolve(Buffer.concat(parts))).on("error", reject);
  });
  const [left, width] = [56, doc.page.width - 112];

  doc.image(Buffer.from(LOGO.split(",")[1]!, "base64"), left, 54, { width: 38 });
  doc.font("Helvetica-Bold").fontSize(15).fillColor("#1f1f24").text("Zendaya Technology", left + 50, 58);
  doc.font("Helvetica").fontSize(9.5).fillColor("#6b717c").text("contact@zendaya.tech · zendaya.tech", left + 50, 78);
  doc.font("Helvetica").fontSize(26).fillColor("#1f1f24").text("Reçu de paiement", left, 140);
  doc.fontSize(10.5).fillColor("#6b717c").text(`Référence ${id}`, left, 174);

  const rows: [string, string][] = [
    ["Reçu de", plain(user.name)], ["Compte", plain(user.email)], ["Payé le", day(paidAt ?? at)],
    ["Abonnement", plain(plan.name)], ["Durée", `${months} mois${months === 12 ? ", au prix de 10" : ""}`],
    ["Personnes", String(seats)], ["Moyen de paiement", paidWith(payment)],
  ];
  let y = 218;
  for (const [name, value] of rows) {
    doc.font("Helvetica").fontSize(10.5).fillColor("#6b717c").text(name, left, y, { width: 150 });
    doc.fillColor("#1f1f24").text(value, left + 160, y, { width: width - 160 });
    y = Math.max(doc.y, y + 14) + 10;
    doc.moveTo(left, y - 5).lineTo(left + width, y - 5).lineWidth(0.5).strokeColor("#dde3ea").stroke();
  }
  doc.roundedRect(left, y + 12, width, 56, 12).fill("#f0f4f9");
  doc.font("Helvetica").fontSize(12).fillColor("#444a53").text(test ? "Total (essai, rien n'a été payé)" : "Total payé", left + 20, y + 34);
  doc.font("Helvetica-Bold").fontSize(18).fillColor("#5b32ce").text(francs(amount), left, y + 30, { width: width - 20, align: "right" });
  doc.font("Helvetica").fontSize(9).fillColor("#6b717c")
    .text("Ce reçu confirme un paiement. Pour une facture au nom d'une entreprise, écrivez à contact@zendaya.tech.", left, y + 90, { width });
  doc.end();
  return made;
}
