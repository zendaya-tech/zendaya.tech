import { type FormEvent, useState } from "react";
import { giveSubscription } from "../server/admin";
import * as ui from "../ui";
import { useAction, Wrong } from "./action";
import { Lines, lines, text } from "./form";
import { Select } from "./Select";

const LENGTHS = [["1", "1 mois"], ["3", "3 mois"], ["6", "6 mois"], ["12", "12 mois"]] as const;

/** Offrir un abonnement : à la personne de la page, ou aux adresses écrites. Le temps s'ajoute à ce qui court déjà. */
export function Gift({ plans, email }: { plans: { slug: string; name: string; retired: boolean }[]; email?: string }) {
  const { busy, error, run } = useAction();
  const [said, setSaid] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const emails = email ? [email] : lines(form, "emails");
    const plan = plans.find((one) => one.slug === text(form, "plan"));
    const months = Number(text(form, "months"));
    setSaid("");
    if (!window.confirm(`Offrir ${plan?.name}, ${months} mois, à ${emails.length === 1 ? emails[0] : `${emails.length} personnes`} ?`)) return;
    const made = await run(() => giveSubscription({ data: { emails, plan: plan?.slug ?? "", months } }));
    if (!made) return;
    target.querySelector("textarea")?.form?.reset();
    setSaid(made.given > 1 ? `Offert à ${made.given} personnes` : "Offert");
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit}>
      <p className={ui.note}>Sans paiement. Le temps offert s’ajoute à l’abonnement en cours, et la personne reçoit un message.</p>
      {email ? null : <Lines label="Adresses e-mail des comptes" name="emails" rows={3} required hint="Une par ligne, trente au plus." />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Offre à donner" name="plan" options={plans.filter((one) => !one.retired).map((one) => ({ value: one.slug, name: one.name }))} />
        <Select label="Durée" name="months" options={LENGTHS.map(([value, name]) => ({ value, name }))} />
      </div>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap items-center gap-3">
        <button className={ui.btn} disabled={busy}>Offrir l’abonnement</button>
        {said ? <span className={ui.pillOk} role="status">{said}</span> : null}
      </div>
    </form>
  );
}
