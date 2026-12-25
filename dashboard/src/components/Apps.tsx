import * as ui from "../ui";
import { revokeApp, type ConnectedApp } from "../server/account";
import { useAction, Wrong } from "./action";

export function Apps({ apps }: { apps: ConnectedApp[] }) {
  const { busy, error, run } = useAction();
  if (apps.length === 0)
    return <p className={ui.empty}>Aucune application externe n’a accès à votre compte.</p>;
  return (
    <>
      <ul className={ui.list}>
        {apps.map((app) => (
          <li className={ui.listItem} key={app.id}>
            <span data-tile className={ui.tile} style={app.mark}>{app.name.charAt(0)}</span>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{app.name}</span>
              <span className={ui.listText}>{app.scopes.join(", ")} · depuis le {app.connectedAt}</span>
            </span>
            <button
              type="button"
              className={ui.btnGhost}
              disabled={busy}
              aria-label={`Révoquer ${app.name}`}
              onClick={() => void run(() => revokeApp({ data: { id: app.id } }))}
            >
              Révoquer
            </button>
          </li>
        ))}
      </ul>
      <Wrong>{error}</Wrong>
    </>
  );
}
