import * as ui from "../ui";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { can, reminder, ROLES, whatsapp } from "../access";
import { useAction, Wrong } from "../components/action";
import { Field, text } from "../components/form";
import { States } from "../components/States";
import { closeSessions, editUser, getOperator, getPlans, getUser, saveSubscription, stopSubscription, type Role } from "../server/admin";

export const Route = createFileRoute("/_app/utilisateurs_/$id")({
  component: Compte,
  loader: async ({ params }) => {
    const [user, operator] = await Promise.all([getUser({ data: { id: Number(params.id) } }), getOperator()]);
    return { user, plans: can(operator, "abonnements") ? await getPlans() : [] };
  },
});

function Compte() {
  const { user, plans } = Route.useLoaderData();
  const { operator: me } = getRouteApi("/_app").useLoaderData();
  const { busy, error, run } = useAction();
  // Son propre compte et celui du serveur ne se changent pas ici.
  const locked = user.owner || user.id === me.id || !can(me, null);
  const sub = user.subscription;

  function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(() => saveSubscription({ data: { id: user.id, plan: text(form, "plan"), renews: text(form, "renews") } }));
  }
  const change = (question: string, changes: { role?: Role; suspended?: boolean }) => {
    if (window.confirm(question)) void run(() => editUser({ data: { id: user.id, ...changes } }));
  };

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
              : can(me, "abonnements") ? "Aucun abonnement. Enregistrez-le ici une fois le paiement reçu." : "Aucun abonnement."}
          </p>
          {sub?.due && user.phone ? (
            <a className={`${ui.btnGhost} justify-self-start`} href={whatsapp(user.phone, reminder(sub.plan, sub.due, sub.overdue))} target="_blank" rel="noopener noreferrer">Relancer sur WhatsApp</a>
          ) : null}
          {can(me, "abonnements") ? <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={ui.field}>
              <span className={ui.fieldLabel}>Offre</span>
              <select name="plan" className={ui.input} defaultValue={sub?.plan}>
                {plans.filter((plan) => !plan.retired || plan.slug === sub?.plan).map((plan) => (
                  <option key={plan.slug} value={plan.slug}>{plan.name}</option>
                ))}
              </select>
            </label>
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
            {user.sessions === 0 || !can(me, "deconnexion") || (user.owner && user.id !== me.id) ? null : (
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
          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>Rôle dans l’équipe</span>
              <span className={ui.listText}>
                {user.owner ? "Nommé sur le serveur, dans ZENDAYA_ADMINS" : ROLES[user.role].about}
              </span>
            </span>
            {locked ? null : (
              <select className={`${ui.input} min-h-10! px-3 text-[14px]!`} aria-label={`Rôle de ${user.name}`} value={user.role} disabled={busy}
                onChange={(event) => {
                  const role = event.target.value as Role;
                  change(role === "member" ? `Retirer à ${user.name} l’accès à la console ?` : `Donner à ${user.name} le rôle ${ROLES[role].name} ?`, { role });
                }}>
                {Object.entries(ROLES).map(([id, role]) => <option key={id} value={id}>{role.name}</option>)}
              </select>
            )}
          </li>
          {locked ? null : (
            <li className={ui.listItem}>
              <span className={ui.listBody}>
                <span className={ui.listTitle}>Suspension</span>
                <span className={ui.listText}>
                  {user.suspended ? "Ne peut plus se connecter. Ses données sont gardées." : "Déconnecte tous ses appareils et bloque la connexion"}
                </span>
              </span>
              <button type="button" className={ui.btnGhost} disabled={busy}
                onClick={() => change(user.suspended ? `Rétablir le compte de ${user.name} ?` : `Suspendre le compte de ${user.name} ?`, { suspended: !user.suspended })}>
                {user.suspended ? "Rétablir" : "Suspendre"}
              </button>
            </li>
          )}
        </ul>
      </section>
    </>
  );
}
