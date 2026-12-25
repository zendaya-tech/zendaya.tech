import * as ui from "../ui";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  requireAccount,
  getConnectedApps,
  getProducts,
  isDemo,
} from "../server/account";

export const Route = createFileRoute("/_app/")({
  component: Overview,
  loader: async () => ({
    account: await requireAccount(),
    products: await getProducts(),
    apps: await getConnectedApps(),
    demo: await isDemo(),
  }),
});

/** Raccourcis sous l'identité, comme sur un écran de compte. */
const raccourcis = [
  { to: "/securite", label: "Mot de passe" },
  { to: "/securite", label: "Appareils" },
  { to: "/applications", label: "Applications" },
  { to: "/abonnements", label: "Abonnements" },
  { to: "/profil", label: "Profil" },
] as const;

function Overview() {
  const { account, products, apps, demo } = Route.useLoaderData();
  const firstName = account.name.split(" ")[0];

  // Masqué pour la visite en cours seulement : sans API, il n'y a nulle
  // part où retenir que l'avertissement a été écarté.
  const [alerteMasquee, setAlerteMasquee] = useState(false);
  const alerte = !account.twoFactor && !alerteMasquee;

  return (
    <>
      <section className="grid justify-items-center gap-1 pt-8 pb-2 text-center">
        <Link
          to="/profil"
          className="relative mb-4 inline-grid no-underline"
          aria-label="Changer la photo de profil"
        >
          {account.avatarUrl ? (
            <img
              className={ui.avatarHero}
              src={account.avatarUrl}
              alt=""
              width={112}
              height={112}
            />
          ) : (
            <span
              className={`${ui.avatarHero} bg-z-surface-2 text-[34px] font-[640] text-z-violet`}
            >
              {account.initials}
            </span>
          )}
          <span className="absolute bottom-0.5 right-0.5 grid size-8 place-items-center rounded-full border-2 border-z-bg bg-z-surface text-z-muted shadow-[0_1px_4px_rgba(32,33,36,0.25)]">
            <svg
              width="15"
              height="15"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M13.4 3.4a1.9 1.9 0 0 1 2.7 2.7L7.5 14.7l-3.5.8.8-3.5Z" />
            </svg>
          </span>
        </Link>

        <h1 className="m-0 text-[clamp(1.8rem,3.4vw,2.4rem)] font-[400] tracking-[-0.01em] text-z-ink">
          Bonjour {firstName}
        </h1>
        <p className="m-0 text-[15px] text-z-muted">{account.email}</p>

        <nav
          className="mt-6 flex flex-wrap justify-center gap-2.5"
          aria-label="Raccourcis"
        >
          {raccourcis.map((item) => (
            <Link className={ui.chip} key={item.label} to={item.to}>
              {item.label}
            </Link>
          ))}
        </nav>
      </section>

      {demo ? (
        <p className={ui.notice}>
          <span aria-hidden="true">●</span>
          Votre compte et vos appareils sont réels. Les produits et les
          applications autorisées ci-dessous sont encore des données
          d’exemple : l’API ne les sert pas.
        </p>
      ) : null}

      {alerte ? (
        <div className={`${ui.cardWarn} gap-3`}>
          <div className="flex items-start gap-3.5">
            <span
              className="grid size-6 flex-none place-items-center rounded-full bg-z-warn text-[14px] font-[700] text-white"
              aria-hidden="true"
            >
              !
            </span>
            <div className="grid gap-1">
              <strong className="text-[16px] font-[560] text-z-ink">
                Votre compte n’est pas protégé par la double authentification
              </strong>
              <p className={ui.note}>
                Un mot de passe seul suffirait à ouvrir votre compte Zendaya et
                toutes les applications qui y sont liées.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              className={`${ui.btnGhost} border-transparent`}
              onClick={() => setAlerteMasquee(true)}
            >
              Ignorer
            </button>
            <Link className={ui.btn} to="/securite">
              Activer
            </Link>
          </div>
        </div>
      ) : null}

      <section className={ui.section} aria-labelledby="etat">
        <h2 className={ui.sectionTitle} id="etat">
          État du compte
        </h2>
        <ul className={ui.list}>
          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>Adresse e-mail</span>
              <span className={ui.listText}>
                {account.email} · identifiant de connexion unique
              </span>
            </span>
            <span className={account.emailVerified ? ui.pillOk : ui.pillWarn}>
              {account.emailVerified ? "Vérifiée" : "À vérifier"}
            </span>
          </li>

          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>Double authentification</span>
              <span className={ui.listText}>
                {account.twoFactor
                  ? "Second facteur exigé à chaque connexion"
                  : "Fortement recommandée"}
              </span>
            </span>
            <span className={account.twoFactor ? ui.pillOk : ui.pillWarn}>
              {account.twoFactor ? "Activée" : "Non activée"}
            </span>
            <Link className={ui.btnGhost} to="/securite">
              {account.twoFactor ? "Gérer" : "Activer"}
            </Link>
          </li>

          <li className={ui.listItem}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>Sessions ouvertes</span>
              <span className={ui.listText}>
                {account.sessions} appareil{account.sessions > 1 ? "s" : ""}{" "}
                connecté{account.sessions > 1 ? "s" : ""}
              </span>
            </span>
            <Link className={ui.btnGhost} to="/securite">
              Voir
            </Link>
          </li>
        </ul>
      </section>

      <section className={ui.section} aria-labelledby="produits">
        <h2 className={ui.sectionTitle} id="produits">
          Vos produits Zendaya
        </h2>
        <div className={ui.grid}>
          {products.map((product) => (
            <article className={ui.productCard} key={product.slug}>
              <span className={ui.productMark} style={product.mark}>
                {product.name.charAt(0)}
              </span>
              <h3 className={ui.productName}>{product.name}</h3>
              <p className={ui.productText}>{product.tagline}</p>
              <a
                className={`${ui.btnGhost} justify-self-start`}
                href={product.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ouvrir
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className={ui.section} aria-labelledby="apps">
        <div className="flex flex-wrap items-baseline justify-between gap-2.5">
          <h2 className={ui.sectionTitle} id="apps">
            Applications connectées
          </h2>
          <Link to="/applications" className={`${ui.link} text-[13.5px]`}>
            Tout gérer
          </Link>
        </div>
        <ul className={ui.list}>
          {apps.map((app) => (
            <li className={ui.listItem} key={app.id}>
              <span className={ui.tile} style={app.mark}>
                {app.name.charAt(0)}
              </span>
              <span className={ui.listBody}>
                <span className={ui.listTitle}>{app.name}</span>
                <span className={ui.listText}>
                  {app.scopes.join(", ")} · connectée le {app.connectedAt}
                </span>
              </span>
              <button type="button" className={ui.btnGhost}>
                Révoquer
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
