import { isRedirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";

/** Une action de la page : un seul envoi à la fois, l'erreur affichée, puis les données relues. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T>(job: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    try {
      const result = await job();
      await router.invalidate();
      return result;
    } catch (problem) {
      // La session a expiré pendant que la page était ouverte.
      if (isRedirect(problem)) window.location.assign("/connexion");
      else setError(problem instanceof Error ? problem.message : "Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export const Wrong = ({ children }: { children: string | null }) =>
  children ? <p role="alert" className="m-0 text-[13.5px] text-z-danger">{children}</p> : null;
