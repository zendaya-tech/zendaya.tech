import { Outlet, createFileRoute } from "@tanstack/react-router";
import { Shell } from "../components/Shell";
import { getInbox, getOperator } from "../server/admin";

// Toutes les pages de la console passent par ici. /connexion vit en dehors.
export const Route = createFileRoute("/_app")({
  loader: async () => {
    const operator = await getOperator();
    return { operator, inbox: await getInbox() };
  },
  component: AppLayout,
});

function AppLayout() {
  return (
    <Shell {...Route.useLoaderData()}>
      <Outlet />
    </Shell>
  );
}
