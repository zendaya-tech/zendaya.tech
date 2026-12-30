import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { can, reminder, whatsapp } from "../access";
import { Bar, Choice, Export, Search } from "../components/Filters";
import { Pages } from "../components/Pages";
import { States } from "../components/States";
import { getUsers, type UserFilters, type UserState } from "../server/admin";
import * as ui from "../ui";

const STATES: readonly (readonly [UserState, string])[] = [
  ["abonnes", "Abonnés"], ["essais", "Essai gratuit"], ["expires", "Échéance dépassée"], ["suspendus", "Suspendus"], ["equipe", "Équipe"],
];

export const Route = createFileRoute("/_app/utilisateurs")({
  component: Utilisateurs,
  validateSearch: (search): UserFilters & { page?: number } => ({
    ...(search.q ? { q: String(search.q) } : {}),
    ...(STATES.some(([id]) => id === search.state) ? { state: search.state as UserState } : {}),
    ...(Number(search.page) > 0 ? { page: Math.trunc(Number(search.page)) } : {}),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getUsers({ data: deps }),
});

function Utilisateurs() {
  const { users, total, pages } = Route.useLoaderData();
  const { operator } = getRouteApi("/_app").useLoaderData();
  const { page = 0, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const filter = (change: UserFilters) => void navigate({ search: { ...filters, ...change } });

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Comptes</p>
          <h1 className={ui.pageTitle}>Les comptes Zendaya.</h1>
        </div>
        <p className={ui.meta}>{total} compte{total > 1 ? "s" : ""}</p>
      </header>

      <Bar>
        <Search value={filters.q} label="Nom, e-mail ou téléphone" onSearch={(q) => filter({ q })} />
        <Choice label="État" value={filters.state} all="Tous les comptes" options={STATES} onPick={(state) => filter({ state: state as UserState | undefined })} />
        {can(operator, "comptes.exporter") ? <Export what="users" filters={filters} /> : null}
      </Bar>

      {users.length === 0 ? (
        <p className={ui.empty}>Aucun compte ne correspond.</p>
      ) : (
        <ul className={ui.list}>
          {users.map((user) => {
            const { subscription: sub } = user;
            return (
              <li className={ui.listItem} key={user.id}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{user.name}</span>
                  <span className={ui.listText}>
                    {user.email}
                    <span className="max-md:block"><span className="max-md:hidden"> · créé</span><span className="md:hidden">Créé</span> le {user.createdAt}</span>
                  </span>
                </span>
                <States user={user} />
                {sub?.overdue && user.phone ? (
                  <a className={`${ui.btnGhost} ${ui.rowState}`} href={whatsapp(user.phone, reminder(sub.plan, sub.due, true))} target="_blank" rel="noopener noreferrer" aria-label={`Relancer ${user.name} sur WhatsApp`}>Relancer</a>
                ) : null}
                <Link className={ui.btnGhost} to="/utilisateurs/$id" params={{ id: String(user.id) }} aria-label={`Ouvrir ${user.name}`}>
                  Ouvrir
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Pages page={page} pages={pages} link={(next, look, label) => <Link className={look} to="/utilisateurs" search={{ ...filters, page: next }}>{label}</Link>} />
    </>
  );
}
