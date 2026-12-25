import * as ui from "../ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Entries } from "../components/Entries";
import { getAudit } from "../server/admin";

export const Route = createFileRoute("/_app/journal")({
  component: Journal,
  validateSearch: (search): { before?: number } => (Number(search.before) > 0 ? { before: Number(search.before) } : {}),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getAudit({ data: deps }),
});

function Journal() {
  const entries = Route.useLoaderData();
  const { before } = Route.useSearch();
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Journal</p>
          <h1 className={ui.pageTitle}>Ce qui s’est passé.</h1>
        </div>
      </header>
      <Entries entries={entries} />
      <nav className="flex justify-between gap-4" aria-label="Pages du journal">
        {before ? <Link className={ui.btnGhost} to="/journal" search={{}}>Le plus récent</Link> : <span />}
        {entries.length === 50 ? (
          <Link className={ui.btnGhost} to="/journal" search={{ before: entries.at(-1)!.id }}>Plus ancien</Link>
        ) : null}
      </nav>
    </>
  );
}
