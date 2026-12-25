import { useEffect, useState } from "react";

/**
 * Le jeton d'un lien reçu par e-mail, écrit derrière le « # ». Le navigateur
 * ne l'envoie à aucun serveur ; on l'efface aussi de l'adresse affichée.
 * `undefined` tant que la page n'a pas lu l'adresse, vide s'il manque.
 */
export function useLink(): string | undefined {
  const [token, setToken] = useState<string>();
  useEffect(() => {
    const found = window.location.hash.slice(1);
    if (found) window.history.replaceState(window.history.state, "", window.location.pathname);
    // En développement, React lance cet effet deux fois : la seconde ne trouve plus rien.
    setToken((known) => known || found);
  }, []);
  return token;
}
