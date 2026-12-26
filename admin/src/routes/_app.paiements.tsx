import * as ui from "../ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, Choice, Export } from "../components/Filters";
import { Pages } from "../components/Pages";
import { getPayments, type Payment } from "../server/admin";

export const Route = createFileRoute("/_app/paiements")({
  component: Paiements,
  validateSearch: (search): { status?: Payment["status"]; page?: number } => ({
    ...(Object.hasOwn(STATES, String(search.status)) ? { status: search.status as Payment["status"] } : {}),
    ...(Number(search.page) > 0 ? { page: Math.trunc(Number(search.page)) } : {}),
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getPayments({ data: deps }),
});

const STATES: Record<Payment["status"], { label: string; look: string }> = {
  payee: { label: "Payé", look: ui.pillOk },
  attente: { label: "En attente", look: ui.pillWarn },
  refusee: { label: "Refusé", look: `${ui.badge} bg-z-danger/15 text-z-danger` },
};

function Paiements() {
  const { payments, total, pages } = Route.useLoaderData();
  const { page = 0, status } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Paiements</p>
          <h1 className={ui.pageTitle}>Les abonnements payés en ligne.</h1>
        </div>
        <p className={ui.meta}>{total} paiement{total > 1 ? "s" : ""}</p>
      </header>
      <Bar>
        <Choice label="État" value={status} all="Tous les paiements" options={Object.entries(STATES).map(([id, state]) => [id, state.label] as const)}
          onPick={(wanted) => void navigate({ search: wanted ? { status: wanted as Payment["status"] } : {} })} />
        <Export what="payments" filters={{ status }} />
      </Bar>

      {payments.length === 0 ? (
        <p className={ui.empty}>Aucun paiement ici.</p>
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
      <Pages page={page} pages={pages} link={(next, look, label) => <Link className={look} to="/paiements" search={{ status, page: next }}>{label}</Link>} />
    </>
  );
}
