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

// Installateur de Kora Browser (.exe). Il pèse environ 150 Mo : il ne va pas dans
// git, il est joint à la version « kora-2.0.0 » de ce dépôt, sur GitHub.
// Publier cette version avant de mettre le site en ligne : sinon le lien est mort.
export const KORA_DOWNLOAD_URL =
  "https://github.com/zendaya-tech/zendaya.tech/releases/download/kora-2.0.0/Kora-Installation-2.0.0.exe";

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

// Espace client : dashboard.zendaya.tech porte la connexion, la création de
// compte et le tableau de bord.
// Si cette chaîne est vidée, les boutons « Se connecter » et « S'inscrire »
// disparaissent de la navigation, pour ne jamais exposer de lien mort.
export const ACCOUNT_URL: string = import.meta.env.PUBLIC_ACCOUNT_URL ?? "https://dashboard.zendaya.tech";

/** true quand l'espace client est en ligne : sert à afficher ou non ses boutons. */
export const hasAccounts = ACCOUNT_URL.trim().length > 0;

/** Les prix, les projets reçus et le compte des visites passent par elle. */
export const API_URL: string = import.meta.env.PUBLIC_API_URL ?? "https://api.zendaya.tech";

export const signInHref = `${ACCOUNT_URL}/connexion`;
export const signUpHref = `${ACCOUNT_URL}/inscription`;
