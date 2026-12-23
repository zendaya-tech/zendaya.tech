import * as ui from "../ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { getAudit, getClients, getMetrics, isDemo } from "../server/admin";

export const Route = createFileRoute("/")({
  component: Overview,
  loader: async () => ({
    metrics: await getMetrics(),
    clients: await getClients(),
    audit: await getAudit(),
    demo: await isDemo(),
  }),
});

function Overview() {
  const { metrics, clients, audit, demo } = Route.useLoaderData();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Console</p>
          <h1 className={ui.pageTitle}>Vue d’ensemble.</h1>
        </div>
        <Link className={ui.btn} to="/applications">
          Déclarer une application <span aria-hidden="true">→</span>
        </Link>
      </header>

      {demo && (
        <p className={ui.notice}>
          Données d’exemple : l’API n’est pas encore branchée. Les compteurs
          réels viendront de GET /admin/metrics.
        </p>
      )}

      <section className={ui.section} aria-labelledby="chiffres">
        <h2 className={ui.sectionTitle} id="chiffres">Chiffres</h2>
        <div className={ui.grid}>
          {metrics.map((metric) => (
            <div className={ui.card} key={metric.label}>
              <span className={ui.cardLabel}>{metric.label}</span>
              <strong className="text-[30px] tracking-[-0.04em]">{metric.value}</strong>
              <p>{metric.hint}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={ui.section} aria-labelledby="clients">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <h2 className={ui.sectionTitle} id="clients">Clients OAuth</h2>
          <Link to="/applications" className="text-[13.5px]">Tout gérer</Link>
        </div>
        <ul className={ui.list}>
          {clients.map((client) => (
            <li className={ui.listItem} key={client.id}>
              <span className={ui.listBody}>
                <strong>{client.name}</strong>
                <span className={ui.mono}>{client.clientId}</span>
              </span>
              <span className={ui.meta}>
                {client.scopes.join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className={ui.section} aria-labelledby="recent">
        <h2 className={ui.sectionTitle} id="recent">Activité récente</h2>
        <ul className={ui.list}>
          {audit.slice(0, 3).map((entry) => (
            <li className={ui.listItem} key={entry.id}>
              <span className={ui.listBody}>
                <strong>{entry.action}</strong>
                <span>{entry.actor}</span>
              </span>
              <span className={ui.meta}>{entry.at}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
