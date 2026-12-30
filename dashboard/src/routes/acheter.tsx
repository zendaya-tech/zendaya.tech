import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { CART, CODE } from "../cart";
import { AuthFrame } from "../components/AuthFrame";
import { useT } from "../i18n";
import { PLAN } from "../plan";

export const Route = createFileRoute("/acheter")({
  head: () => ({ meta: [{ title: "Commander · Compte Zendaya" }, { name: "referrer", content: "no-referrer" }] }),
  component: Acheter,
});

/** zendaya.tech envoie ici, avec le panier ou l'offre après le « # » : rien n'est envoyé à aucun serveur. Sans session, on se connecte d'abord. */
function Acheter() {
  const t = useT();
  useEffect(() => {
    const asked = new URLSearchParams(window.location.hash.slice(1));
    const cart = asked.get("panier");
    if (asked.has("offre")) {
      sessionStorage.setItem(PLAN, asked.toString());
      return window.location.replace("/abonnements");
    }
    sessionStorage.removeItem(PLAN);
    if (cart) sessionStorage.setItem(CART, cart);
    sessionStorage.setItem(CODE, asked.get("revendeur") ?? "");
    window.location.replace("/commande");
  }, []);
  return <AuthFrame title={t("Votre commande")} lead={t("Un instant…")}>{null}</AuthFrame>;
}
