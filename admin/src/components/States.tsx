import { ROLES } from "../access";
import * as ui from "../ui";
import type { User } from "../server/admin";

export function States({ user }: { user: User }) {
  const { subscription: sub } = user;
  if (!user.suspended && user.role === "member" && !sub) return null;
  return (
    <span className={`${ui.rowState} flex flex-wrap gap-2`}>
      {user.suspended ? <span className={`${ui.badge} bg-z-danger/15 text-z-danger`}>Suspendu</span> : null}
      {user.role !== "member" ? <span className={`${ui.badge} bg-z-violet/15 text-z-violet`}>{ROLES[user.role].name}</span> : null}
      {sub ? (
        <span className={sub.overdue ? ui.pillWarn : ui.pillOk}>
          {sub.plan}{sub.trial ? " · essai" : ""}{sub.seats > 1 ? ` · ${sub.seats} places` : ""}{sub.overdue ? (sub.trial ? " terminé" : " · en retard") : ""}
        </span>
      ) : null}
    </span>
  );
}
