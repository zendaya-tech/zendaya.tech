import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { can, METHODS } from "../access";
import { Columns, Table } from "../components/Columns";
import { Rhythm } from "../components/Rhythm";
import { Shares } from "../components/Shares";
import { getFigures, type Period, PERIODS } from "../server/figures";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/statistiques")({
  component: Statistics,
  validateSearch: (search): { jours?: Period } => {
    const wanted = PERIODS.find(([days]) => days === String(search.jours))?.[0];
    return wanted && wanted !== "30" ? { jours: wanted } : {};
  },
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getFigures({ data: { days: deps.jours ?? "30" } }),
});

const figure = (value: number) => value.toLocaleString("fr-FR").replace(/\s/g, " ");
const money = (value: number) => `${figure(value)} F`;
const many = (count: number, one: string, more: string) => `${figure(count)} ${count > 1 ? more : one}`;
const credits = (tokens: number) => many(Math.round(tokens / 1000), "crédit", "crédits");
const percent = (part: number, whole: number) => `${Math.round((part / Math.max(1, whole)) * 100)} %`;

/** Le chiffre de la période, et s'il monte. */
function Tile({ label, value, before, now, hint }: { label: string; value: string; before?: number; now?: number; hint?: string }) {
  const change = before && now !== undefined ? Math.round(((now - before) / before) * 100) : null;
  return (
    <div className={ui.card}>
      <span className={ui.cardLabel}>{label}</span>
      <strong className="text-[clamp(1.3rem,6.4vw,1.75rem)] leading-tight font-[500] tracking-[-0.02em] text-z-ink md:text-[30px]">{value}</strong>
      <span className={ui.meta}>{hint ?? (change === null ? "Rien à comparer sur la période d’avant" : change === 0 ? "Comme la période d’avant" : `${figure(Math.abs(change))} % de ${change > 0 ? "plus" : "moins"} que la période d’avant`)}</span>
    </div>
  );
}

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className={ui.section} aria-labelledby={id}>
      <h2 className={ui.sectionTitle} id={id}>{title}</h2>
      {children}
    </section>
  );
}
const pair = "grid gap-3 md:gap-4 lg:grid-cols-2 [&>*]:min-w-0";

function Statistics() {
  const { by, points, askers, before, methods, plans, dues, hours, since, models, top } = Route.useLoaderData();
  const { jours = "30" } = Route.useSearch();
  const { operator } = getRouteApi("/_app").useLoaderData();
  const sum = (name: "accounts" | "payments" | "revenue" | "shop" | "refused" | "requests" | "tokens" | "questions") => points.reduce((total, one) => total + one[name], 0);
  const during = `sur ${PERIODS.find(([days]) => days === jours)![1]}`;
  const chart = (title: string, name: Parameters<typeof sum>[0], unit = "") =>
    <Columns title={title} now={during} whole={sum(name)} unit={unit} points={points.map((one) => ({ ...one, value: one[name] }))} />;
  const income = sum("revenue") + sum("shop");
  const active = plans.reduce((total, one) => total + one.active, 0);
  const trials = plans.reduce((total, one) => total + one.trials, 0);
  const answers = models.reduce((total, one) => total + one.requests, 0);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Statistiques</p>
          <h1 className={ui.pageTitle}>Ce qui se passe, et quand.</h1>
        </div>
        <nav aria-label="Période" className="flex flex-wrap gap-1 rounded-full bg-z-surface p-1">
          {PERIODS.map(([days, name]) => (
            <Link key={days} to="/statistiques" search={days === "30" ? {} : { jours: days }} resetScroll={false} activeOptions={{ exact: true, includeSearch: true }}
              className={`inline-flex min-h-10 items-center rounded-full px-4 text-[14px] font-[520] no-underline transition-colors ${days === jours ? "bg-z-violet/12 text-z-violet" : "text-z-muted hover:bg-z-surface-2 hover:text-z-ink"}`}>
              {name}
            </Link>
          ))}
        </nav>
      </header>

      <section className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4" aria-label="En bref">
        <Tile label="Encaissé en ligne" value={money(income)} now={income} before={before.revenue} />
        <Tile label="Inscriptions" value={figure(sum("accounts"))} now={sum("accounts")} before={before.accounts} />
        <Tile label="Abonnés en ce moment" value={figure(active)} hint={trials > 0 ? `Et ${many(trials, "essai gratuit", "essais gratuits")}` : "Sans compter les essais gratuits"} />
        <Tile label="Questions à l’IA" value={figure(sum("requests"))} now={sum("requests")} before={before.requests} />
      </section>

      <Part id="paiements" title="Paiements">
        <div className={pair}>
          {chart("Abonnements payés en ligne", "revenue", " F")}
          {chart("Boutique payée en ligne", "shop", " F")}
          <Rhythm title="Quand les abonnements se paient" week={hours.payments} one="paiement" more="paiements" empty="Aucun abonnement payé sur cette période." />
          <Shares title="Moyens de paiement" empty="Aucun paiement sur cette période."
            rows={methods.map((one) => ({ name: METHODS[one.name] ?? (one.name || "Autre"), value: one.amount, told: `${money(one.amount)} · ${percent(one.amount, income)} · ${many(one.count, "paiement", "paiements")}` }))} />
        </div>
        {sum("refused") > 0 ? <p className={`${ui.meta} m-0 px-1`}>{many(sum("refused"), "paiement d’abonnement refusé ou annulé", "paiements d’abonnement refusés ou annulés")} {during}. Les paiements d’essai ne comptent jamais.</p> : null}
      </Part>

      <Part id="abonnements" title="Abonnements">
        <div className={pair}>
          <Shares title="Abonnés par offre, en ce moment" empty="Aucune offre pour l’instant."
            rows={plans.map((one) => ({ name: one.name, value: one.active, told: `${many(one.active, "abonné", "abonnés")}${one.trials > 0 ? `, ${many(one.trials, "essai", "essais")}` : ""} · ${money(one.amount)} ${during}` }))} />
          <Columns title="Échéances des trente prochains jours" now="à renouveler" whole={dues.reduce((total, one) => total + one.count, 0)} points={dues.map((one) => ({ ...one, value: one.count }))} />
        </div>
      </Part>

      <Part id="inscriptions" title="Inscriptions">
        <div className={pair}>
          {chart("Nouveaux comptes", "accounts")}
          <Rhythm title="Quand les gens s’inscrivent" week={hours.accounts} one="inscription" more="inscriptions" empty="Aucune inscription sur cette période." />
        </div>
      </Part>

      <Part id="ia" title="Intelligence artificielle">
        <div className={pair}>
          {chart("Réponses aux comptes Zendaya", "requests")}
          <Columns title="Crédits utilisés par les comptes" now={during} whole={Math.round(sum("tokens") / 1000)} points={points.map((one) => ({ ...one, value: Math.round(one.tokens / 1000) }))} />
          {chart("Questions posées sur zendaya.tech", "questions")}
          <Rhythm title="Quand l’IA sert" week={hours.ai} one="réponse" more="réponses" empty="Les heures commencent à se compter à la prochaine question."
            note={since ? `Les heures se comptent depuis le ${since}, comptes et site ensemble.` : undefined} />
          <Shares title="Modèles qui ont répondu" empty="Le modèle commence à se compter à la prochaine question."
            rows={models.map((one) => ({ name: one.name, value: one.requests, told: `${many(one.requests, "réponse", "réponses")} · ${percent(one.requests, answers)} · ${credits(one.tokens)}` }))} />
          {top ? (
            <Shares title="Comptes qui s’en servent le plus" empty="Aucun compte n’a utilisé l’IA sur cette période."
              rows={top.map((one) => ({ name: one.name, value: one.tokens, told: `${credits(one.tokens)} · ${many(one.requests, "réponse", "réponses")}` }))} />
          ) : null}
        </div>
        <p className={`${ui.meta} m-0 px-1`}>
          {many(askers, "compte a utilisé l’IA", "comptes ont utilisé l’IA")} {during}. Un crédit vaut mille jetons. Les questions elles-mêmes ne sont jamais gardées.
          {can(operator, "ia.gerer") ? <> <Link to="/ia" className={ui.link}>Régler l’IA</Link></> : null}
        </p>
      </Part>

      <Table head={[by === "mois" ? "Mois" : "Jour", "Abonnements (F)", "Boutique (F)", "Paiements", "Refusés", "Inscriptions", "Réponses de l’IA", "Crédits d’IA", "Questions du site"]}
        rows={points.map((one) => [one.name, one.revenue, one.shop, one.payments, one.refused, one.accounts, one.requests, Math.round(one.tokens / 1000), one.questions]).reverse()} />
    </>
  );
}
