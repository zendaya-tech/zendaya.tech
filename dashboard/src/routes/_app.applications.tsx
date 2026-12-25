import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { getConnectedApps } from "../server/account";

export const Route = createFileRoute("/_app/applications")({
  component: Applications,
  loader: () => getConnectedApps(),
});

function Applications() {
  const apps = Route.useLoaderData();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Applications connectées</p>
          <h1 className={ui.pageTitle}>Qui accède à votre compte.</h1>
        </div>
      </header>

      <section className={ui.section}>
        <p className={`${ui.note} max-w-[62ch]`}>
          Ces applications se connectent à votre compte Zendaya. Révoquer
          l’accès les déconnecte immédiatement : elles vous redemanderont
          l’autorisation à la prochaine utilisation.
        </p>

        {apps.length === 0 ? (
          <p className={ui.empty}>Aucune application connectée.</p>
        ) : (
          <ul className={ui.list}>
            {apps.map((app) => (
              <li className={ui.listItem} key={app.id}>
                <span className={ui.tile} style={app.mark}>
                  {app.name.charAt(0)}
                </span>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{app.name}</span>
                  <span className={ui.listText}>
                    Accès : {app.scopes.join(", ")} · depuis le {app.connectedAt}
                  </span>
                </span>
                <button type="button" className={ui.btnGhost}>
                  Révoquer
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
