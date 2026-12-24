import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { getClients } from "../server/admin";

export const Route = createFileRoute("/applications")({
  component: Applications,
  loader: () => getClients(),
});

function Applications() {
  const clients = Route.useLoaderData();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Clients OAuth</p>
          <h1 className={ui.pageTitle}>Applications autorisées.</h1>
        </div>
        <button type="button" className={ui.btn}>
          Déclarer une application <span aria-hidden="true">→</span>
        </button>
      </header>

      <section className={ui.section}>
        <p className={`${ui.note} max-w-[64ch]`}>
          Chaque application qui se connecte au compte Zendaya est déclarée ici
          avec son identifiant, ses URL de retour et les droits qu’elle peut
          demander. Une URL de retour absente de cette liste est refusée par le
          serveur d’autorisation.
        </p>

        <ul className={ui.list}>
          {clients.map((client) => (
            <li className={`${ui.listItem} items-start`} key={client.id}>
              <span className={ui.listBody}>
                <strong>{client.name}</strong>
                <span className={ui.mono}>client_id : {client.clientId}</span>
                <span className={ui.mono}>
                  redirect : {client.redirectUris.join(", ")}
                </span>
                <span>Droits : {client.scopes.join(", ")}</span>
              </span>
              <button type="button" className={ui.btnGhost}>Modifier</button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
