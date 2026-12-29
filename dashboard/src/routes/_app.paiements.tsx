import { createFileRoute, Link } from "@tanstack/react-router";
import { useAction, Wrong } from "../components/action";
import { amount, useT } from "../i18n";
import { euros } from "../zone";
import { METHODS } from "../methods";
import { getPayments, getReceipt, type Payment } from "../server/account";
import * as ui from "../ui";

/** Les FCFA et les euros ne s'additionnent pas. */
function totals(paid: { amount: number; euros: number | null }[]): string {
  const francs = paid.reduce((sum, one) => sum + (one.euros === null ? one.amount : 0), 0);
  const cents = paid.reduce((sum, one) => sum + (one.euros ?? 0), 0);
  return [francs > 0 ? amount(francs) : "", cents > 0 ? euros(cents) : ""].filter(Boolean).join(" + ");
}

export const Route = createFileRoute("/_app/paiements")({
  component: Paiements,
  loader: () => getPayments(),
});

const STATES: Record<Payment["status"], { label: string; look: string }> = {
  payee: { label: "Payé", look: ui.pillOk },
  attente: { label: "En attente", look: ui.pillWarn },
  refusee: { label: "Refusé", look: `${ui.badge} bg-z-danger/15 text-z-danger` },
};

function Paiements() {
  const t = useT();
  const { payments } = Route.useLoaderData();
  const { busy, error, run } = useAction();
  const paid = payments.filter((one) => one.status === "payee" && !one.test);

  async function download(id: string) {
    const pdf = await run(() => getReceipt({ data: { id } }));
    if (!pdf) return;
    const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(pdf), (one) => one.charCodeAt(0))], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `recu-zendaya-${id.slice(0, 8)}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>{t("Paiements")}</p>
          <h1 className={ui.pageTitle}>{t("Vos paiements.")}</h1>
        </div>
        {paid.length > 0 ? <p className={ui.meta}>{t("{total} payés en tout", { total: totals(paid) })}</p> : null}
      </header>

      {payments.some((one) => one.status === "attente") ? (
        <p className={ui.notice}><span aria-hidden="true">●</span>{t("Un paiement est en attente. Validez-le sur votre téléphone : cette page se met à jour quand vous la rouvrez.")}</p>
      ) : null}

      {payments.length === 0 ? (
        <div className={`${ui.empty} grid justify-items-center gap-4`}>
          <span>{t("Vous n’avez encore rien payé.")}</span>
          <Link className={ui.btn} to="/abonnements">{t("Voir les offres")}</Link>
        </div>
      ) : (
        <ul className={ui.list}>
          {payments.map((payment) => (
            <li className={ui.listItem} key={payment.id}>
              <span className={ui.listBody}>
                <span className={ui.listTitle}>{payment.name} · {payment.euros === null ? amount(payment.amount) : euros(payment.euros)}</span>
                <span className={ui.listText}>
                  {payment.date} · {t(payment.months === 1 ? "1 mois" : "{count} mois", { count: payment.months })}{payment.seats > 1 ? ` · ${t("{count} personnes", { count: payment.seats })}` : ""}
                </span>
                <span className={ui.listText}>{payment.method ? t(METHODS[payment.method].name) : "Mobile Money"} · {t("réf.")} {payment.id.slice(0, 8)}</span>
              </span>
              <span className={`${STATES[payment.status].look} ${ui.rowState}`}>{t(payment.test ? "Essai" : STATES[payment.status].label)}</span>
              {payment.status === "payee" ? (
                <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void download(payment.id)}>{t("Reçu")}</button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <Wrong>{error}</Wrong>
    </>
  );
}
