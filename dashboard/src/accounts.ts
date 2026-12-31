/** Les comptes ouverts ensemble sur un appareil : autant que sur la page de connexion de l'API (browsers.service.ts). */
export const MAX = 5;

/** `current` : celui de la page. */
export type Opened = { id: number; name: string; email: string; avatar: string | null; initials: string; current: boolean };
