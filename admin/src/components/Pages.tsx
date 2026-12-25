import { Link } from "@tanstack/react-router";
import * as ui from "../ui";

/** Précédents, suivants. `search` garde les autres filtres de la page. */
export function Pages({ to, page, pages, search = {} }: { to: "/utilisateurs" | "/paiements"; page: number; pages: number; search?: { q?: string } }) {
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-4" aria-label="Pages">
      {page > 0 ? <Link className={ui.btnGhost} to={to} search={{ ...search, page: page - 1 }}>Précédents</Link> : <span />}
      <span className={ui.meta}>{page + 1} sur {pages}</span>
      {page + 1 < pages ? <Link className={ui.btnGhost} to={to} search={{ ...search, page: page + 1 }}>Suivants</Link> : <span />}
    </nav>
  );
}
