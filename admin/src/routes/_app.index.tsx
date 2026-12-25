import * as ui from "../ui";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { Entries } from "../components/Entries";
import { getAudit, getMetrics } from "../server/admin";

export const Route = createFileRoute("/_app/")({
  component: Overview,
  loader: async () => {
    const [metrics, audit] = await Promise.all([getMetrics(), getAudit({ data: {} })]);
    return { metrics, audit: audit.slice(0, 5) };
  },
});

function Overview() {
  const { metrics, audit } = Route.useLoaderData();
  const operator = getRouteApi("/_app").useLoaderData();
  const cards = [
    { label: "Comptes", value: metrics.accounts, hint: `${metrics.new_accounts} en sept jours · ${metrics.suspended} suspendu${metrics.suspended > 1 ? "s" : ""}`, to: "/utilisateurs" },
    { label: "Actifs", value: metrics.active, hint: "Comptes vus depuis 24 heures", to: "/utilisateurs" },
    { label: "Abonnements", value: metrics.subscriptions, hint: `${metrics.overdue} en retard d’échéance`, to: "/offres" },
    { label: "Encaissé en ligne", value: `${metrics.revenue.toLocaleString("fr-FR")} F`, hint: "Ces trente derniers jours", to: "/paiements" },
    { label: "Applications externes", value: metrics.clients, hint: "Déclarées et actives", to: "/applications" },
    { label: "Boutique Kora", value: metrics.waiting, hint: "Applications à vérifier", to: "/boutique" },
  ] as const;

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Console</p>
          <h1 className={ui.pageTitle}>Vue d’ensemble.</h1>
        </div>
      </header>

      {operator.twoFactor ? null : (
        <p className={`${ui.cardWarn} m-0 text-[14px] leading-relaxed text-z-ink`}>
          <span>
            Votre compte ouvre cette console avec un simple mot de passe.{" "}
            <a className={ui.link} href="https://dashboard.zendaya.tech/securite">Activez la double authentification</a>.
          </span>
        </p>
      )}

      <section className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3" aria-label="Chiffres">
        {cards.map((card) => (
          <Link key={card.label} to={card.to} className={`${ui.card} no-underline transition-colors hover:bg-z-surface-2`}>
            <span className={ui.cardLabel}>{card.label}</span>
            <strong className="text-[clamp(1.3rem,6.4vw,1.75rem)] leading-tight font-[500] tracking-[-0.02em] text-z-ink md:text-[30px]">{card.value}</strong>
            <span className={ui.meta}>{card.hint}</span>
          </Link>
        ))}
      </section>

      <section className={ui.section} aria-labelledby="recent">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <h2 className={ui.sectionTitle} id="recent">Activité récente</h2>
          <Link to="/journal" className={`${ui.link} text-[13.5px]`}>Tout le journal</Link>
        </div>
        <Entries entries={audit} />
      </section>
    </>
  );
}
