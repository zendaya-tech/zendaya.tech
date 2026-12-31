import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { can, reminder, whatsapp } from "../access";
import { Bar, Choice, Search } from "../components/Filters";
import { Gift } from "../components/Gift";
import { Pages } from "../components/Pages";
import { getPlans, getUsers } from "../server/admin";
import * as ui from "../ui";

const STATES = [["abonnes", "En cours"], ["essais", "À l’essai"], ["expires", "Échéance dépassée"]] as const;
type State = (typeof STATES)[number][0];

export const Route = createFileRoute("/_app/abonnements")({
  component: Abonnements,
  validateSearch: (search): { state?: State; plan?: string; q?: string; page?: number } => ({
    ...(STATES.some(([id]) => id === search.state) ? { state: search.state as State } : {}),
    ...(search.plan ? { plan: String(search.plan) } : {}),
    ...(search.q ? { q: String(search.q) } : {}),
    ...(Number(search.page) > 0 ? { page: Math.trunc(Number(search.page)) } : {}),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [found, plans] = await Promise.all([getUsers({ data: { ...deps, state: deps.state ?? "abonnes" } }), getPlans()]);
    return { ...found, plans };
  },
});

function Abonnements() {
  const { users, total, pages, plans } = Route.useLoaderData();
  const { page = 0, ...filters } = Route.useSearch();
  const { operator: me } = getRouteApi("/_app").useLoaderData();
  const navigate = Route.useNavigate();
  const filter = (change: Partial<typeof filters>) => void navigate({ search: { ...filters, ...change } });
  const nameOf = (slug: string) => plans.find((one) => one.slug === slug)?.name ?? slug;

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Abonnements</p>
          <h1 className={ui.pageTitle}>Qui est abonné, et jusqu’à quand.</h1>
        </div>
        <p className={ui.meta}>{total} abonnement{total > 1 ? "s" : ""}</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {plans.filter((one) => !one.retired).map((one) => (
          <button type="button" key={one.slug} aria-pressed={filters.plan === one.slug} onClick={() => filter({ plan: filters.plan === one.slug ? undefined : one.slug })}
            className={`${ui.card} cursor-pointer border-0 text-left text-z-ink aria-pressed:shadow-[inset_0_0_0_2px_var(--color-z-violet)]`}>
            <span className={ui.cardLabel}>{one.name}</span>
            <span className="text-[26px] font-[500]">{one.accounts}</span>
          </button>
        ))}
      </div>

      {can(me, "abonnements.gerer") ? (
        <section className={ui.section} aria-labelledby="offrir">
          <h2 className={ui.sectionTitle} id="offrir">Offrir un abonnement</h2>
          <Gift plans={plans} />
        </section>
      ) : null}

      <Bar>
        <Search value={filters.q} label="Nom, e-mail ou téléphone" onSearch={(q) => filter({ q })} />
        <Choice label="État" value={filters.state === "abonnes" ? undefined : filters.state} all="En cours" options={STATES.slice(1)} onPick={(state) => filter({ state: state as State | undefined })} />
      </Bar>

      {users.length === 0 ? <p className={ui.empty}>Aucun abonnement ici.</p> : (
        <ul className={ui.list}>
          {users.map((user) => {
            const sub = user.subscription!;
            return (
              <li className={ui.listItem} key={user.id}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{user.name}</span>
                  <span className={ui.listText}>{user.email}</span>
                  <span className={ui.listText}>
                    {nameOf(sub.plan)}{sub.seats > 1 ? ` · ${sub.seats} personnes` : ""} · depuis le {sub.since}{sub.due ? ` · ${sub.overdue ? "échu" : "jusqu’au"} ${sub.overdue ? "le " : ""}${sub.due}` : " · sans échéance"}
                  </span>
                </span>
                <span className={`${sub.overdue ? ui.pillWarn : ui.pillOk} ${ui.rowState}`}>{sub.overdue ? "Échu" : sub.trial ? "Essai" : "En cours"}</span>
                {user.phone && sub.due ? (
                  <a className={`${ui.btnGhost} ${ui.rowState}`} href={whatsapp(user.phone, reminder(nameOf(sub.plan), sub.due, sub.overdue))} target="_blank" rel="noopener noreferrer" aria-label={`Relancer ${user.name} sur WhatsApp`}>Relancer</a>
                ) : null}
                <Link className={ui.btnGhost} to="/utilisateurs/$id" params={{ id: String(user.id) }} aria-label={`Modifier l’abonnement de ${user.name}`}>Modifier</Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pages page={page} pages={pages} link={(next, look, label) => <Link className={look} to="/abonnements" search={{ ...filters, page: next }}>{label}</Link>} />
    </>
  );
}
