import * as ui from "../ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, Choice, Export } from "../components/Filters";
import { Pages } from "../components/Pages";
import { METHODS, PROVIDERS } from "../access";
import { getPayments, type Payment } from "../server/admin";

export const Route = createFileRoute("/_app/paiements")({
  component: Paiements,
  validateSearch: (search): { status?: Payment["status"]; method?: string; provider?: string; page?: number } => ({
    ...(Object.hasOwn(STATES, String(search.status)) ? { status: search.status as Payment["status"] } : {}),
    ...(Object.hasOwn(METHODS, String(search.method)) ? { method: String(search.method) } : {}),
    ...(Object.hasOwn(PROVIDERS, String(search.provider)) ? { provider: String(search.provider) } : {}),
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
  const { page = 0, ...filters } = Route.useSearch();
  const navigate = Route.useNavigate();
  const filter = (change: Partial<typeof filters>) => void navigate({ search: { ...filters, ...change } });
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
        <Choice label="État" value={filters.status} all="Tous les paiements" options={Object.entries(STATES).map(([id, state]) => [id, state.label] as const)}
          onPick={(wanted) => filter({ status: wanted as Payment["status"] | undefined })} />
        <Choice label="Moyen de paiement" value={filters.method} all="Tous les moyens" options={Object.entries(METHODS)} onPick={(method) => filter({ method })} />
        <Choice label="Service" value={filters.provider} all="Tous les services" options={Object.entries(PROVIDERS)} onPick={(provider) => filter({ provider })} />
        <Export what="payments" filters={filters} />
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
                <span className={ui.listText}>{payment.method ? METHODS[payment.method] : "Mobile Money"}, par {PROVIDERS[payment.provider] ?? "CinetPay"}</span>
                <span className={ui.listText}>{payment.detail}</span>
              </span>
              {payment.test ? <span className={`${ui.pillWarn} ${ui.rowState}`}>Essai</span> : null}
              <span className={STATES[payment.status].look}>{STATES[payment.status].label}</span>
            </li>
          ))}
        </ul>
      )}
      <Pages page={page} pages={pages} link={(next, look, label) => <Link className={look} to="/paiements" search={{ ...filters, page: next }}>{label}</Link>} />
    </>
  );
}
