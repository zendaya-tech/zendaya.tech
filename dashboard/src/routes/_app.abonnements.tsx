import * as ui from "../ui";
import { useState } from "react";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useAction, Wrong } from "../components/action";
import { buyPlan, getOffers, getPayments, type Offer, type Payment } from "../server/account";

export const Route = createFileRoute("/_app/abonnements")({
  component: Abonnements,
  loader: async () => {
    // Les paiements d'abord : un paiement confirmé à l'instant change l'offre en cours.
    const { open, payments } = await getPayments();
    return { offers: await getOffers(), open, payments };
  },
});

/** Tant que le paiement en ligne n'est pas ouvert, on s'abonne en nous écrivant. */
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

/** Choisir une durée, puis payer sur la page de CinetPay. */
function Buy({ offer }: { offer: Offer }) {
  const [months, setMonths] = useState(1);
  const { busy, error, run } = useAction();
  return (
    <div className="grid gap-2">
      <div className="flex gap-2.5">
        <label className="flex-1">
          <span className="sr-only">Durée pour {offer.name}</span>
          <select className={`${ui.input} min-h-10 w-full rounded-full text-[14px]`} value={months} onChange={(event) => setMonths(Number(event.target.value))}>
            {[1, 3, 6, 12].map((count) => (
              <option key={count} value={count}>{count} mois · {(offer.amount * count).toLocaleString("fr-FR")} F</option>
            ))}
          </select>
        </label>
        <button type="button" className={ui.btn} disabled={busy}
          onClick={async () => {
            const url = await run(() => buyPlan({ data: { plan: offer.slug, months } }));
            if (url) window.location.assign(url);
          }}>
          {offer.active ? "Prolonger" : "Payer"}
        </button>
      </div>
      <Wrong>{error}</Wrong>
    </div>
  );
}

const STATES: Record<Payment["status"], { label: string; look: string }> = {
  payee: { label: "Payé", look: ui.pillOk },
  attente: { label: "En attente", look: ui.pillWarn },
  refusee: { label: "Refusé", look: `${ui.badge} bg-z-danger/15 text-z-danger` },
};

function Abonnements() {
  const { offers, open, payments } = Route.useLoaderData();
  const { email } = getRouteApi("/_app").useLoaderData();
  const current = offers.find((offer) => offer.active);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Abonnements</p>
          <h1 className={ui.pageTitle}>Vos offres Zendaya.</h1>
        </div>
        <p className={ui.meta}>
          {current ? `Vous avez ${current.name}` : "Aucune offre active"}
        </p>
      </header>

      <p className={ui.notice}>
        <span aria-hidden="true">●</span>
        {open
          ? "Le paiement se fait par MTN ou Orange Money, sur la page sécurisée de CinetPay. Rien n’est prélevé automatiquement."
          : "Le paiement en ligne arrive. En attendant, on s’abonne avec nous sur WhatsApp."}
      </p>

      <section className="grid gap-4">
        {offers.map((abo) => (
          <article
            className="grid gap-5 rounded-[28px] bg-z-surface p-[clamp(20px,3vw,30px)]"
            key={abo.slug}
          >
            <header className="flex items-start gap-4">
              <span
                className={`${ui.tile} text-[13px] tracking-[-0.02em]`}
                style={abo.mark}
              >
                {abo.code}
              </span>

              <div className="grid min-w-0 flex-1 gap-1">
                <h2 className="m-0 text-[18px] font-[500] text-z-ink">{abo.name}</h2>
                {abo.summary ? (
                  <p className={ui.listText}>{abo.summary}</p>
                ) : null}
              </div>

              <span className={abo.active ? ui.pillOk : `${ui.pillWarn} max-md:hidden`}>
                {abo.active ? "Actif" : "Non souscrit"}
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

            <footer className="grid gap-3 border-t border-z-line pt-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
              <p className={ui.meta}>
                <strong className="text-[15px] font-[560] text-z-ink">{abo.price}</strong>
                {abo.due ? ` · ${abo.due}` : null}
              </p>
              {open && abo.amount > 0 ? <Buy key={abo.slug} offer={abo} /> : (
                <a
                  href={ecrire(
                    abo.active
                      ? `Bonjour, je voudrais modifier mon abonnement ${abo.name}, compte ${email}.`
                      : `Bonjour, je voudrais prendre l’abonnement ${abo.name} pour mon compte ${email}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={abo.active ? ui.btnGhost : ui.btn}
                >
                  {abo.active ? "Gérer" : "Souscrire"}
                </a>
              )}
            </footer>
          </article>
        ))}
      </section>

      {payments.length > 0 ? (
        <section className={ui.section} aria-labelledby="paiements">
          <h2 className={ui.sectionTitle} id="paiements">Vos paiements</h2>
          <ul className={ui.list}>
            {payments.map((payment) => (
              <li className={ui.listItem} key={payment.id}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{payment.name} · {payment.amount}</span>
                  <span className={ui.listText}>{payment.detail}</span>
                </span>
                <span className={STATES[payment.status].look}>{STATES[payment.status].label}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
