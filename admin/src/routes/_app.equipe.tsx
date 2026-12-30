import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { can } from "../access";
import { useAction, Wrong } from "../components/action";
import { Field, text } from "../components/form";
import { Permissions } from "../components/Permissions";
import { States } from "../components/States";
import { getTeam, getUsers, removeRole, saveRole, type Operator, type PermissionInfo, type TeamRole, type User } from "../server/admin";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/equipe")({
  component: Equipe,
  loader: () => getTeam(),
});

function RoleEditor({ role, all, operator, close }: { role: TeamRole | null; all: PermissionInfo[]; operator: Operator; close: () => void }) {
  const { busy, error, run } = useAction();
  const [permissions, setPermissions] = useState(role?.permissions ?? []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = { id: role?.id ?? null, name: text(form, "name"), about: text(form, "about"), permissions };
    if (await run(async () => (await saveRole({ data }), true))) close();
  }
  return (
    <Dialog open onClose={close} transition className="relative z-40">
      <DialogBackdrop transition className={ui.veil} />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="grid min-h-full place-items-center p-3.5">
          <DialogPanel transition className={`${ui.dialog} max-w-[760px]`}>
            <form className="grid gap-6 p-5 sm:p-8" onSubmit={submit}>
              <DialogTitle className="m-0 text-[22px] font-[500]">{role ? `Rôle ${role.name}` : "Nouveau rôle"}</DialogTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nom" name="name" maxLength={40} defaultValue={role?.name} required />
                <Field label="En une phrase" name="about" maxLength={120} defaultValue={role?.about} />
              </div>
              <Permissions all={all} value={permissions} operator={operator} onChange={setPermissions} />
              <Wrong>{error}</Wrong>
              <div className="flex flex-wrap gap-3">
                <button className={ui.btn} disabled={busy || permissions.length === 0}>{role ? "Enregistrer" : "Créer le rôle"}</button>
                <button type="button" className={ui.btnGhost} onClick={close}>Annuler</button>
              </div>
            </form>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}

/** Chercher un compte, pour lui ouvrir la console. */
function Add() {
  const { busy, error, run } = useAction();
  const [found, setFound] = useState<User[] | null>(null);
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = text(new FormData(event.currentTarget), "q");
    if (q) setFound((await run(() => getUsers({ data: { q } })))?.users.slice(0, 6) ?? null);
  }
  return (
    <div className={`${ui.card} gap-4`}>
      <form role="search" className="flex flex-wrap items-end gap-3" onSubmit={search}>
        <div className="min-w-[220px] flex-1"><Field label="Ajouter une personne" name="q" type="search" maxLength={100} placeholder="Son nom ou son e-mail Zendaya" /></div>
        <button className={`${ui.btnGhost} min-h-[52px]`} disabled={busy}>Chercher</button>
      </form>
      <Wrong>{error}</Wrong>
      {found ? found.length === 0 ? <p className={ui.note} role="status">Personne à ce nom. Il faut d’abord un compte Zendaya.</p> : (
        <ul className="m-0 grid list-none gap-1 p-0">
          {found.map((user) => (
            <li key={user.id} className={`${ui.row} py-2`}>
              <span className={ui.listBody}><span className={ui.listTitle}>{user.name}</span><span className={ui.listText}>{user.email}</span></span>
              <Link className={ui.btnGhost} to="/utilisateurs/$id" params={{ id: String(user.id) }} hash="console" aria-label={`Donner un accès à ${user.name}`}>Donner un accès</Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Equipe() {
  const { permissions, roles, members } = Route.useLoaderData();
  const { operator } = getRouteApi("/_app").useLoaderData();
  const { busy, error, run } = useAction();
  // `null` : un nouveau rôle ; `undefined` : rien d'ouvert.
  const [open, setOpen] = useState<TeamRole | null | undefined>(undefined);
  const named = new Map(permissions.map((one) => [one.id, one.name]));

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Équipe</p>
          <h1 className={ui.pageTitle}>Qui peut faire quoi.</h1>
        </div>
        <button type="button" className={ui.btn} onClick={() => setOpen(null)}>Créer un rôle</button>
      </header>
      <Wrong>{error}</Wrong>

      <section className={ui.section} aria-labelledby="personnes">
        <h2 className={ui.sectionTitle} id="personnes">Personnes</h2>
        <ul className={ui.list}>
          {members.map((user) => (
            <li className={ui.listItem} key={user.id}>
              <span className={ui.listBody}>
                <span className={ui.listTitle}>{user.name}{user.id === operator.id ? " (vous)" : ""}</span>
                <span className={ui.listText}>{user.email}{user.permissions.length > 0 && !user.admin ? ` · en plus : ${user.permissions.map((id) => named.get(id) ?? id).join(", ")}` : ""}{user.two_factor ? "" : " · double authentification à activer"}</span>
              </span>
              <States user={{ ...user, subscription: null }} />
              <Link className={ui.btnGhost} to="/utilisateurs/$id" params={{ id: String(user.id) }} hash="console" aria-label={`Accès de ${user.name}`}>Accès</Link>
            </li>
          ))}
        </ul>
        <Add />
      </section>

      <section className={ui.section} aria-labelledby="roles">
        <h2 className={ui.sectionTitle} id="roles">Rôles</h2>
        {roles.length === 0 ? <p className={ui.empty}>Aucun rôle pour l’instant.</p> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {roles.map((role) => {
            const mayEdit = role.permissions.every((id) => can(operator, id));
            return (
              <article className={`${ui.card} content-between gap-4`} key={role.id}>
                <div className="grid gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="m-0 text-[17px] font-[540]">{role.name}</h3>
                    <span className={ui.meta}>{role.members === 0 ? "Personne" : `${role.members} personne${role.members > 1 ? "s" : ""}`}</span>
                  </div>
                  {role.about ? <p className={ui.note}>{role.about}</p> : null}
                  <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                    {role.permissions.map((id) => <li key={id} className={`${ui.badge} bg-z-surface-2 text-z-muted`}>{named.get(id) ?? id}</li>)}
                  </ul>
                </div>
                {mayEdit ? (
                  <div className="flex gap-2.5">
                    <button type="button" className={ui.btnGhost} aria-label={`Modifier le rôle ${role.name}`} onClick={() => setOpen(role)}>Modifier</button>
                    <button type="button" className={ui.btnGhost} disabled={busy} aria-label={`Supprimer le rôle ${role.name}`}
                      onClick={() => window.confirm(role.members > 0 ? `Supprimer le rôle ${role.name} ? ${role.members} personne${role.members > 1 ? "s" : ""} le perdra${role.members > 1 ? "ont" : ""} tout de suite.` : `Supprimer le rôle ${role.name} ?`) && void run(() => removeRole({ data: { id: role.id } }))}>
                      Supprimer
                    </button>
                  </div>
                ) : <p className={ui.meta}>Ce rôle a des permissions que vous n’avez pas.</p>}
              </article>
            );
          })}
        </div>
      </section>

      {open === undefined ? null : <RoleEditor role={open} all={permissions} operator={operator} close={() => setOpen(undefined)} />}
    </>
  );
}
