import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { can, whatsapp } from "../access";
import { useAction, Wrong } from "../components/action";
import { Field, text } from "../components/form";
import { decideReseller, getPaper, getResellers, settlePayout, type Paper, type PayoutRow, type ResellerRow } from "../server/resellers";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/revendeurs")({
  component: Revendeurs,
  loader: () => getResellers(),
});

const francs = (value: number) => `${value.toLocaleString("fr-FR").replace(/\s/g, " ")} FCFA`;
const PAPERS: Record<Paper, string> = { recto: "Pièce d’identité, recto", verso: "Pièce d’identité, verso", naissance: "Acte de naissance" };

/** Une décision qui s'explique : la personne lit la raison. */
function Because({ label, hint, action, required = true, busy, onSend, onCancel }: {
  label: string; hint: string; action: string; required?: boolean; busy: boolean; onSend: (note: string) => void; onCancel: () => void;
}) {
  return (
    <form className="grid gap-4 border-t border-z-line pt-5" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); onSend(text(new FormData(event.currentTarget), "note")); }}>
      <Field label={label} name="note" maxLength={300} required={required} hint={hint} autoFocus />
      <div className="flex flex-wrap gap-3">
        <button className={ui.btn} disabled={busy}>{action}</button>
        <button type="button" className={ui.btnGhost} onClick={onCancel}>Annuler</button>
      </div>
    </form>
  );
}

function Request({ one }: { one: ResellerRow }) {
  const { busy, error, run } = useAction();
  const [seen, setSeen] = useState<{ kind: Paper; url: string } | null>(null);
  const [refusing, setRefusing] = useState(false);
  const decide = (state: "valide" | "refuse", note = "") => run(() => decideReseller({ data: { id: one.id, state, note } }));

  async function look(kind: Paper, type: string) {
    // La fenêtre s'ouvre tout de suite : après l'attente, le navigateur la bloquerait.
    const tab = type === "application/pdf" ? window.open("", "_blank") : null;
    const shown = await run(async () => {
      const paper = await getPaper({ data: { id: one.id, kind } });
      const url = `data:${paper.type};base64,${paper.data}`;
      if (tab) tab.location.href = URL.createObjectURL(await (await fetch(url)).blob());
      else setSeen({ kind, url });
      return true;
    });
    if (!shown) tab?.close();
  }

  return (
    <article className={ui.card}>
      <div className="grid gap-1">
        <h3 className={`${ui.listTitle} m-0`}>{one.name}</h3>
        <p className={`${ui.note} break-words`}>{one.city} · +{one.phone} · {one.email}</p>
        <p className={ui.meta}>Demande du {one.date}. Compte au nom de {one.account}.</p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {one.documents.map(({ kind, type }) => <button key={kind} type="button" className={ui.btnGhost} disabled={busy} onClick={() => void look(kind, type)}>{PAPERS[kind]}</button>)}
      </div>
      <p className={ui.meta}>Vérifiez que les noms se ressemblent et que la pièce n’est pas expirée. Chaque ouverture s’écrit au journal ; les pièces s’effacent avec votre décision.</p>
      <Wrong>{error}</Wrong>
      {refusing
        ? <Because label="Pourquoi ?" hint="La personne le lit, et peut refaire sa demande." action="Refuser la demande" busy={busy} onSend={(note) => void decide("refuse", note)} onCancel={() => setRefusing(false)} />
        : (
          <div className="flex flex-wrap gap-3">
            <button type="button" className={ui.btn} disabled={busy} onClick={() => window.confirm(`Accepter ${one.name} comme revendeur ? Ses pièces d’identité seront effacées.`) && void decide("valide")}>Accepter</button>
            <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => setRefusing(true)}>Refuser</button>
          </div>
        )}
      <Dialog open={seen !== null} onClose={() => setSeen(null)} transition className="relative z-40">
        <DialogBackdrop transition className={ui.veil} />
        <div className="fixed inset-0 grid place-items-center overflow-y-auto p-3.5">
          <DialogPanel transition className={`${ui.dialog} grid max-w-[900px] gap-4 p-5`}>
            <div className="flex items-center justify-between gap-4">
              <DialogTitle className="m-0 text-[17px] font-[560]">{seen ? PAPERS[seen.kind] : ""} de {one.name}</DialogTitle>
              <button type="button" className={ui.btnGhost} onClick={() => setSeen(null)}>Fermer</button>
            </div>
            {seen ? <img src={seen.url} alt={PAPERS[seen.kind]} className="max-h-[76vh] w-full rounded-[14px] bg-z-surface-2 object-contain" /> : null}
          </DialogPanel>
        </div>
      </Dialog>
    </article>
  );
}

function Member({ one, checks }: { one: ResellerRow; checks: boolean }) {
  const { busy, error, run } = useAction();
  const [stopping, setStopping] = useState(false);
  const decide = async (state: "valide" | "suspendu", note = "") => {
    if (await run(async () => (await decideReseller({ data: { id: one.id, state, note } }), true))) setStopping(false);
  };
  return (
    <article className={ui.card}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <span className={`${ui.listBody} flex-1 basis-60`}>
          <span className={`${ui.listTitle} flex flex-wrap items-center gap-2.5`}>{one.name}{one.state === "suspendu" ? <span className={ui.pillWarn}>Suspendu</span> : <span className="font-mono text-[13px] tracking-[0.08em] text-z-violet">{one.code}</span>}</span>
          <span className={ui.listText}>{one.city} · +{one.phone}{one.note ? ` · ${one.note}` : ""}</span>
        </span>
        {checks ? one.state === "suspendu"
          ? <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void decide("valide")}>Rouvrir</button>
          : stopping ? null : <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => setStopping(true)} aria-label={`Suspendre ${one.name}`}>Suspendre</button> : null}
      </div>
      <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([["Ventes", one.sales.toLocaleString("fr-FR")], ["Vendu", francs(one.sold)], ["Commissions", francs(one.earned)], ["À retirer", francs(one.available)]] as const).map(([name, value]) => (
          <div key={name} className="grid gap-0.5"><dt className={ui.meta}>{name}</dt><dd className="m-0 text-[15px] font-[540] text-z-ink">{value}</dd></div>
        ))}
      </dl>
      <Wrong>{error}</Wrong>
      {stopping ? <Because label="Pourquoi ?" hint="Son code ne sert plus, et ses retraits s’arrêtent. La personne lit la raison." action="Suspendre" busy={busy} onSend={(note) => void decide("suspendu", note)} onCancel={() => setStopping(false)} /> : null}
    </article>
  );
}

function Payout({ one }: { one: PayoutRow }) {
  const { busy, error, run } = useAction();
  const [answer, setAnswer] = useState<"paye" | "refuse" | null>(null);
  return (
    <article className={ui.card}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className={`${ui.listBody} flex-1 basis-60`}>
          <span className={ui.listTitle}>{francs(one.amount)} pour {one.name}</span>
          <span className={ui.listText}>Mobile Money +{one.phone} · {one.date}{one.note ? ` · ${one.note}` : ""}</span>
        </span>
        {one.state === "demande" ? null : <span className={one.state === "paye" ? ui.pillOk : ui.pillWarn}>{one.state === "paye" ? "Envoyé" : "Refusé"}</span>}
      </div>
      <Wrong>{error}</Wrong>
      {one.state !== "demande" ? null : answer
        ? <Because key={answer} busy={busy} required={answer === "refuse"} onCancel={() => setAnswer(null)}
          label={answer === "paye" ? "Référence de l’envoi" : "Pourquoi ?"} action={answer === "paye" ? "L’argent est parti" : "Refuser le retrait"}
          hint={answer === "paye" ? "Celle du SMS de MTN ou d’Orange, pour s’y retrouver." : "La personne le lit. La somme redevient disponible."}
          onSend={(note) => void run(() => settlePayout({ data: { id: one.id, state: answer, note } }))} />
        : (
          <div className="flex flex-wrap gap-3">
            <button type="button" className={ui.btn} onClick={() => setAnswer("paye")}>J’ai envoyé l’argent</button>
            <a className={ui.btnGhost} href={whatsapp(one.phone, `Bonjour ${one.name}, ici Zendaya Technology, pour votre retrait de ${francs(one.amount)}.`)} target="_blank" rel="noopener noreferrer">Écrire sur WhatsApp</a>
            <button type="button" className={ui.btnGhost} onClick={() => setAnswer("refuse")}>Refuser</button>
          </div>
        )}
    </article>
  );
}

function Revendeurs() {
  const { resellers, payouts } = Route.useLoaderData();
  const { operator } = getRouteApi("/_app").useLoaderData();
  const [checks, pays] = [can(operator, "revendeurs.verifier"), can(operator, "revendeurs.payer")];
  const waiting = resellers.filter(({ state }) => state === "attente");
  const members = resellers.filter(({ state }) => state === "valide" || state === "suspendu");
  const [asked, settled] = [payouts.filter(({ state }) => state === "demande"), payouts.filter(({ state }) => state !== "demande")];
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Programme revendeur</p>
          <h1 className={ui.pageTitle}>Ceux qui vendent pour Zendaya.</h1>
        </div>
      </header>
      <p className={ui.notice}>
        <span>La réduction du client et la commission du revendeur se règlent article par article, dans <Link className={ui.link} to="/articles">Boutique</Link>. Une commission se gagne quand la commande est livrée, ou payée en ligne.</span>
      </p>

      {checks ? (
        <section className={ui.section} aria-labelledby="demandes">
          <h2 className={ui.sectionTitle} id="demandes">Demandes à vérifier</h2>
          {waiting.length === 0 ? <p className={ui.empty}>Aucune demande pour l’instant.</p> : waiting.map((one) => <Request key={one.id} one={one} />)}
        </section>
      ) : null}
      {pays ? (
        <section className={ui.section} aria-labelledby="retraits">
          <h2 className={ui.sectionTitle} id="retraits">Retraits à envoyer</h2>
          {asked.length === 0 ? <p className={ui.empty}>Personne n’attend d’argent.</p> : asked.map((one) => <Payout key={one.id} one={one} />)}
        </section>
      ) : null}
      <section className={ui.section} aria-labelledby="revendeurs">
        <h2 className={ui.sectionTitle} id="revendeurs">Revendeurs</h2>
        {members.length === 0 ? <p className={ui.empty}>Le premier revendeur accepté s’affichera ici.</p> : members.map((one) => <Member key={one.id} one={one} checks={checks} />)}
      </section>
      {settled.length > 0 ? (
        <section className={ui.section} aria-labelledby="faits">
          <h2 className={ui.sectionTitle} id="faits">Retraits traités</h2>
          {settled.map((one) => <Payout key={one.id} one={one} />)}
        </section>
      ) : null}
    </>
  );
}
