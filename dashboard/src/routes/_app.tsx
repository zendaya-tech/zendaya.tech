import { Outlet, createFileRoute } from "@tanstack/react-router";
import { countNotices, getAccount } from "../server/account";
import { getOptions } from "../server/auth";
import { Shell } from "../components/Shell";

// Mise en page des pages du compte. Sans segment d'URL : /profil reste /profil.
// Les pages de connexion vivent en dehors, pour ne pas charger de compte
// ni afficher la coquille à quelqu'un qui n'est pas encore entré.
export const Route = createFileRoute("/_app")({
  loader: async () => {
    const [account, fresh, { mail }] = await Promise.all([getAccount(), countNotices(), getOptions()]);
    return { ...account, fresh, mail };
  },
  component: AppLayout,
});

function AppLayout() {
  const { fresh, mail, ...account } = Route.useLoaderData();
  return (
    <Shell account={account} fresh={fresh} mail={mail}>
      <Outlet />
    </Shell>
  );
}
