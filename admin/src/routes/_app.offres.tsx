import * as ui from "../ui";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { can } from "../access";
import { useAction, Wrong } from "../components/action";
import { Field, lines, Lines, text, Tick } from "../components/form";
import { getPlans, savePlan, type Plan } from "../server/admin";

// Créer ou modifier une offre reste à l'administrateur ; la comptabilité les lit.
export const Route = createFileRoute("/_app/offres")({
  component: Offres,
  loader: () => getPlans(),
});

function Editor({ plan, close }: { plan: Plan | null; close: () => void }) {
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = {
      isNew: plan === null,
      slug: plan?.slug ?? text(form, "slug"),
      code: text(form, "code"), name: text(form, "name"), summary: text(form, "summary"),
      summary_en: text(form, "summary_en"), benefits: lines(form, "benefits"), benefits_en: lines(form, "benefits_en"), featured: form.has("featured"), price: Number(text(form, "price")), world: Math.round(Number(text(form, "world")) * 100), ai_weekly: Number(text(form, "ai")) * 1000, retired: form.has("retired"),
    };
    if (await run(async () => (await savePlan({ data }), true))) close();
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom" name="name" defaultValue={plan?.name} required maxLength={60} autoFocus />
        <Field label="Prix par mois en Afrique, en FCFA" name="price" type="number" min={0} step={1} defaultValue={plan?.price} required />
        <Field label="Prix par mois à l’international, en euros" name="world" type="number" min={0} max={10000} step={0.01} defaultValue={plan ? plan.world / 100 : undefined}
          hint="Vide ou zéro : le même prix qu’en Afrique." />
        <Field label="Crédits d’IA de Kora par semaine" name="ai" type="number" min={0} max={1000000} step="any" defaultValue={plan ? plan.ai_weekly / 1000 : undefined} required
          hint="Un crédit : mille jetons, soit une question courte." />
        <Field label="Identifiant" name="slug" defaultValue={plan?.slug} readOnly={plan !== null} required
          pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" hint={plan ? undefined : "Ne se change plus ensuite."} />
        <Field label="Sigle, trois lettres au plus" name="code" defaultValue={plan?.code} required maxLength={3} />
      </div>
      <Field label="En une phrase" name="summary" defaultValue={plan?.summary} maxLength={200} />
      <Lines label="Avantages, un par ligne" name="benefits" defaultValue={plan?.benefits.join("\n")} required />
      <Field label="En une phrase, en anglais" name="summary_en" defaultValue={plan?.summary_en} maxLength={200} hint="Vide : le site montre le français." />
      <Lines label="Avantages en anglais, un par ligne" name="benefits_en" defaultValue={plan?.benefits_en.join("\n")} />
      <Tick name="featured" defaultChecked={plan?.featured}>Notre conseil : une seule offre porte cette étiquette</Tick>
      {plan ? <Tick name="retired" defaultChecked={plan.retired}>Retirée du catalogue : ses abonnés la gardent</Tick> : null}
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-3">
        <button className={ui.btn} disabled={busy}>{plan ? "Enregistrer" : "Créer l’offre"}</button>
        <button type="button" className={ui.btnGhost} onClick={close}>Annuler</button>
      </div>
    </form>
  );
}

function Offres() {
  const plans = Route.useLoaderData();
  const mayEdit = can(getRouteApi("/_app").useLoaderData().operator, "offres.gerer");
  const [editing, setEditing] = useState<string | null>(null);
  const close = () => setEditing(null);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Offres</p>
          <h1 className={ui.pageTitle}>Les abonnements Zendaya.</h1>
        </div>
        {mayEdit ? <button type="button" className={`${ui.btn} max-sm:w-full`} onClick={() => setEditing("+")}>Créer une offre</button> : null}
      </header>
      <p className={ui.notice}>
        Un changement ici se voit tout de suite dans le dashboard, et en cinq
        minutes au plus sur zendaya.tech. Le tarif se choisit d’après l’appareil de la personne.
      </p>

      {editing === "+" ? <Editor plan={null} close={close} /> : null}
      {plans.map((plan) => editing === plan.slug ? (
        <Editor key={plan.slug} plan={plan} close={close} />
      ) : (
        <article className={`${ui.card} grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4`} key={plan.slug}>
          <div className="grid gap-1.5">
            <h2 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3`}>
              {plan.name}
              {plan.featured ? <span className={ui.pillOk}>Notre conseil</span> : null}
              {plan.retired ? <span className={ui.pillWarn}>Retirée</span> : null}
            </h2>
            <p className={ui.note}>{plan.summary}</p>
            <span className={ui.listText}>
              {plan.price.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA / mois en Afrique, {(plan.world / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })} ailleurs · {(plan.ai_weekly / 1000).toLocaleString("fr-FR").replace(/\s/g, " ")} crédits d’IA par semaine · {plan.benefits.length} avantages · {plan.accounts} abonné{plan.accounts > 1 ? "s" : ""}
            </span>
          </div>
          {mayEdit ? <button type="button" className={`${ui.btnGhost} justify-self-start`} onClick={() => setEditing(plan.slug)} aria-label={`Modifier ${plan.name}`}>Modifier</button> : null}
        </article>
      ))}
    </>
  );
}
