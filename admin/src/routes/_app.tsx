import { Outlet, createFileRoute } from "@tanstack/react-router";
import { Shell } from "../components/Shell";
import { getOperator } from "../server/admin";

// Toutes les pages de la console passent par ici. /connexion vit en dehors.
export const Route = createFileRoute("/_app")({
  loader: () => getOperator(),
  component: AppLayout,
});

function AppLayout() {
  return (
    <Shell operator={Route.useLoaderData()}>
      <Outlet />
    </Shell>
  );
}
