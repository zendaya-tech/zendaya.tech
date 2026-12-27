import { createFileRoute, Link } from "@tanstack/react-router";
import { Columns, Table } from "../components/Columns";
import { Bar, Search } from "../components/Filters";
import { Pages } from "../components/Pages";
import { getKora, getKoraAccounts, getKoraDownloads, type KoraAccount, type KoraDownload } from "../server/kora";
import * as ui from "../ui";

type Vue = "telechargements";

export const Route = createFileRoute("/_app/kora")({
  component: Kora,
  validateSearch: (search): { vue?: Vue; q?: string; page?: number } => ({
    ...(search.vue === "telechargements" ? { vue: "telechargements" as const } : {}),
    ...(search.q ? { q: String(search.q) } : {}),
    ...(Number(search.page) > 0 ? { page: Math.trunc(Number(search.page)) } : {}),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps: { vue, q, page } }) => {
    const [summary, list] = await Promise.all([
      getKora(),
      vue ? getKoraDownloads({ data: { q, page } }).then((all) => ({ kind: "downloads" as const, ...all }))
        : getKoraAccounts({ data: { q, page } }).then((all) => ({ kind: "accounts" as const, ...all })),
    ]);
    return { summary, list };
  },
});

const tab = `${ui.btnGhost} [&.is-active]:bg-z-violet/12 [&.is-active]:text-z-violet`;

const Person = ({ user }: { user: { id: number; name: string; email: string } }) => (
  <>
    <span className={ui.listTitle}>{user.name}</span>
    <span className={ui.listText}><Link className={ui.link} to="/utilisateurs/$id" params={{ id: String(user.id) }}>{user.email}</Link></span>
  </>
);

const Accounts = ({ rows }: { rows: KoraAccount[] }) => rows.map((row) => (
  <li className={ui.listItem} key={row.user.id}>
    <span className={ui.listBody}>
      <Person user={row.user} />
      <span className={ui.listText}>{row.device} · vu le {row.seen}</span>
      <span className={ui.listText}>Relié à Kora depuis le {row.since}</span>
    </span>
    {row.devices > 0 ? <span className={ui.pillOk}>{row.devices > 1 ? `${row.devices} PC connectés` : "Connecté"}</span>
      : <span className={ui.pillWarn}>Déconnecté</span>}
  </li>
));

const Downloads = ({ rows }: { rows: KoraDownload[] }) => rows.map((row) => (
  <li className={ui.listItem} key={row.id}>
    <span className={ui.listBody}>
      {row.user ? <Person user={row.user} /> : <span className={ui.listTitle}>Visiteur sans compte connu</span>}
      <span className={ui.listText}>{row.about}</span>
    </span>
    <span className={ui.meta}>{row.date}</span>
  </li>
));

function Kora() {
  const { summary, list } = Route.useLoaderData();
  const { vue, q, page = 0 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { published } = summary;
  const cards = [
    { label: "Téléchargements suivis", value: summary.downloads, hint: `${summary.recent} ces trente derniers jours` },
    { label: "Fichiers téléchargés", value: published ? published.reduce((sum, one) => sum + one.count, 0) : "–", hint: published ? "Compte de GitHub, depuis toujours, mises à jour comprises" : "GitHub ne répond pas pour l’instant" },
    { label: "Comptes reliés", value: summary.accounts, hint: `${summary.connected} encore connecté${summary.connected > 1 ? "s" : ""}` },
    { label: "Actifs", value: summary.active, hint: "Comptes vus dans Kora depuis sept jours" },
  ];
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Kora</p>
          <h1 className={ui.pageTitle}>Qui utilise le navigateur.</h1>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4" aria-label="Chiffres">
        {cards.map((card) => (
          <div key={card.label} className={ui.card}>
            <span className={ui.cardLabel}>{card.label}</span>
            <strong className="text-[clamp(1.3rem,6.4vw,1.75rem)] leading-tight font-[500] tracking-[-0.02em] text-z-ink md:text-[30px]">{card.value}</strong>
            <span className={ui.meta}>{card.hint}</span>
          </div>
        ))}
      </section>

      <section className={ui.section} aria-labelledby="jours">
        <h2 className={ui.sectionTitle} id="jours">Trente jours</h2>
        <div className="grid gap-3 md:gap-4 lg:grid-cols-2">
          <Columns title="Téléchargements" now="aujourd’hui" points={summary.days.map((one) => ({ ...one, value: one.downloads }))} />
          <Columns title="Comptes reliés pour la première fois" now="aujourd’hui" points={summary.days.map((one) => ({ ...one, value: one.accounts }))} />
        </div>
        <Table head={["Jour", "Téléchargements", "Nouveaux comptes"]} rows={summary.days.map((one) => [one.name, one.downloads, one.accounts]).reverse()} />
        {published && published.length > 0 ? <Table head={["Version", "Fichiers téléchargés"]} rows={published.map((one) => [one.version, one.count])} /> : null}
      </section>

      <section className={ui.section} aria-label="Listes">
        <Bar>
          <Link to="/kora" search={{}} className={`${tab} ${vue ? "" : "is-active"}`} aria-current={vue ? undefined : "page"}>Comptes reliés</Link>
          <Link to="/kora" search={{ vue: "telechargements" }} className={`${tab} ${vue ? "is-active" : ""}`} aria-current={vue ? "page" : undefined}>Téléchargements</Link>
          <Search value={q} label={vue ? "Compte, version, pays ou site" : "Nom, e-mail ou PC"} onSearch={(wanted) => void navigate({ search: { vue, q: wanted } })} />
        </Bar>
        {vue ? <p className={`${ui.meta} m-0 px-1`}>Un visiteur n’a un nom que si son navigateur est resté connecté à son compte Zendaya. Un clic par personne et par jour, et rien si elle a demandé à ne pas être suivie.</p> : null}
        {list.rows.length === 0 ? <p className={ui.empty}>{q ? "Rien ne correspond." : vue ? "Aucun téléchargement suivi pour l’instant." : "Aucun compte relié pour l’instant."}</p> : (
          <ul className={ui.list}>{list.kind === "downloads" ? <Downloads rows={list.rows} /> : <Accounts rows={list.rows} />}</ul>
        )}
        <Pages page={page} pages={list.pages} link={(next, look, label) => <Link className={look} to="/kora" search={{ vue, q, page: next }}>{label}</Link>} />
      </section>
    </>
  );
}
