import type { Operator, Permission } from "./server/admin";

/** Ce que l'opérateur voit. L'API revérifie tout : ceci ne fait que ranger l'écran. `null` : l'administrateur seul. */
export const can = ({ rights }: Operator, wanted: Permission | readonly Permission[] | "equipe" | null) =>
  rights === "tout" || wanted === "equipe" || (wanted !== null && [wanted].flat().some((one) => rights.includes(one as Permission)));

/** Les moyens de paiement, comme on les appelle au Cameroun. */
export const METHODS: Record<string, string> = { orange: "Orange Money", mtn: "MTN MoMo", carte: "Carte bancaire" };
export const PROVIDERS: Record<string, string> = { campay: "CamPay", stripe: "Stripe", cinetpay: "CinetPay" };

/** Une conversation WhatsApp, le message déjà écrit. L'opérateur le relit et l'envoie lui-même. */
export const whatsapp = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;

export const reminder = (plan: string, due: string | null, overdue: boolean) =>
  `Bonjour, ici Zendaya Technology. Votre abonnement ${plan} ${overdue ? "est arrivé" : "arrive"} à échéance${due ? ` le ${due}` : ""}. Vous pouvez le prolonger depuis votre compte : https://dashboard.zendaya.tech/abonnements`;
