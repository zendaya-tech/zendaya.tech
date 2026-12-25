import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { requireAccount } from "../server/account";
import type { ReactNode } from "react";

export const Route = createFileRoute("/_app/securite")({
  component: Securite,
  loader: () => requireAccount(),
});

function RowIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="size-[22px] flex-none stroke-z-soft"
      viewBox="0 0 20 20"
      fill="none"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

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
          Comment vous vous connectez
        </h2>
        <ul className={ui.list}>
          <li className={ui.listItem}>
            <RowIcon>
              <circle cx="6.4" cy="10" r="1" />
              <circle cx="10" cy="10" r="1" />
              <circle cx="13.6" cy="10" r="1" />
            </RowIcon>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>Mot de passe</span>
              <span className={ui.listText}>Dernière modification inconnue</span>
            </span>
            <button type="button" className={ui.btnGhost}>
              Changer
            </button>
          </li>

          <li className={ui.listItem}>
            <RowIcon>
              <path d="M10 2.6 16 5v4.6c0 3.7-2.4 6.6-6 7.8-3.6-1.2-6-4.1-6-7.8V5Z" />
              <path d="m7.6 10 1.7 1.7 3.1-3.4" />
            </RowIcon>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>Double authentification</span>
              <span className={ui.listText}>
                {account.twoFactor
                  ? "Activée par application d’authentification"
                  : "Non activée — fortement recommandée"}
              </span>
            </span>
            <span className={account.twoFactor ? ui.pillOk : ui.pillWarn}>
              {account.twoFactor ? "Activée" : "Non activée"}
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
