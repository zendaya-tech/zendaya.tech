import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { getSubscriptions } from "../server/account";

export const Route = createFileRoute("/_app/abonnements")({
  component: Abonnements,
  loader: async () => ({
    subscriptions: await getSubscriptions(),
  }),
});

/** Le paiement en ligne n'existe pas encore : on s'abonne en nous écrivant. */
const ecrire = (message: string) =>
  `https://wa.me/237672005934?text=${encodeURIComponent(message)}`;

/** Coche des avantages. Décorative : la phrase à côté dit déjà tout. */
function Check() {
  return (
    <svg
      className="mt-[3px] size-[16px] flex-none stroke-z-ok"
      viewBox="0 0 20 20"
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 10.5 8 14.5 16 6" />
    </svg>
  );
}

function Abonnements() {
  const { subscriptions } = Route.useLoaderData();
  const actifs = subscriptions.filter((s) => s.status === "active").length;

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Abonnements</p>
          <h1 className={ui.pageTitle}>Vos offres Zendaya.</h1>
        </div>
        <p className={ui.meta}>
          {actifs === 0
            ? "Aucune offre active"
            : `${actifs} offre${actifs > 1 ? "s" : ""} active${actifs > 1 ? "s" : ""}`}
        </p>
      </header>

      <p className={ui.notice}>
        <span aria-hidden="true">●</span>
        Le paiement en ligne arrive. En attendant, on s’abonne avec nous sur
        WhatsApp.
      </p>

      <section className="grid gap-4">
        {subscriptions.map((abo) => (
          <article
            className="grid gap-5 rounded-[28px] bg-z-surface p-[clamp(20px,3vw,30px)]"
            key={abo.slug}
          >
            <header className="flex flex-wrap items-start gap-4">
              <span
                className={`${ui.tile} text-[13px] tracking-[-0.02em]`}
                style={abo.mark}
              >
                {abo.code}
              </span>

              <div className="grid min-w-0 flex-[999_1_240px] gap-1">
                <h2 className="m-0 text-[18px] font-[500] text-z-ink">{abo.name}</h2>
                {abo.summary ? (
                  <p className={ui.listText}>{abo.summary}</p>
                ) : null}
              </div>

              <span className={abo.status === "active" ? ui.pillOk : ui.pillWarn}>
                {abo.status === "active" ? "Actif" : "Non souscrit"}
              </span>
            </header>

            <ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2">
              {abo.benefits.map((avantage) => (
                <li
                  className="flex items-start gap-2.5 text-[14px] leading-relaxed text-z-muted"
                  key={avantage}
                >
                  <Check />
                  {avantage}
                </li>
              ))}
            </ul>

            <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-z-line pt-4">
              <p className={ui.meta}>
                {abo.price ?? "Tarif sur demande"}
                {abo.renewsOn ? ` · Renouvellement le ${abo.renewsOn}` : null}
              </p>
              <a
                href={ecrire(
                  abo.status === "active"
                    ? `Bonjour, je voudrais modifier mon abonnement ${abo.name}.`
                    : `Bonjour, je voudrais prendre l’abonnement ${abo.name}.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className={abo.status === "active" ? ui.btnGhost : ui.btn}
              >
                {abo.status === "active" ? "Gérer" : "Souscrire"}
              </a>
            </footer>
          </article>
        ))}
      </section>

      <section className={ui.section}>
        <h2 className={ui.sectionTitle}>Factures</h2>
        <p className={ui.empty}>
          Aucune facture pour l’instant. L’historique apparaîtra ici dès le
          premier paiement.
        </p>
      </section>
    </>
  );
}
