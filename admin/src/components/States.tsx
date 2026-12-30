import * as ui from "../ui";
import type { User } from "../server/admin";

export function States({ user }: { user: User }) {
  const { subscription: sub } = user;
  if (!user.suspended && !user.admin && user.roles.length === 0 && user.permissions.length === 0 && !sub) return null;
  return (
    <span className={`${ui.rowState} flex flex-wrap gap-2`}>
      {user.suspended ? <span className={`${ui.badge} bg-z-danger/15 text-z-danger`}>Suspendu</span> : null}
      {(user.admin ? ["Administrateur"] : user.roles.length > 0 ? user.roles.map(({ name }) => name) : user.permissions.length > 0 ? ["Équipe"] : []).map((name) => (
        <span key={name} className={`${ui.badge} bg-z-violet/15 text-z-violet`}>{name}</span>
      ))}
      {sub ? (
        <span className={sub.overdue ? ui.pillWarn : ui.pillOk}>
          {sub.plan}{sub.trial ? " · essai" : ""}{sub.seats > 1 ? ` · ${sub.seats} places` : ""}{sub.overdue ? (sub.trial ? " terminé" : " · en retard") : ""}
        </span>
      ) : null}
    </span>
  );
}
