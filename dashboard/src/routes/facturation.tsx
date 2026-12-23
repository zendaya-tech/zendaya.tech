import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/facturation")({
  component: Facturation,
});

function Facturation() {
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Facturation</p>
          <h1 className={ui.pageTitle}>Abonnements et factures.</h1>
        </div>
      </header>

      <section className={ui.section}>
        <p className={ui.empty}>
          Rien à afficher pour l’instant. Cette page attend le modèle de
          facturation : offres, quotas et historique restent à définir.
        </p>
      </section>
    </>
  );
}
