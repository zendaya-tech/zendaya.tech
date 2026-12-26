import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "../components/AuthPage";

export const Route = createFileRoute("/inscription")({
  head: () => ({ meta: [{ title: "Créer un compte · Compte Zendaya" }] }),
  validateSearch: (search: Record<string, unknown>): { parrain?: string } =>
    (/^[0-9a-f]{10}$/.test(String(search.parrain ?? "")) ? { parrain: String(search.parrain) } : {}),
  component: Inscription,
});

function Inscription() {
  return <AuthPage mode="sign-up" referral={Route.useSearch().parrain} />;
}
