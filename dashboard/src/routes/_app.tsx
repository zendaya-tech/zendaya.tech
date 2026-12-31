import { Outlet, createFileRoute } from "@tanstack/react-router";
import { countNotices, getAccount } from "../server/account";
import { getOptions } from "../server/auth";
import { getOthers } from "../server/switch";
import { useDevice } from "../components/device";
import { Shell } from "../components/Shell";

// Mise en page des pages du compte. Sans segment d'URL : /profil reste /profil.
// Les pages de connexion vivent en dehors, pour ne pas charger de compte
// ni afficher la coquille à quelqu'un qui n'est pas encore entré.
export const Route = createFileRoute("/_app")({
  loader: async () => {
    const [account, fresh, { mail }, others] = await Promise.all([getAccount(), countNotices(), getOptions(), getOthers()]);
    return { ...account, fresh, mail, others };
  },
  component: AppLayout,
});

function AppLayout() {
  const { fresh, mail, others, ...account } = Route.useLoaderData();
  useDevice(account.email);
  return (
    <Shell account={account} fresh={fresh} mail={mail} others={others}>
      <Outlet />
    </Shell>
  );
}
