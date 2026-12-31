import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { can } from "../access";
import { Columns, Table } from "../components/Columns";
import { Entries } from "../components/Entries";
import { getAudience, getAudit, getMetrics, getMonths, getOperator } from "../server/admin";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/")({
  component: Overview,
  loader: async () => {
    const operator = await getOperator();
    const figures = can(operator, "chiffres.voir");
    const [metrics, months, audience, audit] = await Promise.all([
      getMetrics(), figures ? getMonths() : null, figures ? getAudience() : null, can(operator, "journal.voir") ? getAudit({ data: {} }) : null,
    ]);
    return { metrics, months, audience, audit: audit?.slice(0, 5) ?? null };
  },
});

const many = (count: number, one: string, more: string) => `${count} ${count > 1 ? more : one}`;

function Seen({ title, rows, empty }: { title: string; rows: { name: string; views: number }[]; empty: string }) {
  return (
    <div className={`${ui.card} gap-3`}>
      <h3 className={`${ui.listTitle} m-0`}>{title}</h3>
      {rows.length === 0 ? <p className={ui.listText}>{empty}</p> : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {rows.map((row) => (
            <li key={row.name} className="flex justify-between gap-4 text-[14px] text-z-ink">
              <span className="min-w-0 [overflow-wrap:anywhere]">{row.name}</span><span className="tabular-nums text-z-muted">{row.views}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Overview() {
  const { metrics, months, audience, audit } = Route.useLoaderData();
  const { operator, inbox } = getRouteApi("/_app").useLoaderData();
  const cards = [
    { label: "Comptes", value: metrics.accounts, hint: `${metrics.new_accounts} en sept jours · ${many(metrics.suspended, "suspendu", "suspendus")}`, to: "/utilisateurs", needs: "comptes.voir" },
    { label: "Actifs", value: metrics.active, hint: "Comptes vus depuis 24 heures", to: "/utilisateurs", needs: "comptes.voir" },
    { label: "Abonnements", value: metrics.subscriptions, hint: `${metrics.overdue} en retard d’échéance`, to: "/offres", needs: "offres.voir" },
    { label: "Encaissé en ligne", value: `${metrics.revenue.toLocaleString("fr-FR")} F`, hint: "Ces trente derniers jours", to: "/paiements", needs: "paiements.voir" },
    { label: "Applications externes", value: metrics.clients, hint: "Déclarées et actives", to: "/applications", needs: "applications.gerer" },
    { label: "Boutique Kora", value: metrics.waiting, hint: "Applications à vérifier", to: "/boutique", needs: "kora.verifier" },
  ] as const;
  const waiting = [
    { count: inbox.tickets, text: many(inbox.tickets, "demande d’aide attend une réponse", "demandes d’aide attendent une réponse"), to: "/demandes", search: {} },
    { count: inbox.leads, text: many(inbox.leads, "projet reçu du site à rappeler", "projets reçus du site à rappeler"), to: "/demandes", search: { vue: "projets" as const } },
    { count: inbox.overdue, text: many(inbox.overdue, "abonnement a dépassé son échéance", "abonnements ont dépassé leur échéance"), to: "/utilisateurs", search: { state: "expires" as const } },
    { count: inbox.orders, text: many(inbox.orders, "commande de la boutique à rappeler", "commandes de la boutique à rappeler"), to: "/articles", search: {} },
    { count: inbox.resellers, text: many(inbox.resellers, "demande ou retrait de revendeur à traiter", "demandes ou retraits de revendeurs à traiter"), to: "/revendeurs", search: {} },
    { count: inbox.shop, text: many(inbox.shop, "application Kora à vérifier", "applications Kora à vérifier"), to: "/boutique", search: {} },
  ].filter((one) => one.count > 0);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Console</p>
          <h1 className={ui.pageTitle}>Vue d’ensemble.</h1>
        </div>
      </header>

      {waiting.length > 0 ? (
        <section className={ui.section} aria-labelledby="attente">
          <h2 className={ui.sectionTitle} id="attente">À traiter</h2>
          <ul className={ui.list}>
            {waiting.map((one) => (
              <li className={ui.listItem} key={one.text}>
                <span className={`${ui.listBody} ${ui.listTitle}`}>{one.text}</span>
                <Link className={ui.btnGhost} to={one.to} search={one.search}>Voir</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3" aria-label="Chiffres">
        {cards.filter((card) => can(operator, card.needs)).map((card) => (
          <Link key={card.label} to={card.to} className={`${ui.card} no-underline transition-colors hover:bg-z-surface-2`}>
            <span className={ui.cardLabel}>{card.label}</span>
            <strong className="text-[clamp(1.3rem,6.4vw,1.75rem)] leading-tight font-[500] tracking-[-0.02em] text-z-ink md:text-[30px]">{card.value}</strong>
            <span className={ui.meta}>{card.hint}</span>
          </Link>
        ))}
      </section>

      {months ? (
        <section className={ui.section} aria-labelledby="mois">
          <div className="flex flex-wrap items-baseline justify-between gap-2.5">
            <h2 className={ui.sectionTitle} id="mois">Douze mois</h2>
            <Link to="/statistiques" className={`${ui.link} text-[13.5px]`}>Toutes les statistiques</Link>
          </div>
          <div className="grid gap-3 md:gap-4 lg:grid-cols-3">
            <Columns title="Inscriptions" now="ce mois-ci" points={months.map((one) => ({ ...one, value: one.accounts }))} />
            <Columns title="Encaissé en ligne" now="ce mois-ci" unit=" F" points={months.map((one) => ({ ...one, value: one.revenue }))} />
            <Columns title="Abonnements perdus" now="ce mois-ci" points={months.map((one) => ({ ...one, value: one.lost }))} />
          </div>
          <p className={`${ui.meta} m-0 px-1`}>Perdu : arrivé à échéance ce mois-là et jamais repris. Les essais gratuits n’y sont pas.</p>
          <Table head={["Mois", "Inscriptions", "Encaissé (FCFA)", "Perdus"]} rows={months.map((one) => [one.name, one.accounts, one.revenue, one.lost]).reverse()} />
        </section>
      ) : null}

      {audience ? (
        <section className={ui.section} aria-labelledby="audience">
          <h2 className={ui.sectionTitle} id="audience">Visites de zendaya.tech, trente jours</h2>
          <Columns title="Visiteurs par jour" now="aujourd’hui" points={audience.days.map((one) => ({ ...one, value: one.visitors }))} />
          <div className="grid gap-3 md:grid-cols-2 md:gap-4">
            <Seen title="Pages les plus vues" rows={audience.pages} empty="Aucune visite pour l’instant." />
            <Seen title="D’où viennent les visites" rows={audience.sources} empty="Aucun lien suivi pour l’instant." />
          </div>
          <Table head={["Jour", "Visiteurs", "Pages vues"]} rows={audience.days.map((one) => [one.name, one.visitors, one.views]).reverse()} />
        </section>
      ) : null}

      {audit ? (
        <section className={ui.section} aria-labelledby="recent">
          <div className="flex flex-wrap items-baseline justify-between gap-2.5">
            <h2 className={ui.sectionTitle} id="recent">Activité récente</h2>
            <Link to="/journal" className={`${ui.link} text-[13.5px]`}>Tout le journal</Link>
          </div>
          <Entries entries={audit} />
        </section>
      ) : null}
    </>
  );
}
