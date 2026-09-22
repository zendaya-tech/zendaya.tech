// Point de contact unique du site. Tout le reste s'y branche.

// Numéro WhatsApp au format international, sans "+", sans espaces ni tirets.
// Ici 672005934 préfixé de l'indicatif Cameroun (237).
// Si cette chaîne est vidée, tous les boutons WhatsApp basculent
// automatiquement sur l'email, pour ne jamais exposer de lien mort.
export const WHATSAPP_NUMBER = "237672005934";

export const EMAIL = "contact@zendaya.tech";

export const SOCIALS = [
  { label: "Facebook", href: "https://web.facebook.com/profile.php?id=61578803543781" },
  { label: "TikTok", href: "https://www.tiktok.com/@zendaya_tech" },
];

/** true quand le numéro est renseigné : sert à choisir le libellé des boutons. */
export const hasWhatsapp = WHATSAPP_NUMBER.trim().length > 0;

/**
 * Lien de contact principal. Renvoie un lien WhatsApp pré-rempli si le numéro
 * est configuré, sinon un mailto avec le même message en corps.
 */
export function contactHref(message: string, subject = "Parler d'un problème"): string {
  if (hasWhatsapp) {
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  }
  return `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
}
