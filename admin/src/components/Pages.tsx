import type { ReactNode } from "react";
import * as ui from "../ui";

/** Précédents, suivants. `link` : le lien de la page, avec ses filtres. */
export function Pages({ page, pages, link }: { page: number; pages: number; link: (page: number, look: string, label: string) => ReactNode }) {
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-4" aria-label="Pages">
      {page > 0 ? link(page - 1, ui.btnGhost, "Précédents") : <span />}
      <span className={ui.meta}>{page + 1} sur {pages}</span>
      {page + 1 < pages ? link(page + 1, ui.btnGhost, "Suivants") : <span />}
    </nav>
  );
}
