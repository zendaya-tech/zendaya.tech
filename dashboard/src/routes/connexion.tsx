import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "../components/AuthPage";

export const Route = createFileRoute("/connexion")({
  head: () => ({ meta: [{ title: "Connexion · Compte Zendaya" }] }),
  component: () => <AuthPage mode="sign-in" />,
});
