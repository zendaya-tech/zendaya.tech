import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { SHOP } from "../cart";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import { readPaper } from "../components/paper";
import { localPhone, PayPhone } from "../components/Pay";
import { amount, useT } from "../i18n";
import { askPayout, getReseller, joinResellers, type Reseller } from "../server/reseller";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/revendeur")({
  component: Revendeur,
  loader: () => getReseller(),
});

/** Le lien d'un article, ou de toute la boutique, avec le code dedans. */
const linkOf = (code: string, product?: number) => `${SHOP}/boutique/?revendeur=${code}${product ? `&article=${product}` : ""}`;

function Share({ text, label }: { text: string; label: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={ui.btnGhost} aria-label={label}
      onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2_000); })}>
      {t(done ? "Copié" : "Copier le lien")}
    </button>
  );
}

function Paper({ label, hint, value, onChange }: { label: string; hint: string; value: { name: string } | null; onChange: (value: { name: string; data: string }) => void }) {
  const t = useT();
  const { busy, error, run } = useAction();
  return (
    <div className="grid gap-2">
      <label className={`flex min-h-20 cursor-pointer items-center gap-4 rounded-[20px] border border-dashed px-4 py-3.5 transition-colors hover:bg-z-surface-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-z-violet ${value ? "border-z-ok bg-z-ok/[0.07]" : "border-z-line-strong"}`}>
        <svg className={`size-8 flex-none ${value ? "stroke-z-ok" : "stroke-z-violet"}`} viewBox="0 0 24 24" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {value ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="8.5" cy="11" r="2" /><path d="M5.6 16c.5-1.5 1.6-2.2 2.9-2.2s2.4.7 2.9 2.2M14.5 10h3.5M14.5 13.5h3.5" /></>}
        </svg>
        <span className="grid min-w-0 gap-0.5"><span className={ui.listTitle}>{label}</span><span className={`${ui.listText} ${ui.truncate}`}>{value ? value.name : hint}</span></span>
        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} aria-label={label} onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void run(async () => onChange({ name: file.name, data: await readPaper(file) }));
        }} />
      </label>
      {error ? <Wrong>{error}</Wrong> : <span className="sr-only" role="status">{value ? t("Ajouté") : ""}</span>}
    </div>
  );
}

function Join({ note, known }: { note: string; known: string }) {
  const t = useT();
  const { name, phone: account } = getRouteApi("/_app").useLoaderData();
  const { busy, error, run } = useAction();
  const [phone, setPhone] = useState(localPhone(known || account));
  const [front, setFront] = useState<{ name: string; data: string } | null>(null);
  const [back, setBack] = useState<{ name: string; data: string } | null>(null);
  const [birth, setBirth] = useState<{ name: string; data: string } | null>(null);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = { name: read(event, "name"), city: read(event, "city"), phone, front: front?.data ?? "", back: back?.data ?? "", birth: birth?.data ?? "" };
    void run(() => joinResellers({ data }));
  }
  return (
    <form className={`${ui.card} gap-6 md:p-8!`} onSubmit={submit}>
      <div className="grid gap-1.5">
        <h2 className="m-0 text-[20px] font-[540] text-z-ink">{t("Faire ma demande")}</h2>
        <p className={ui.note}>{t("L’équipe vérifie votre identité, puis ouvre votre compte revendeur.")}</p>
      </div>
      {note ? <p className="m-0 rounded-[18px] bg-z-warn-bg px-4 py-3 text-[14px] text-z-warn" role="status">{t("Votre dernière demande n’a pas été acceptée : {note}", { note })}</p> : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("Nom, comme sur votre pièce d’identité")} name="name" defaultValue={name} maxLength={100} autoComplete="name" />
        <Field label={t("Ville")} name="city" maxLength={80} autoComplete="address-level2" />
        <div className="sm:col-span-2 sm:max-w-[calc(50%-10px)]"><PayPhone value={phone} onChange={setPhone} label={t("Mobile Money où recevoir vos commissions")} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Paper label={t("Pièce d’identité, recto")} hint={t("Une photo nette ou un PDF")} value={front} onChange={setFront} />
        <Paper label={t("Pièce d’identité, verso")} hint={t("Rien à mettre pour un passeport")} value={back} onChange={setBack} />
        <Paper label={t("Acte de naissance")} hint={t("Une photo nette ou un PDF")} value={birth} onChange={setBirth} />
      </div>
      <p className={ui.note}>{t("Vos pièces sont chiffrées, vues seulement par l’équipe qui vérifie, et effacées dès sa décision.")}</p>
      <Wrong>{error}</Wrong>
      <button className={`${ui.btn} min-h-12 sm:justify-self-start`} disabled={busy || !front || !birth}>{t(busy ? "Envoi…" : "Envoyer ma demande")}</button>
    </form>
  );
}

function Payout({ balance, least, phone: known }: { balance: NonNullable<Reseller["balance"]>; least: number; phone: string }) {
  const t = useT();
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(localPhone(known));
  if (balance.available < least) return <p className={ui.note}>{t("Vous pourrez retirer à partir de {amount}.", { amount: amount(least) })}</p>;
  if (!open) return <button type="button" className={`${ui.btn} justify-self-start`} onClick={() => setOpen(true)}>{t("Retirer mon argent")}</button>;
  return (
    <form className="grid max-w-[560px] gap-5 border-t border-z-line pt-5" onSubmit={async (event) => {
      event.preventDefault();
      const data = { amount: Number(read(event, "amount")), phone };
      if (await run(async () => (await askPayout({ data }), true))) setOpen(false);
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("Montant, en FCFA")} name="amount" type="number" min={least} max={balance.available} step={1} defaultValue={balance.available} />
        <PayPhone value={phone} onChange={setPhone} label={t("Numéro Mobile Money")} />
      </div>
      <p className={ui.note}>{t("L’équipe envoie l’argent sur ce numéro, puis vous prévient ici.")}</p>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-3"><button className={ui.btn} disabled={busy}>{t("Demander le retrait")}</button><button type="button" className={ui.btnGhost} onClick={() => setOpen(false)}>{t("Annuler")}</button></div>
    </form>
  );
}

const SALES = { nouvelle: "En cours", confirmee: "En cours", livree: "Gagnée", annulee: "Annulée" } as const;
const PAYOUTS = { demande: "Demandé", paye: "Envoyé", refuse: "Refusé" } as const;

function Office({ code, balance, products, sales, payouts, rules, phone }: Reseller & { code: string; balance: NonNullable<Reseller["balance"]> }) {
  const t = useT();
  return (
    <>
      <section className={`${ui.card} gap-6 md:p-8!`} aria-label={t("Vos gains")}>
        <div className="grid gap-1">
          <span className={ui.cardLabel}>{t("Disponible")}</span>
          <strong className="text-[clamp(2rem,6vw,2.8rem)] leading-tight font-[460] tracking-[-0.02em] text-z-ink">{amount(Math.max(0, balance.available))}</strong>
        </div>
        <dl className="m-0 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {([["Gagné en tout", balance.earned], ["En cours", balance.coming], ["Retrait demandé", balance.asked], ["Déjà reçu", balance.paid]] as const).map(([name, value]) => (
            <div key={name} className="grid gap-0.5"><dt className="text-[13px] text-z-muted">{t(name)}</dt><dd className="m-0 text-[16px] font-[540] text-z-ink">{amount(value)}</dd></div>
          ))}
        </dl>
        <Payout balance={balance} least={rules.payout} phone={phone} />
      </section>

      <section className={`${ui.card} gap-4`} aria-labelledby="code">
        <div className={ui.row}>
          <span className={ui.listBody}><span className={ui.cardLabel} id="code">{t("Votre code")}</span><strong className="text-[26px] font-[620] tracking-[0.12em] text-z-ink">{code}</strong></span>
          <Share text={linkOf(code)} label={t("Copier le lien de la boutique")} />
        </div>
        <p className={ui.note}>{t("Vos clients paient un peu moins cher, et vous touchez une commission. Un même client peut utiliser un code {count} fois en tout.", { count: rules.uses })}</p>
      </section>

      <section className={ui.section} aria-labelledby="articles">
        <h2 className={ui.sectionTitle} id="articles">{t("Vos liens à partager")}</h2>
        {products.length === 0 ? <p className={ui.empty}>{t("Aucun article à revendre pour l’instant.")}</p> : (
          <ul className={ui.list}>
            {products.map((one) => (
              <li key={one.id} className={ui.listItem}>
                {one.photo ? <img data-tile src={one.photo} alt="" loading="lazy" className="size-14 flex-none rounded-[14px] bg-z-surface-2 object-cover" /> : null}
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{one.name}</span>
                  <span className={ui.listText}>{t("Vous gagnez {gain}. Votre client paie {client}", { gain: amount(one.gain), client: amount(one.client) })}{one.client < one.price ? <> {t("au lieu de {price}", { price: amount(one.price) })}</> : null}.</span>
                </span>
                <span className="flex flex-wrap justify-end gap-2 max-md:col-span-full">
                  <Share text={linkOf(code, one.id)} label={t("Copier le lien de {name}", { name: one.name })} />
                  <a className={ui.btnGhost} target="_blank" rel="noopener noreferrer" aria-label={t("Envoyer {name} sur WhatsApp", { name: one.name })}
                    href={`https://wa.me/?text=${encodeURIComponent(t("{name}, à {price} avec mon code Zendaya : {link}", { name: one.name, price: amount(one.client), link: linkOf(code, one.id) }))}`}>WhatsApp</a>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={ui.section} aria-labelledby="ventes">
        <h2 className={ui.sectionTitle} id="ventes">{t("Vos ventes")}</h2>
        {sales.length === 0 ? <p className={ui.empty}>{t("Votre première vente s’affichera ici.")}</p> : (
          <ul className={ui.list}>
            {sales.map((one) => (
              <li key={one.id} className={ui.listItem}>
                <span className={ui.listBody}><span className={ui.listTitle}>{one.items}</span><span className={ui.listText}>{one.date} · {t("vendu {total}", { total: amount(one.total) })}</span></span>
                <span className="grid justify-items-end gap-1"><strong className="text-[15px] font-[560] text-z-ink">+{amount(one.commission)}</strong><span className={one.status === "livree" && !one.test ? ui.pillOk : ui.pillWarn}>{t(one.test ? "Essai" : SALES[one.status])}</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {payouts.length > 0 ? (
        <section className={ui.section} aria-labelledby="retraits">
          <h2 className={ui.sectionTitle} id="retraits">{t("Vos retraits")}</h2>
          <ul className={ui.list}>
            {payouts.map((one) => (
              <li key={one.id} className={ui.listItem}>
                <span className={ui.listBody}><span className={ui.listTitle}>{amount(one.amount)}</span><span className={ui.listText}>{one.date} · +{one.phone}{one.note ? ` · ${one.note}` : ""}</span></span>
                <span className={one.state === "paye" ? ui.pillOk : ui.pillWarn}>{t(PAYOUTS[one.state])}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function Revendeur() {
  const t = useT();
  const mine = Route.useLoaderData();
  const { state, code, balance, eligible, note, rules } = mine;
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>{t("Programme revendeur")}</p>
          <h1 className={ui.pageTitle}>{t(state === "valide" ? "Vos ventes Zendaya." : "Vendez Zendaya, gagnez une commission.")}</h1>
        </div>
      </header>

      {state === "suspendu" ? <p className={ui.notice} role="status">{t("Votre compte revendeur est suspendu : {note}", { note })}</p> : null}
      {(state === "valide" || state === "suspendu") && code && balance ? <Office {...mine} code={code} balance={balance} /> : null}

      {state === null || state === "refuse" ? (
        <ol className={`${ui.card} m-0 list-none gap-5 sm:grid-cols-3 md:p-8!`}>
          {([["Achetez une première fois", eligible ? "C’est fait." : "Un article, une application ou un abonnement."], ["Faites vérifier votre identité", "Votre pièce d’identité et votre acte de naissance."], ["Partagez votre lien", "Vos clients paient moins cher, {count} fois chacun. Vous touchez une commission."]] as const).map(([title, text], index) => (
            <li key={title} className="grid content-start gap-2">
              <span className={`grid size-9 place-items-center rounded-full text-[14px] font-[640] ${index === 0 && eligible ? "bg-z-ok/15 text-z-ok" : "bg-z-violet/12 text-z-violet"}`} aria-hidden="true">{index === 0 && eligible ? "✓" : index + 1}</span>
              <strong className="text-[15.5px] font-[540] text-z-ink">{t(title)}</strong>
              <span className={ui.listText}>{t(text, { count: rules.uses })}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {state === "attente" ? (
        <div className={`${ui.card} justify-items-start gap-3 md:p-8!`} role="status">
          <span className={ui.pillWarn}>{t("En vérification")}</span>
          <h2 className="m-0 text-[20px] font-[540] text-z-ink">{t("Votre demande est chez nous.")}</h2>
          <p className={ui.note}>{t("L’équipe vérifie vos pièces. Vous recevez une notification dès qu’elle a décidé.")}</p>
        </div>
      ) : null}
      {(state === null || state === "refuse") && eligible ? <Join note={state === "refuse" ? note : ""} known={mine.phone} /> : null}
      {(state === null || state === "refuse") && !eligible ? (
        <div className={`${ui.card} justify-items-start gap-4`}>
          <p className={ui.note}>{t("Il vous manque un premier achat. Vous connaîtrez ainsi ce que vous vendez.")}</p>
          <div className="flex flex-wrap gap-3"><a className={ui.btn} href={`${SHOP}/boutique/`}>{t("Voir la boutique")}</a><Link className={ui.btnGhost} to="/abonnements">{t("Voir les offres")}</Link></div>
        </div>
      ) : null}
    </>
  );
}
