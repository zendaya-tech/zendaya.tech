import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "../components/AuthPage";

export const Route = createFileRoute("/inscription")({
  head: () => ({ meta: [{ title: "Créer un compte · Compte Zendaya" }] }),
  component: () => <AuthPage mode="sign-up" />,
});
