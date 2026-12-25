import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { Apps } from "../components/Apps";
import { getConnectedApps } from "../server/account";

export const Route = createFileRoute("/_app/applications")({
  component: Applications,
  loader: () => getConnectedApps(),
});

function Applications() {
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Applications</p>
          <h1 className={ui.pageTitle}>Qui accède à votre compte.</h1>
        </div>
      </header>

      <section className={ui.section}>
        <p className={`${ui.note} max-w-[62ch]`}>
          Les applications où vous vous êtes connecté avec Zendaya. Révoquer
          l’accès les déconnecte immédiatement : elles vous redemanderont
          l’autorisation à la prochaine utilisation.
        </p>
        <Apps apps={Route.useLoaderData()} />
      </section>
    </>
  );
}
