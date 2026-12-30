import * as ui from "../ui";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import { Done, localPhone, PayMethods, PayPhone, Waiting } from "../components/Pay";
import { Select } from "../components/Select";
import { UsageCard } from "../components/UsageCard";
import { useT } from "../i18n";
import { METHODS } from "../methods";
import { DURATIONS, takeChoice, type Choice } from "../plan";
import { felines, iconOf } from "../products";
import { priceIn, useZone, type Zone } from "../zone";
import {
  buyPlan, getPayments, getPayState, getReferral, getSubscription, getTeam, getUsage, inviteMember, leaveTeam, removeMember, startTrial,
  type Offer, type OpenMethod, type Referral, type Subscription, type Team,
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
const share = (months: number, seats: number) => seats * (months === 12 ? 10 : months);

/** Choisir une durée, un moyen de paiement, puis payer ici avec son téléphone ; la carte s'ouvre sur la page du service. */
function Buy({ offer, methods, months: wanted, seats: held, zone, onClose }: { offer: Offer; methods: OpenMethod[]; months: number; seats: number; zone: Zone; onClose: () => void }) {
  const t = useT();
  const { email, phone: known } = getRouteApi("/_app").useLoaderData();
  const [months, setMonths] = useState(wanted);
  const [seats, setSeats] = useState(held);
  // La plupart des gens paient pour eux seuls : les places en plus se demandent.
  const [shared, setShared] = useState(held > 1);
  const [method, setMethod] = useState(methods[0]?.id);
  const [phone, setPhone] = useState(localPhone(known));
  const [asked, setAsked] = useState<{ id: string; ussd: string } | null>(null);
  const [paid, setPaid] = useState(false);
  const { busy, error, run } = useAction();
  const picked = methods.find(({ id }) => id === method);
  const people = Math.min(50, Math.max(1, Math.trunc(seats) || 1));
  const total = priceIn(zone, offer, share(months, people), methods.length > 0 && !picked?.euros);

  if (paid) return (
    <Done title={t("{name} est à vous", { name: offer.name })}>
      <p className={ui.note}>{t("Votre paiement est confirmé. Le reçu vous attend dans Paiements.")}</p>
      <button type="button" className={`${ui.btn} min-h-13 w-full`} onClick={onClose}>{t("Terminer")}</button>
    </Done>
  );
  if (asked && method) return (
    <Waiting phone={phone} method={method} ussd={asked.ussd} total={total} check={() => getPayState({ data: { id: asked.id } })}
      onPaid={() => void run(async () => setPaid(true))} onBack={() => setAsked(null)} />
  );
  return (
    <form className="grid gap-5" onSubmit={async (event) => {
      event.preventDefault();
      const made = await run(() => buyPlan({ data: { plan: offer.slug, months, seats: people, method, zone, ...(picked?.direct ? { phone } : {}) } }));
      if (made?.url) window.location.assign(made.url);
      else if (made) setAsked({ id: made.payment, ussd: made.ussd });
    }}>
      <div className={shared ? "grid grid-cols-[minmax(0,1fr)_76px] gap-3 sm:grid-cols-[minmax(0,1fr)_110px]" : "grid"}>
        <Select label={t("Durée")} value={String(months)} onPick={(value) => setMonths(Number(value))}
          options={DURATIONS.map((count) => ({ value: String(count), name: t(count === 12 ? "12 mois, au prix de 10" : count === 1 ? "1 mois" : "{count} mois", { count }) }))} />
        {shared ? (
          <label className={ui.field}>
            <span className={ui.fieldLabel}>{t("Personnes")}</span>
            <input className={`${ui.input} w-full max-sm:px-2.5`} type="number" min={1} max={50} value={seats} autoFocus={held === 1} onChange={(event) => setSeats(event.target.valueAsNumber)} />
          </label>
        ) : null}
      </div>
      {shared ? <p className={ui.note}>{t("Chaque personne garde son propre compte. Vous l’invitez par e-mail après le paiement.")}</p>
        : <button type="button" className={`${ui.btnText} -mt-3 justify-self-start`} onClick={() => { setShared(true); setSeats(2); }}>{t("Ajouter des personnes")}</button>}
      {methods.length > 0 ? <PayMethods methods={methods} value={method} name={`moyen-${offer.slug}`} onPick={setMethod} /> : null}
      {picked?.direct ? <PayPhone value={phone} onChange={setPhone} /> : null}
      <p className="m-0 flex items-baseline justify-between gap-3 border-t border-z-line pt-4 text-z-ink"><span>{t("Total")}</span><strong className="text-[24px] font-[560]">{total}</strong></p>
      <Wrong>{error}</Wrong>
      {methods.length > 0 ? (
        <button className={`${ui.btn} min-h-13 w-full text-[15.5px]`} disabled={busy}>{busy ? t("Un instant…") : `${t(offer.active ? "Prolonger" : "Payer")} · ${total}`}</button>
      ) : (
        <a className={`${ui.btn} min-h-13 w-full text-[15.5px]`} target="_blank" rel="noopener noreferrer"
          href={ecrire(`Bonjour, je voudrais ${offer.active ? "prolonger" : "prendre"} l’abonnement ${offer.name} pour ${months} mois et ${people} personne${people > 1 ? "s" : ""} (${total}), compte ${email}.`)}>
          {t("Continuer sur WhatsApp")}
        </a>
      )}
      <p className={ui.note}>{t(methods.length === 0 ? "Le paiement en ligne arrive. En attendant, l’équipe ouvre votre abonnement avec vous."
        : picked?.direct ? "Vous validez sur votre téléphone. Rien n’est prélevé automatiquement." : "Vous payez sur une page sécurisée. Rien n’est prélevé automatiquement.")}</p>
    </form>
  );
}

/** Le félin de l'offre, ou son sigle. */
function Mark({ offer }: { offer: Offer }) {
  const feline = felines[offer.slug];
  return feline ? <img className="size-14 flex-none rounded-[18px]" style={{ background: feline.back }} src={feline.icon} alt="" width={56} height={56} />
    : <span className={`${ui.tile} text-[13px] tracking-[-0.02em]`} style={offer.mark}>{offer.code}</span>;
}

/** La fenêtre de paiement. Échap, la croix ou un clic sur le fond la ferment. */
function PayDialog({ offer, choice, methods, zone, onClose }: { offer: Offer; choice: Choice; methods: OpenMethod[]; zone: Zone; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog open onClose={onClose} transition className="relative z-40">
      <DialogBackdrop transition className={ui.veil} />
      <div className="fixed inset-0 overflow-y-auto">
        <div className="grid min-h-full place-items-center p-3.5">
          <DialogPanel transition className={`${ui.dialog} max-w-[480px]`}>
            <div className="grid gap-6 p-5 sm:p-7">
              <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4">
                <Mark offer={offer} />
                <span className="grid gap-0.5">
                  <DialogTitle className="m-0 text-[20px] font-[560]">{offer.name}</DialogTitle>
                  <span className={ui.listText}>{priceIn(zone, offer)} {t("/ mois et par personne")}</span>
                </span>
                <button type="button" className={`${ui.iconBtn} -mr-2 self-start`} aria-label={t("Fermer")} onClick={onClose}>
                  <svg className="size-5 stroke-current" viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </header>
              <Buy offer={offer} methods={methods} months={choice.months} seats={choice.seats} zone={zone} onClose={onClose} />
            </div>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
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

function Abonnements() {
  const t = useT();
  const { methods, payments, subscription, usage, team, referral } = Route.useLoaderData();
  const { offers, current, shared, trial } = subscription;
  const { busy, error, run } = useAction();
  const zone = useZone();
  const [choice, setChoice] = useState<Choice | null>(null);
  // Une offre choisie sur le site : la fenêtre s'ouvre tout de suite.
  useEffect(() => {
    const asked = takeChoice();
    if (asked) setChoice(asked);
  }, []);
  const chosen = offers.find(({ slug, amount }) => slug === choice?.slug && amount > 0);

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
        <span>
          {methods.length > 0 ? t("Vous payez par {methods}. Rien n’est prélevé automatiquement.", { methods: methods.map(({ id }) => t(METHODS[id].name)).join(", ") })
            : t("Le paiement en ligne arrive. En attendant, on s’abonne avec nous sur WhatsApp.")}
          {payments.length > 0 ? <>{" "}<Link className={ui.link} to="/paiements">{t("Voir mes paiements")}</Link></> : null}
        </span>
      </p>

      <section className="grid gap-4">
        {offers.map((abo) => (
          <article className="grid gap-5 rounded-[28px] bg-z-surface p-[clamp(20px,3vw,30px)]" key={abo.slug}>
            <header className="flex items-start gap-4">
              <Mark offer={abo} />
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
                <li className="flex items-start gap-2.5 text-[14px] leading-relaxed text-z-muted" key={avantage}>{iconOf(avantage) ? <img className="mt-px size-5 flex-none rounded-[5px] object-contain" src={iconOf(avantage)} alt="" width={20} height={20} /> : <Check />}{t(avantage)}</li>
              ))}
            </ul>

            <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-z-line pt-4">
              <p className={ui.meta}>
                <strong className="text-[15px] font-[560] text-z-ink">{abo.amount === 0 ? t("Gratuit") : zone ? `${priceIn(zone, abo)} ${t("/ mois et par personne")}` : "\u00a0"}</strong>
                {abo.active && current?.due ? ` · ${t(current.overdue ? "Échéance dépassée depuis le {date}" : "Échéance le {date}", { date: current.due })}` : null}
              </p>
              {abo.amount > 0 ? (
                <button type="button" className={`${ui.btn} min-h-11`} disabled={!zone} aria-haspopup="dialog" aria-label={`${t(abo.active ? "Prolonger" : "Choisir")} ${abo.name}`}
                  onClick={() => setChoice({ slug: abo.slug, months: 1, seats: abo.active && current ? current.seats : 1 })}>{t(abo.active ? "Prolonger" : "Choisir")}</button>
              ) : null}
            </footer>
          </article>
        ))}
      </section>

      {chosen && choice && zone ? <PayDialog key={chosen.slug} offer={chosen} choice={choice} methods={methods} zone={zone} onClose={() => setChoice(null)} /> : null}

      {team.seats > 1 || team.members.length > 0 ? <Seats team={team} /> : null}
      <Sponsor referral={referral} />
    </>
  );
}
