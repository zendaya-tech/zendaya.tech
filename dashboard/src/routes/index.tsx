import * as ui from "../ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  getAccount,
  getConnectedApps,
  getProducts,
  isDemo,
} from "../server/account";

export const Route = createFileRoute("/")({
  component: Overview,
  loader: async () => ({
    account: await getAccount(),
    products: await getProducts(),
    apps: await getConnectedApps(),
    demo: await isDemo(),
  }),
});

function Overview() {
  const { account, products, apps, demo } = Route.useLoaderData();
  const firstName = account.name.split(" ")[0];

  return (
    <>
      <header className={ui.head}>
        <div className="min-w-0">
          <p className={ui.eyebrow}>Compte Zendaya</p>
          <h1 className={ui.pageTitle}>Bonjour {firstName}.</h1>
        </div>
        <Link className={ui.btn} to="/profil">
          Gérer mon profil
          <span aria-hidden="true">→</span>
        </Link>
      </header>

      {demo && (
        <p className={ui.notice}>
          Données d’exemple : l’API n’est pas encore branchée. Définissez
          ZENDAYA_API_URL pour afficher le compte réel.
        </p>
      )}

      <section className={ui.section} aria-labelledby="etat">
        <h2 className={ui.sectionTitle} id="etat">
          État du compte
        </h2>
        <div className={ui.grid}>
          <div className={ui.card}>
            <span className={ui.cardLabel}>
              {account.emailVerified ? (
                <span className={ui.statusOk}>Adresse vérifiée</span>
              ) : (
                <span className={ui.statusWarn}>
                  Adresse à vérifier
                </span>
              )}
            </span>
            <strong>{account.email}</strong>
            <p>Identifiant de connexion unique</p>
          </div>

          <div className={account.twoFactor ? ui.card : ui.cardWarn}>
            <span className={ui.cardLabel}>Double authentification</span>
            <strong>{account.twoFactor ? "Activée" : "Non activée"}</strong>
            {!account.twoFactor && (
              <Link to="/securite" className="justify-self-start">
                Activer maintenant
              </Link>
            )}
          </div>

          <div className={ui.card}>
            <span className={ui.cardLabel}>Sessions ouvertes</span>
            <strong>
              {account.sessions} appareil{account.sessions > 1 ? "s" : ""}
            </strong>
            <Link to="/securite" className="justify-self-start">
              Voir et déconnecter
            </Link>
          </div>
        </div>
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
              <p>{product.tagline}</p>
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
        <div
          className="flex flex-wrap items-baseline justify-between gap-2.5"
        >
          <h2 className={ui.sectionTitle} id="apps">
            Applications connectées
          </h2>
          <Link to="/applications" className="text-[13.5px]">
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
                <strong>{app.name}</strong>
                <span>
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
