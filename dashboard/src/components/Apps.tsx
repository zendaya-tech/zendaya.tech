import { useT } from "../i18n";
import * as ui from "../ui";
import { revokeApp, type ConnectedApp } from "../server/account";
import { iconOf } from "../products";
import { useAction, Wrong } from "./action";

export function Apps({ apps }: { apps: ConnectedApp[] }) {
  const t = useT();
  const { busy, error, run } = useAction();
  if (apps.length === 0)
    return <p className={ui.empty}>{t("Aucune application externe n’a accès à votre compte.")}</p>;
  return (
    <>
      <ul className={ui.list}>
        {apps.map((app) => (
          <li className={ui.listItem} key={app.id}>
            {app.logo || iconOf(app.id) ? <img data-tile className="size-10 flex-none rounded-[10px] object-contain" src={app.logo || iconOf(app.id)} alt="" width={40} height={40} />
              : <span data-tile className={ui.tile} style={app.mark}>{app.name.charAt(0)}</span>}
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{app.name}</span>
              <span className={ui.listText}>{app.scopes.map((one) => t(one)).join(", ")} · {t("depuis le {date}", { date: app.connectedAt })}</span>
            </span>
            <button
              type="button"
              className={ui.btnGhost}
              disabled={busy}
              aria-label={t("Révoquer {name}", { name: app.name })}
              onClick={() => void run(() => revokeApp({ data: { id: app.id } }))}
            >
              {t("Révoquer")}
            </button>
          </li>
        ))}
      </ul>
      <Wrong>{error}</Wrong>
    </>
  );
}
