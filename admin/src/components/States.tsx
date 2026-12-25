import * as ui from "../ui";
import type { User } from "../server/admin";

export function States({ user }: { user: User }) {
  if (!user.suspended && !user.admin && !user.subscription) return null;
  return (
    <span className={`${ui.rowState} flex flex-wrap gap-2`}>
      {user.suspended ? <span className={`${ui.badge} bg-z-danger/15 text-z-danger`}>Suspendu</span> : null}
      {user.admin ? <span className={`${ui.badge} bg-z-violet/15 text-z-violet`}>Administrateur</span> : null}
      {user.subscription ? (
        <span className={user.subscription.overdue ? ui.pillWarn : ui.pillOk}>
          {user.subscription.plan}{user.subscription.overdue ? " · en retard" : ""}
        </span>
      ) : null}
    </span>
  );
}
