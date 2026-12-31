import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "../components/AuthPage";
import { ChooseAccount } from "../components/ChooseAccount";
import { getOptions } from "../server/auth";
import { getOpened } from "../server/switch";

export const Route = createFileRoute("/connexion")({
  head: () => ({ meta: [{ title: "Connexion · Compte Zendaya" }] }),
  // « autre » : la personne ne veut aucun des comptes proposés.
  validateSearch: (search): { autre?: true } => (search.autre ? { autre: true } : {}),
  loader: async () => {
    const [{ mail }, opened] = await Promise.all([getOptions(), getOpened()]);
    return { mail, opened };
  },
  component: Connexion,
});

function Connexion() {
  const { mail, opened } = Route.useLoaderData();
  const { autre } = Route.useSearch();
  return opened.length > 0 && !autre ? <ChooseAccount opened={opened} /> : <AuthPage mode="sign-in" forgot={mail} />;
}
