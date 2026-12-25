import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "../components/AuthPage";
import { getOptions } from "../server/auth";

export const Route = createFileRoute("/connexion")({
  head: () => ({ meta: [{ title: "Connexion · Compte Zendaya" }] }),
  loader: () => getOptions(),
  component: Connexion,
});

function Connexion() {
  const { mail } = Route.useLoaderData();
  return <AuthPage mode="sign-in" forgot={mail} />;
}
