import * as ui from "../ui";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { can, reminder, whatsapp } from "../access";
import { Access } from "../components/Access";
import { useAction, Wrong } from "../components/action";
import { Field, text } from "../components/form";
import { Gift } from "../components/Gift";
import { Select } from "../components/Select";
import { States } from "../components/States";
import { closeSessions, getOperator, getPlans, getTeam, getUser, resetAi, saveSubscription, stopSubscription, suspendUser } from "../server/admin";

export const Route = createFileRoute("/_app/utilisateurs_/$id")({
  component: Compte,
  loader: async ({ params }) => {
    const [user, operator] = await Promise.all([getUser({ data: { id: Number(params.id) } }), getOperator()]);
    const [plans, team] = await Promise.all([can(operator, "abonnements.gerer") ? getPlans() : [], can(operator, "equipe.gerer") ? getTeam() : null]);
    return { user, plans, team };
  },
});

function Compte() {
  const { user, plans, team } = Route.useLoaderData();
  const { operator: me } = getRouteApi("/_app").useLoaderData();
  const { busy, error, run } = useAction();
  // Son propre compte et celui du serveur ne se changent pas ici.
  const locked = user.owner || user.id === me.id;
  const sub = user.subscription;

  function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(() => saveSubscription({ data: { id: user.id, plan: text(form, "plan"), renews: text(form, "renews") } }));
  }

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}><Link className={ui.link} to="/utilisateurs">Comptes</Link></p>
          <h1 className={ui.pageTitle}>{user.name}</h1>
          <p className={ui.note}>{user.email}{user.phone ? ` · +${user.phone}` : ""} · compte n° {user.id}, créé le {user.createdAt}</p>
        </div>
        <States user={user} />
      </header>
      <Wrong>{error}</Wrong>

      <section className={ui.section} aria-labelledby="abonnement">
        <h2 className={ui.sectionTitle} id="abonnement">Abonnement</h2>
        <form key={`${sub?.plan} ${sub?.dueDay}`} className={`${ui.card} gap-5`} onSubmit={subscribe}>
          <p className={ui.note}>
            {sub ? `${sub.trial ? `Essai gratuit de ${sub.plan}` : sub.plan} depuis le ${sub.since}${sub.due ? `, échéance le ${sub.due}` : ", sans échéance"}${sub.seats > 1 ? `, ${sub.seats} places` : ""}.`
              : can(me, "abonnements.gerer") ? "Aucun abonnement. Enregistrez-le ici une fois le paiement reçu." : "Aucun abonnement."}
          </p>
          {sub?.due && user.phone ? (
            <a className={`${ui.btnGhost} justify-self-start`} href={whatsapp(user.phone, reminder(sub.plan, sub.due, sub.overdue))} target="_blank" rel="noopener noreferrer">Relancer sur WhatsApp</a>
          ) : null}
          {can(me, "abonnements.gerer") ? <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Offre" name="plan" defaultValue={sub?.plan} options={plans.filter((plan) => !plan.retired || plan.slug === sub?.plan).map((plan) => ({ value: plan.slug, name: plan.name }))} />
            <Field label="Prochaine échéance" name="renews" type="date" defaultValue={sub?.dueDay} />
          </div>
          <div className="flex gap-3">
            <button className={`${ui.btn} max-sm:flex-1 max-sm:px-4`} disabled={busy}>{sub ? "Mettre à jour" : "Enregistrer l’abonnement"}</button>
            {sub ? (
              <button type="button" className={ui.btnGhost} disabled={busy}
                onClick={() => window.confirm(`Arrêter l’abonnement de ${user.name} ?`) && void run(() => stopSubscription({ data: { id: user.id } }))}>
                Arrêter
              </button>
            ) : null}
          </div>
          </> : null}
        </form>
      </section>

      {can(me, "abonnements.gerer") ? (
        <section className={ui.section} aria-labelledby="offrir">
          <h2 className={ui.sectionTitle} id="offrir">Offrir un abonnement</h2>
          <Gift key={user.id} plans={plans} email={user.email} />
        </section>
      ) : null}

      <section className={ui.section} aria-labelledby="ia">
        <h2 className={ui.sectionTitle} id="ia">Intelligence artificielle</h2>
        <ul className={ui.list}>
          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{user.ai} % utilisés cette semaine</span>
              <span className={ui.listText}>Sa part revient à zéro chaque lundi.</span>
            </span>
            {user.ai > 0 && can(me, "ia.gerer") ? (
              <button type="button" className={ui.btnGhost} disabled={busy}
                onClick={() => window.confirm(`Remettre à zéro l’usage d’IA de ${user.name} ?`) && void run(() => resetAi({ data: { id: user.id } }))}>
                Remettre à zéro
              </button>
            ) : null}
          </li>
        </ul>
      </section>

      <section className={ui.section} aria-labelledby="acces">
        <h2 className={ui.sectionTitle} id="acces">Accès</h2>
        <ul className={ui.list}>
          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>Connexions</span>
              <span className={ui.listText}>
                {user.sessions} appareil{user.sessions > 1 ? "s" : ""} · double authentification {user.two_factor ? "activée" : "non activée"} · adresse {user.email_verified ? "vérifiée" : "non vérifiée"}
              </span>
            </span>
            {user.sessions === 0 || !can(me, "comptes.deconnecter") || (user.owner && user.id !== me.id) ? null : (
              <button type="button" className={ui.btnGhost} disabled={busy}
                onClick={() => window.confirm(`Déconnecter ${user.name} partout ?`) && void run(() => closeSessions({ data: { id: user.id } }))}>
                Déconnecter
              </button>
            )}
          </li>
          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>Applications externes</span>
              <span className={ui.listText}>
                {user.apps.length === 0 ? "Aucune" : user.apps.map((app) => `${app.name} (${app.since})`).join(", ")}
              </span>
            </span>
          </li>
          {locked || !can(me, "comptes.suspendre") ? null : (
            <li className={ui.listItem}>
              <span className={ui.listBody}>
                <span className={ui.listTitle}>Suspension</span>
                <span className={ui.listText}>
                  {user.suspended ? "Ne peut plus se connecter. Ses données sont gardées." : "Déconnecte tous ses appareils et bloque la connexion"}
                </span>
              </span>
              <button type="button" className={ui.btnGhost} disabled={busy}
                onClick={() => window.confirm(`${user.suspended ? "Rétablir" : "Suspendre"} le compte de ${user.name} ?`) && void run(() => suspendUser({ data: { id: user.id, suspended: !user.suspended } }))}>
                {user.suspended ? "Rétablir" : "Suspendre"}
              </button>
            </li>
          )}
        </ul>
      </section>

      {team ? (
        <section className={ui.section} aria-labelledby="console">
          <h2 className={`${ui.sectionTitle} scroll-mt-24`} id="console">Accès à la console</h2>
          {locked ? (
            <p className={`${ui.card} ${ui.note}`}>{user.owner ? "Ce compte est nommé sur le serveur : il a tous les droits, et ne se change pas ici." : "C’est votre compte : seule une autre personne peut changer votre accès."}</p>
          ) : <Access key={user.id} user={user} roles={team.roles} permissions={team.permissions} operator={me} />}
        </section>
      ) : null}
    </>
  );
}
