import { Disclosure, DisclosureButton, DisclosurePanel, Switch } from "@headlessui/react";
import { useState } from "react";
import { saveAccess, type Operator, type Permission, type PermissionInfo, type TeamRole, type User } from "../server/admin";
import * as ui from "../ui";
import { useAction, Wrong } from "./action";
import { Permissions } from "./Permissions";

/** Donner à une personne l'accès à la console : tout, des rôles, ou des permissions une par une. */
export function Access({ user, roles, permissions, operator }: { user: User; roles: TeamRole[]; permissions: PermissionInfo[]; operator: Operator }) {
  const { busy, error, run } = useAction();
  const [admin, setAdmin] = useState(user.admin);
  const [mine, setMine] = useState(user.roles.map(({ id }) => id));
  const [more, setMore] = useState(user.permissions);
  const [saved, setSaved] = useState(false);
  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setSaved(false); };
  const fromRoles: Permission[] = roles.filter(({ id }) => mine.includes(id)).flatMap((role) => role.permissions);
  const none = !admin && mine.length === 0 && more.length === 0;

  async function save() {
    if (admin && !user.admin && !window.confirm(`Donner tous les droits à ${user.name} ? Cette personne pourra tout changer dans la console.`)) return;
    if (none && !window.confirm(`Retirer à ${user.name} tout accès à la console ?`)) return;
    setSaved(await run(async () => (await saveAccess({ data: { id: user.id, admin, roles: admin ? [] : mine, permissions: admin ? [] : more } }), true)) ?? false);
  }

  return (
    <div className={`${ui.card} gap-6`}>
      {operator.rights === "tout" ? (
        <div className="flex items-center justify-between gap-5">
          <span className={ui.listBody}>
            <span className={ui.listTitle} id="tout">Administrateur</span>
            <span className={ui.listText}>Peut tout faire, y compris nommer d’autres administrateurs</span>
          </span>
          <Switch checked={admin} onChange={change(setAdmin)} aria-labelledby="tout"
            className="group inline-flex h-7 w-12 flex-none cursor-pointer items-center rounded-full border-0 bg-z-line-strong p-0 transition-colors data-checked:bg-z-cta">
            <span className="size-5 translate-x-1 rounded-full bg-white shadow transition-transform group-data-checked:translate-x-6" />
          </Switch>
        </div>
      ) : null}
      {admin ? null : (
        <>
          <fieldset className="m-0 grid gap-2.5 border-0 p-0">
            <legend className={`${ui.fieldLabel} mb-2.5 p-0`}>Rôles</legend>
            {roles.length === 0 ? <p className={ui.note}>Aucun rôle pour l’instant. Créez-en un dans Équipe et rôles.</p> : null}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {roles.map((role) => (
                <label key={role.id} className="flex cursor-pointer items-start gap-3 rounded-[18px] border border-z-line-strong p-3.5 transition-colors hover:bg-z-surface-2 has-checked:border-z-violet has-checked:bg-z-violet/8">
                  <input type="checkbox" className="mt-0.5 size-[18px] flex-none accent-z-cta" checked={mine.includes(role.id)}
                    onChange={(event) => change(setMine)(event.target.checked ? [...mine, role.id] : mine.filter((id) => id !== role.id))} />
                  <span className="grid min-w-0 gap-0.5"><span className={ui.listTitle}>{role.name}</span><span className="text-[13px] leading-snug text-z-muted">{role.about || `${role.permissions.length} permission${role.permissions.length > 1 ? "s" : ""}`}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <Disclosure defaultOpen={user.permissions.length > 0}>
            <DisclosureButton className={`${ui.btnGhost} group justify-self-start`}>
              Permissions en plus{more.length > 0 ? ` (${more.length})` : ""}
              <svg className="size-4 stroke-current transition-transform group-data-open:rotate-180" viewBox="0 0 16 16" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
            </DisclosureButton>
            <DisclosurePanel className="grid gap-4">
              <p className={ui.note}>Pour cette seule personne, en plus de ses rôles.</p>
              <Permissions all={permissions} value={more} given={fromRoles} operator={operator} onChange={change(setMore)} />
            </DisclosurePanel>
          </Disclosure>
        </>
      )}
      {!none && !user.two_factor ? <p className={ui.note}>{user.name} devra d’abord activer la double authentification dans son compte, sous Sécurité, pour entrer dans la console.</p> : null}
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={ui.btn} disabled={busy} onClick={() => void save()}>Enregistrer l’accès</button>
        {saved ? <span className={ui.pillOk} role="status">Enregistré</span> : null}
      </div>
    </div>
  );
}
