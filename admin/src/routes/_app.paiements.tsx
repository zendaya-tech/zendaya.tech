import * as ui from "../ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pages } from "../components/Pages";
import { getPayments, type Payment } from "../server/admin";

export const Route = createFileRoute("/_app/paiements")({
  component: Paiements,
  validateSearch: (search): { page?: number } => (Number(search.page) > 0 ? { page: Math.trunc(Number(search.page)) } : {}),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getPayments({ data: { page: deps.page ?? 0 } }),
});

const STATES: Record<Payment["status"], { label: string; look: string }> = {
  payee: { label: "Payé", look: ui.pillOk },
  attente: { label: "En attente", look: ui.pillWarn },
  refusee: { label: "Refusé", look: `${ui.badge} bg-z-danger/15 text-z-danger` },
};

function Paiements() {
  const { payments, total, pages } = Route.useLoaderData();
  const { page = 0 } = Route.useSearch();
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Paiements</p>
          <h1 className={ui.pageTitle}>Les abonnements payés en ligne.</h1>
        </div>
        <p className={ui.meta}>{total} paiement{total > 1 ? "s" : ""}</p>
      </header>

      {payments.length === 0 ? (
        <p className={ui.empty}>Aucun paiement en ligne pour l’instant.</p>
      ) : (
        <ul className={ui.list}>
          {payments.map((payment) => (
            <li className={ui.listItem} key={payment.id}>
              <span className={ui.listBody}>
                <span className={ui.listTitle}>{payment.amount} · {payment.name}</span>
                <span className={ui.listText}>
                  {payment.user ? (
                    <Link className={ui.link} to="/utilisateurs/$id" params={{ id: String(payment.user.id) }}>{payment.user.email}</Link>
                  ) : "Compte supprimé"}
                </span>
                <span className={ui.listText}>{payment.detail}</span>
              </span>
              <span className={STATES[payment.status].look}>{STATES[payment.status].label}</span>
            </li>
          ))}
        </ul>
      )}
      <Pages to="/paiements" page={page} pages={pages} />
    </>
  );
}
