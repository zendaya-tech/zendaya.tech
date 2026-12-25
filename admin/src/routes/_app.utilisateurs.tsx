import * as ui from "../ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pages } from "../components/Pages";
import { States } from "../components/States";
import { getUsers } from "../server/admin";

export const Route = createFileRoute("/_app/utilisateurs")({
  component: Utilisateurs,
  validateSearch: (search): { q?: string; page?: number } => ({
    ...(search.q ? { q: String(search.q) } : {}),
    ...(Number(search.page) > 0 ? { page: Math.trunc(Number(search.page)) } : {}),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getUsers({ data: { q: deps.q ?? "", page: deps.page ?? 0 } }),
});

function Utilisateurs() {
  const { users, total, pages } = Route.useLoaderData();
  const { q = "", page = 0 } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Comptes</p>
          <h1 className={ui.pageTitle}>Les comptes Zendaya.</h1>
        </div>
        <p className={ui.meta}>{total} compte{total > 1 ? "s" : ""}</p>
      </header>

      <form
        role="search"
        className="flex items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const wanted = String(new FormData(event.currentTarget).get("q") ?? "").trim();
          void navigate({ search: wanted ? { q: wanted } : {} });
        }}
      >
        <input key={q} name="q" type="search" defaultValue={q} className={`${ui.input} min-w-0 flex-1`}
          placeholder="Nom ou adresse e-mail" aria-label="Chercher un compte" />
        <button className={ui.btnGhost}>Chercher</button>
      </form>

      {users.length === 0 ? (
        <p className={ui.empty}>Aucun compte ne correspond.</p>
      ) : (
        <ul className={ui.list}>
          {users.map((user) => (
            <li className={ui.listItem} key={user.id}>
              <span className={ui.listBody}>
                <span className={ui.listTitle}>{user.name}</span>
                <span className={ui.listText}>
                  {user.email}
                  <span className="max-md:block"><span className="max-md:hidden"> · créé</span><span className="md:hidden">Créé</span> le {user.createdAt}</span>
                </span>
              </span>
              <States user={user} />
              <Link className={ui.btnGhost} to="/utilisateurs/$id" params={{ id: String(user.id) }} aria-label={`Ouvrir ${user.name}`}>
                Ouvrir
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Pages to="/utilisateurs" page={page} pages={pages} search={{ q }} />
    </>
  );
}
