import { Outlet, createFileRoute } from "@tanstack/react-router";
import { requireAccount } from "../server/account";
import { Shell } from "../components/Shell";

// Mise en page des pages du compte. Sans segment d'URL : /profil reste /profil.
// Les pages de connexion vivent en dehors, pour ne pas charger de compte
// ni afficher la coquille à quelqu'un qui n'est pas encore entré.
export const Route = createFileRoute("/_app")({
  loader: () => requireAccount(),
  component: AppLayout,
});

function AppLayout() {
  const account = Route.useLoaderData();
  return (
    <Shell account={account}>
      <Outlet />
    </Shell>
  );
}
