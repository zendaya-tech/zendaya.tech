import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { getAccount } from "../server/account";

export const Route = createFileRoute("/securite")({
  component: Securite,
  loader: () => getAccount(),
});

function Securite() {
  const account = Route.useLoaderData();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Sécurité</p>
          <h1 className={ui.pageTitle}>Protéger votre compte.</h1>
        </div>
      </header>

      <section className={ui.section} aria-labelledby="facteurs">
        <h2 className={ui.sectionTitle} id="facteurs">
          Méthodes de connexion
        </h2>
        <ul className={ui.list}>
          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <strong>Mot de passe</strong>
              <span>Dernière modification inconnue</span>
            </span>
            <button type="button" className={ui.btnGhost}>
              Changer
            </button>
          </li>
          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <strong>Double authentification</strong>
              <span>
                {account.twoFactor
                  ? "Activée par application d’authentification"
                  : "Non activée — fortement recommandée"}
              </span>
            </span>
            <button type="button" className={ui.btnGhost}>
              {account.twoFactor ? "Gérer" : "Activer"}
            </button>
          </li>
        </ul>
      </section>

      <section className={ui.section} aria-labelledby="sessions">
        <h2 className={ui.sectionTitle} id="sessions">
          Sessions ouvertes ({account.sessions})
        </h2>
        <p className={ui.empty}>
          La liste des appareils viendra de GET /me/sessions.
        </p>
      </section>
    </>
  );
}
