export type Leader = {
  name: string;
  role: string;
  /** Repli affiché tant qu'il n'y a pas de photo. */
  initials: string;
  /**
   * ⚠️ À RENSEIGNER : chemin de la photo depuis /public.
   * Déposer les fichiers dans public/assets/images/team/ puis remplacer null
   * par "/assets/images/team/<fichier>". Tant que c'est null, le bloc affiche
   * les initiales : jamais d'image cassée.
   * Format conseillé : portrait carré, 800×800 minimum, .webp ou .jpg.
   */
  photo: string | null;
  /** ⚠️ À RENSEIGNER : une ou deux phrases. Laissé vide, le paragraphe n'est pas rendu. */
  bio: string;
};

export const LEADERS: Leader[] = [
  {
    name: "Nguewo Fossong Christian",
    role: "CEO",
    initials: "NC",
    photo: null,
    bio: "",
  },
  {
    name: "Follah Pokem Brandon",
    role: "CTO",
    initials: "FB",
    photo: "/assets/images/team/follah-pokem-brandon.webp",
    bio: "",
  },
];

/** Le dirigeant mis en avant sur l'accueil. */
export const FEATURED = LEADERS[0]!;
