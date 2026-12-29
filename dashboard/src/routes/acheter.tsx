import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { CART } from "../cart";
import { AuthFrame } from "../components/AuthFrame";
import { useT } from "../i18n";

export const Route = createFileRoute("/acheter")({
  head: () => ({ meta: [{ title: "Commander · Compte Zendaya" }, { name: "referrer", content: "no-referrer" }] }),
  component: Acheter,
});

/** zendaya.tech envoie ici, avec le panier après le « # » : il n'est envoyé à aucun serveur. Sans session, on se connecte d'abord. */
function Acheter() {
  const t = useT();
  useEffect(() => {
    const cart = new URLSearchParams(window.location.hash.slice(1)).get("panier");
    if (cart) sessionStorage.setItem(CART, cart);
    window.location.replace("/commande");
  }, []);
  return <AuthFrame title={t("Votre commande")} lead={t("Un instant…")}>{null}</AuthFrame>;
}
