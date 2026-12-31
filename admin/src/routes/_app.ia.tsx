import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useAction, Wrong } from "../components/action";
import { Field, text } from "../components/form";
import { Select } from "../components/Select";
import { type Ai, type AiProvider, forgetAiKey, getAi, resetAi, saveAiLimits, saveAiProvider, tryAiKey } from "../server/admin";

export const Route = createFileRoute("/_app/ia")({
  component: Ia,
  loader: () => getAi(),
});

const figure = (value: number) => value.toLocaleString("fr-FR").replace(/\s/g, " ");

function Limits({ ai }: { ai: Ai }) {
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const ready = ai.providers.filter((one) => one.key !== null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = { provider: text(form, "provider"), free: Number(text(form, "free")) * 1000, site: Number(text(form, "site")) };
    setSaved(await run(async () => (await saveAiLimits({ data }), true)) ?? false);
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit} onChange={() => setSaved(false)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Fournisseur qui répond" name="provider" defaultValue={ai.active} disabled={ready.length === 0} onPick={() => setSaved(false)}
          options={ready.length === 0 ? [{ value: "", name: "Aucune clé pour l’instant" }] : ready.map((one) => ({ value: one.id, name: one.name }))} />
        <Field label="Crédits par semaine, sans abonnement" name="free" type="number" min={0} max={1000000} step="any" defaultValue={ai.free / 1000} required
          hint="Zéro : l’IA est réservée aux abonnés. Ceux des abonnés se règlent dans Offres." />
        <Field label="Questions par jour sur zendaya.tech" name="site" type="number" min={0} max={100000} step={1} defaultValue={ai.site.limit} required
          hint={`Tout le monde compris, sans compte. Zéro : fermé. Aujourd’hui : ${figure(ai.site.asked)}.`} />
      </div>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap items-center gap-3">
        <button className={ui.btn} disabled={busy || ready.length === 0}>Enregistrer</button>
        {saved ? <span className={ui.pillOk} role="status">Enregistré</span> : null}
      </div>
    </form>
  );
}

/** Tout le monde retrouve sa part, sans attendre lundi. */
function Reset() {
  const { busy, error, run } = useAction();
  const [said, setSaid] = useState("");
  async function reset() {
    if (!window.confirm("Remettre à zéro l’usage d’IA de tous les comptes ? Chacun retrouve tout de suite sa part entière de la semaine.")) return;
    setSaid("");
    const made = await run(() => resetAi({ data: {} }));
    if (made) setSaid(made.accounts === 0 ? "Personne n’avait rien utilisé" : `Fait pour ${figure(made.accounts)} compte${made.accounts > 1 ? "s" : ""}`);
  }
  return (
    <section className={`${ui.card} gap-4`} aria-labelledby="zero">
      <h2 className={`${ui.listTitle} m-0`} id="zero">Usage de la semaine, pour tout le monde</h2>
      <p className={ui.note}>Chacun retrouve sa part entière sans attendre lundi. Les statistiques gardent ce qui a déjà servi. Pour une seule personne, ouvrez son compte.</p>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void reset()}>Remettre tout le monde à zéro</button>
        {said ? <span className={ui.pillOk} role="status">{said}</span> : null}
      </div>
    </section>
  );
}

function Provider({ one, active }: { one: AiProvider; active: boolean }) {
  const { busy, error, run } = useAction();
  const [said, setSaid] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const data = { id: one.id, key: text(form, "key"), model: text(form, "model") };
    setSaid("");
    if (!await run(async () => (await saveAiProvider({ data }), true))) return;
    // La clé ne reste pas dans la page.
    target.querySelector<HTMLInputElement>("[name=key]")!.value = "";
    setSaid("Enregistré");
  }

  async function attempt() {
    setSaid("");
    if (await run(async () => (await tryAiKey({ data: { id: one.id } }), true))) setSaid("La clé marche");
  }

  async function forget() {
    const warning = active ? "C’est le fournisseur qui répond : l’IA de Zendaya s’arrêtera pour tout le monde. " : "";
    if (!window.confirm(`${warning}Effacer la clé ${one.name} ?`)) return;
    setSaid("");
    await run(() => forgetAiKey({ data: { id: one.id } }));
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit} autoComplete="off">
      <h2 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3`}>
        {one.name}
        {active && one.key ? <span className={ui.pillOk}>Répond en ce moment</span> : null}
        {active && !one.key ? <span className={ui.pillWarn}>Attend sa clé</span> : null}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={one.key ? "Changer la clé" : "Clé d’API"} name="key" type="password" autoComplete="new-password" spellCheck={false}
          maxLength={400} required={!one.key} placeholder={one.key ? `Se termine par ${one.key}` : undefined}
          hint={one.key ? "Laissez vide pour garder celle-ci." : "Chiffrée sur le serveur. Elle ne se réaffiche jamais."} />
        <Select label="Modèle" name="model" defaultValue={one.model} options={one.models.map((model) => ({ value: model.id, name: model.name }))} />
      </div>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap items-center gap-3">
        <button className={ui.btn} disabled={busy}>Enregistrer</button>
        {one.key ? (
          <>
            <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void attempt()}>Essayer la clé</button>
            <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void forget()}>Effacer la clé</button>
          </>
        ) : (
          <a className={ui.btnGhost} href={one.keys} target="_blank" rel="noopener noreferrer">Créer une clé</a>
        )}
        {said ? <span className={ui.pillOk} role="status">{said}</span> : null}
      </div>
    </form>
  );
}

function Ia() {
  const ai = Route.useLoaderData();
  const { accounts, tokens, requests } = ai.today;
  const closed = !ai.providers.some((one) => one.id === ai.active && one.key);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>IA</p>
          <h1 className={ui.pageTitle}>L’IA du compte Zendaya.</h1>
        </div>
      </header>
      <p className={ui.notice}>
        {closed
          ? "Fermée : ajoutez une clé ci-dessous, puis choisissez ce fournisseur."
          : `Aujourd’hui : ${figure(requests)} réponse${requests > 1 ? "s" : ""}, ${figure(Math.round(tokens / 1000))} crédits, ${figure(accounts)} compte${accounts > 1 ? "s" : ""}. Depuis lundi : ${figure(Math.round(ai.week / 1000))} crédits. Un crédit vaut mille jetons.`}
        {" "}Dans Kora, les gens voient seulement « Zendaya », jamais le nom du modèle.
      </p>
      <Limits key={`${ai.active}-${ai.providers.filter((one) => one.key).length}`} ai={ai} />
      <Reset />
      {ai.providers.map((one) => <Provider key={one.id} one={one} active={one.id === ai.active} />)}
    </>
  );
}
