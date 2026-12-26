import * as ui from "../ui";
import { useState, type FormEvent } from "react";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import { UsageCard } from "../components/UsageCard";
import { amount, useT } from "../i18n";
import {
  buyPlan, getPayments, getReceipt, getReferral, getSubscription, getTeam, getUsage, inviteMember, leaveTeam, removeMember, startTrial,
  type Offer, type Payment, type Referral, type Subscription, type Team,
} from "../server/account";

export const Route = createFileRoute("/_app/abonnements")({
  component: Abonnements,
  loader: async () => {
    // Les paiements d'abord : un paiement confirmé à l'instant change l'offre en cours.
    const paid = await getPayments();
    const [subscription, usage, team, referral] = await Promise.all([getSubscription(), getUsage(), getTeam(), getReferral()]);
    return { ...paid, subscription, usage, team, referral };
  },
});

/** Tant que le paiement en ligne n'est pas ouvert, on s'abonne en nous écrivant. */
const ecrire = (message: string) =>
  `https://wa.me/237672005934?text=${encodeURIComponent(message)}`;

/** Coche des avantages. Décorative : la phrase à côté dit déjà tout. */
function Check() {
  return (
    <svg className="mt-[3px] size-[16px] flex-none stroke-z-ok" viewBox="0 0 20 20" fill="none" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10.5 8 14.5 16 6" />
    </svg>
  );
}

/** Une année se paie dix mois. */
const priceOf = (offer: Offer, months: number, seats: number) => offer.amount * seats * (months === 12 ? 10 : months);

/** Choisir une durée et un nombre de personnes, puis payer sur la page de CinetPay ou nous écrire. */
function Buy({ offer, open, seats: held }: { offer: Offer; open: boolean; seats: number }) {
  const t = useT();
  const { email } = getRouteApi("/_app").useLoaderData();
  const [months, setMonths] = useState(1);
  const [seats, setSeats] = useState(held);
  const { busy, error, run } = useAction();
  const people = Math.min(50, Math.max(1, Math.trunc(seats) || 1));
  const total = priceOf(offer, months, people);
  const look = `${ui.input} min-h-11 w-full text-[14.5px]`;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto] sm:items-end">
        <label className={ui.field}>
          <span className={ui.fieldLabel}>{t("Durée")}</span>
          <select className={look} value={months} onChange={(event) => setMonths(Number(event.target.value))}>
            {[1, 3, 6, 12].map((count) => <option key={count} value={count}>{t(count === 12 ? "12 mois, au prix de 10" : count === 1 ? "1 mois" : "{count} mois", { count })}</option>)}
          </select>
        </label>
        <label className={ui.field}>
          <span className={ui.fieldLabel}>{t("Personnes")}</span>
          <input className={look} type="number" min={1} max={50} value={seats} onChange={(event) => setSeats(event.target.valueAsNumber)} />
        </label>
        {open ? (
          <button type="button" className={`${ui.btn} min-h-11`} disabled={busy}
            onClick={async () => {
              const url = await run(() => buyPlan({ data: { plan: offer.slug, months, seats: people } }));
              if (url) window.location.assign(url);
            }}>
            {t(offer.active ? "Prolonger" : "Payer")} · {amount(total)}
          </button>
        ) : (
          <a className={`${ui.btn} min-h-11`} target="_blank" rel="noopener noreferrer"
            href={ecrire(`Bonjour, je voudrais ${offer.active ? "prolonger" : "prendre"} l’abonnement ${offer.name} pour ${months} mois et ${people} personne${people > 1 ? "s" : ""} (${amount(total)}), compte ${email}.`)}>
            {t(offer.active ? "Prolonger" : "Souscrire")} · {amount(total)}
          </a>
        )}
      </div>
      <Wrong>{error}</Wrong>
    </div>
  );
}

function Trial({ trial, offers }: { trial: NonNullable<Subscription["trial"]>; offers: Offer[] }) {
  const t = useT();
  const { busy, error, run } = useAction();
  const name = offers.find(({ slug }) => slug === trial.plan)?.name ?? trial.plan;
  return (
    <section className={`${ui.card} gap-4`}>
      <div className={ui.row}>
        <span className={ui.listBody}>
          <span className="text-[18px] font-[500]">{t("Essayez {name} pendant {days} jours", { name, days: trial.days })}</span>
          <span className={ui.listText}>{t("Gratuit, une seule fois, sans carte ni paiement. Rien ne se prolonge tout seul.")}</span>
        </span>
        <button type="button" className={ui.btn} disabled={busy} onClick={() => void run(() => startTrial())}>{t("Commencer l’essai")}</button>
      </div>
      <Wrong>{error}</Wrong>
    </section>
  );
}

function Copy({ text }: { text: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={ui.btnGhost} onClick={() => void navigator.clipboard.writeText(text).then(() => setDone(true))}>
      {t(done ? "Copié" : "Copier")}
    </button>
  );
}

/** Les personnes qui profitent de mon abonnement, chacune avec son compte. */
function Seats({ team }: { team: Team }) {
  const t = useT();
  const { busy, error, run } = useAction();
  const [link, setLink] = useState<string | null>(null);
  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = read(event, "email");
    const answer = await run(() => inviteMember({ data: { email } }));
    if (!answer) return;
    setLink(answer.url);
    form.reset();
  }
  return (
    <section className={ui.section} aria-labelledby="places">
      <h2 className={ui.sectionTitle} id="places">{t("Votre équipe : {used} places sur {count}", { used: team.members.length + 1, count: team.seats })}</h2>
      <div className={`${ui.card} gap-5`}>
        {team.members.map((one, index) => (
          <div className={ui.row} key={one.id}>
            <span className={ui.listBody}>
              <span className={`${ui.listTitle} [overflow-wrap:anywhere]`}>{one.name ?? one.email}</span>
              <span className={ui.listText}>
                {index + 1 >= team.seats ? t("Sans accès : votre abonnement compte moins de places") : one.joined ? one.email : t("Invitation envoyée")}
              </span>
            </span>
            <button type="button" className={ui.btnGhost} disabled={busy} aria-label={t("Retirer {name}", { name: one.email })}
              onClick={() => void run(() => removeMember({ data: { id: one.id } }))}>{t("Retirer")}</button>
          </div>
        ))}
        {team.members.length + 1 < team.seats ? (
          <form className={ui.form} onSubmit={invite}>
            <Field label={t("Adresse e-mail de la personne")} name="email" type="email" />
            <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Inviter")}</button>
          </form>
        ) : null}
        {link ? (
          <div className="grid gap-2" role="status">
            <p className={ui.note}>{t("Envoyez-lui aussi ce lien. Il ne sert qu’une fois.")}</p>
            <div className="flex flex-wrap items-center gap-3"><code className="min-w-0 flex-1 text-[13px] break-all">{link}</code><Copy text={link} /></div>
          </div>
        ) : null}
        <Wrong>{error}</Wrong>
      </div>
    </section>
  );
}

function Sponsor({ referral }: { referral: Referral }) {
  const t = useT();
  return (
    <section className={ui.section} aria-labelledby="parrainage">
      <h2 className={ui.sectionTitle} id="parrainage">{t("Parrainage")}</h2>
      <div className={`${ui.card} gap-4`}>
        <p className={ui.note}>{t("Partagez ce lien. Au premier abonnement payé par la personne, vous recevez chacun un mois offert.")}</p>
        <div className="flex flex-wrap items-center gap-3"><code className="min-w-0 flex-1 text-[13px] break-all">{referral.url}</code><Copy text={referral.url} /></div>
        <p className={ui.meta}>{t("{joined} inscriptions, {rewarded} mois gagnés", { joined: referral.joined, rewarded: referral.rewarded })}</p>
      </div>
    </section>
  );
}

const STATES: Record<Payment["status"], { label: string; look: string }> = {
  payee: { label: "Payé", look: ui.pillOk },
  attente: { label: "En attente", look: ui.pillWarn },
  refusee: { label: "Refusé", look: `${ui.badge} bg-z-danger/15 text-z-danger` },
};

function Payments({ payments }: { payments: Payment[] }) {
  const t = useT();
  const { busy, error, run } = useAction();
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
    <section className={ui.section} aria-labelledby="paiements">
      <h2 className={ui.sectionTitle} id="paiements">{t("Vos paiements")}</h2>
      <ul className={ui.list}>
        {payments.map((payment) => (
          <li className={ui.listItem} key={payment.id}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{payment.name} · {amount(payment.amount)}</span>
              <span className={ui.listText}>
                {payment.date} · {t(payment.months === 1 ? "1 mois" : "{count} mois", { count: payment.months })}{payment.seats > 1 ? ` · ${t("{count} personnes", { count: payment.seats })}` : ""} · {t("réf.")} {payment.id.slice(0, 8)}
              </span>
            </span>
            <span className={`${STATES[payment.status].look} ${ui.rowState}`}>{t(STATES[payment.status].label)}</span>
            {payment.status === "payee" ? (
              <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void download(payment.id)}>{t("Reçu")}</button>
            ) : null}
          </li>
        ))}
      </ul>
      <Wrong>{error}</Wrong>
    </section>
  );
}

function Abonnements() {
  const t = useT();
  const { open, payments, subscription, usage, team, referral } = Route.useLoaderData();
  const { offers, current, shared, trial } = subscription;
  const { busy, error, run } = useAction();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>{t("Abonnements")}</p>
          <h1 className={ui.pageTitle}>{t("Vos offres Zendaya.")}</h1>
        </div>
        <p className={ui.meta}>
          {current ? t(current.trial ? "Vous essayez {name}" : "Vous avez {name}", { name: current.name }) : t("Aucune offre active")}
        </p>
      </header>

      {shared ? (
        <div className={`${ui.card} gap-3`}>
          <div className={ui.row}>
            <span className={ui.listBody}>
              <span className={ui.listTitle}>{t("Vous profitez de {name}", { name: shared.name })}</span>
              <span className={ui.listText}>{t("Une place offerte par {name}", { name: shared.from })}</span>
            </span>
            <button type="button" className={ui.btnGhost} disabled={busy}
              onClick={() => window.confirm(t("Rendre cette place ?")) && void run(() => leaveTeam())}>{t("Rendre la place")}</button>
          </div>
          <Wrong>{error}</Wrong>
        </div>
      ) : null}
      {trial ? <Trial trial={trial} offers={offers} /> : null}
      <UsageCard usage={usage} upgrade={false} />

      <p className={ui.notice}>
        <span aria-hidden="true">●</span>
        {t(open ? "Le paiement se fait par MTN ou Orange Money, sur la page sécurisée de CinetPay. Rien n’est prélevé automatiquement."
          : "Le paiement en ligne arrive. En attendant, on s’abonne avec nous sur WhatsApp.")}
      </p>

      <section className="grid gap-4">
        {offers.map((abo) => (
          <article className="grid gap-5 rounded-[28px] bg-z-surface p-[clamp(20px,3vw,30px)]" key={abo.slug}>
            <header className="flex items-start gap-4">
              <span className={`${ui.tile} text-[13px] tracking-[-0.02em]`} style={abo.mark}>{abo.code}</span>
              <div className="grid min-w-0 flex-1 gap-1">
                <h2 className="m-0 text-[18px] font-[500] text-z-ink">{abo.name}</h2>
                {abo.summary ? <p className={ui.listText}>{t(abo.summary)}</p> : null}
              </div>
              {abo.active && current ? (
                <span className={current.overdue ? ui.pillWarn : ui.pillOk}>{t(current.overdue ? "Échue" : current.trial ? "Essai" : "Actif")}</span>
              ) : null}
            </header>

            <ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2">
              {abo.benefits.map((avantage) => (
                <li className="flex items-start gap-2.5 text-[14px] leading-relaxed text-z-muted" key={avantage}><Check />{t(avantage)}</li>
              ))}
            </ul>

            <footer className="grid gap-4 border-t border-z-line pt-4">
              <p className={ui.meta}>
                <strong className="text-[15px] font-[560] text-z-ink">{abo.amount === 0 ? t("Gratuit") : `${amount(abo.amount)} ${t("/ mois et par personne")}`}</strong>
                {abo.active && current?.due ? ` · ${t(current.overdue ? "Échéance dépassée depuis le {date}" : "Échéance le {date}", { date: current.due })}` : null}
              </p>
              {abo.amount > 0 ? <Buy offer={abo} open={open} seats={abo.active && current ? current.seats : 1} /> : null}
            </footer>
          </article>
        ))}
      </section>

      {team.seats > 1 || team.members.length > 0 ? <Seats team={team} /> : null}
      <Sponsor referral={referral} />
      {payments.length > 0 ? <Payments payments={payments} /> : null}
    </>
  );
}
