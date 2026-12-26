import * as ui from "../ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, Export, Search } from "../components/Filters";
import { Entries } from "../components/Entries";
import { getAudit } from "../server/admin";

export const Route = createFileRoute("/_app/journal")({
  component: Journal,
  validateSearch: (search): { q?: string; before?: number } => ({
    ...(search.q ? { q: String(search.q) } : {}), ...(Number(search.before) > 0 ? { before: Number(search.before) } : {}),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getAudit({ data: deps }),
});

function Journal() {
  const entries = Route.useLoaderData();
  const { q, before } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Journal</p>
          <h1 className={ui.pageTitle}>Ce qui s’est passé.</h1>
        </div>
      </header>
      <Bar>
        <Search value={q} label="Personne, action ou cible" onSearch={(wanted) => void navigate({ search: wanted ? { q: wanted } : {} })} />
        <Export what="audit" filters={{ q }} />
      </Bar>
      <Entries entries={entries} />
      <nav className="flex justify-between gap-4" aria-label="Pages du journal">
        {before ? <Link className={ui.btnGhost} to="/journal" search={{ q }}>Le plus récent</Link> : <span />}
        {entries.length === 50 ? (
          <Link className={ui.btnGhost} to="/journal" search={{ q, before: entries.at(-1)!.id }}>Plus ancien</Link>
        ) : null}
      </nav>
    </>
  );
}
