import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useAction, Wrong } from "../components/action";
import { Field, text, Tick } from "../components/form";
import {
  forgetMail, forgetPayKeys, getMail, getPay, type Mail, type Method, type Pay, type PayProvider, saveMail, savePayKeys, savePayRoutes, tryMail, tryPayKeys,
} from "../server/settings";
import * as ui from "../ui";
import { METHODS } from "../access";

export const Route = createFileRoute("/_app/reglages")({
  component: Reglages,
  loader: async () => {
    const [pay, mail] = await Promise.all([getPay(), getMail()]);
    return { pay, mail };
  },
});

const said = (words: string) => (words ? <span className={ui.pillOk} role="status">{words}</span> : null);

/** Une ligne par moyen de paiement : qui l'encaisse, ou personne. */
function Methods({ pay }: { pay: Pay }) {
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const ready = pay.providers.filter((one) => one.ready);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(pay.methods.map(({ id }) => [id, text(form, id) || null])) as Record<Method, string | null>;
    setSaved(await run(async () => (await savePayRoutes({ data }), true)) ?? false);
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit} onChange={() => setSaved(false)}>
      <div className="grid gap-4 sm:grid-cols-3">
        {pay.methods.map(({ id, provider }) => (
          <label className={`${ui.field} content-start`} key={id}>
            <span className={ui.fieldLabel}>{METHODS[id]}</span>
            <select name={id} className={ui.input} defaultValue={provider ?? ""} disabled={ready.length === 0}>
              <option value="">Fermé</option>
              {ready.filter((one) => one.methods.includes(id)).map((one) => <option key={one.id} value={one.id}>{one.name}{one.test ? " (essai)" : ""}</option>)}
            </select>
          </label>
        ))}
      </div>
      {ready.length === 0 ? <p className={ui.note}>Ajoutez d’abord les clés d’un service ci-dessous.{pay.spare ? " En attendant, le compte CinetPay du serveur encaisse Orange Money et MTN." : ""}</p> : null}
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap items-center gap-3">
        <button className={ui.btn} disabled={busy || ready.length === 0}>Enregistrer</button>
        {said(saved ? "Enregistré" : "")}
      </div>
    </form>
  );
}

function Provider({ one, used }: { one: PayProvider; used: string[] }) {
  const { busy, error, run } = useAction();
  const [word, setWord] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const data = { id: one.id, keys: Object.fromEntries(one.fields.map(({ id }) => [id, text(form, id)])), test: form.has("test") };
    setWord("");
    if (!await run(async () => (await savePayKeys({ data }), true))) return;
    // Les clés ne restent pas dans la page.
    for (const { id } of one.fields) target.querySelector<HTMLInputElement>(`[name="${id}"]`)!.value = "";
    setWord("Enregistré");
  }
  async function attempt() {
    setWord("");
    if (await run(async () => (await tryPayKeys({ data: { id: one.id } }), true))) setWord("Les clés marchent");
  }
  async function forget() {
    if (!window.confirm(`${used.length > 0 ? `${one.name} encaisse ${used.join(", ")} : ce sera fermé. ` : ""}Effacer les clés ${one.name} ?`)) return;
    setWord("");
    await run(() => forgetPayKeys({ data: { id: one.id } }));
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit} autoComplete="off">
      <h3 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3 text-[17px]`}>
        {one.name}
        {used.length > 0 ? <span className={ui.pillOk}>Encaisse {used.join(", ")}</span> : null}
        {one.test ? <span className={ui.pillWarn}>Compte d’essai, visible de l’équipe seule</span> : null}
      </h3>
      <p className={ui.note}>Sait encaisser : {one.methods.map((id) => METHODS[id]).join(", ")}.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {one.fields.map((field) => (
          <Field key={field.id} label={field.label} name={field.id} type="password" autoComplete="new-password" spellCheck={false} maxLength={400} required={!field.end}
            placeholder={field.end ? `Se termine par ${field.end}` : undefined}
            hint={field.end ? "Laissez vide pour garder celle-ci." : "Chiffrée sur le serveur. Elle ne se réaffiche jamais."} />
        ))}
      </div>
      {one.can_test ? <Tick name="test" defaultChecked={one.test}>C’est un compte d’essai : aucun argent ne bouge</Tick> : null}
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap items-center gap-3">
        <button className={ui.btn} disabled={busy}>Enregistrer</button>
        {one.ready ? (
          <>
            <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void attempt()}>Essayer les clés</button>
            <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void forget()}>Effacer les clés</button>
          </>
        ) : <a className={ui.btnGhost} href={one.site} target="_blank" rel="noopener noreferrer">Trouver mes clés</a>}
        {said(word)}
      </div>
    </form>
  );
}

function Notify({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className={`${ui.card} gap-3`}>
      <h3 className={`${ui.listTitle} m-0`}>L’adresse qui nous prévient</h3>
      <p className={ui.note}>À coller chez CamPay (« Callback URL ») et chez Stripe (« Webhooks », événement checkout.session.completed). CinetPay la reçoit tout seul.</p>
      <div className="flex flex-wrap items-center gap-3">
        <code className="min-w-0 flex-1 text-[13px] break-all">{url}</code>
        <button type="button" className={ui.btnGhost} onClick={() => void navigator.clipboard.writeText(url).then(() => setDone(true))}>{done ? "Copié" : "Copier"}</button>
      </div>
    </div>
  );
}

function MailForm({ mail }: { mail: Mail }) {
  const { busy, error, run } = useAction();
  const [word, setWord] = useState("");
  const { server } = mail;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const data = { host: text(form, "host"), port: Number(text(form, "port")), user: text(form, "user"), password: String(form.get("password") ?? ""), from: text(form, "from") };
    setWord("");
    if (!await run(async () => (await saveMail({ data }), true))) return;
    target.querySelector<HTMLInputElement>("[name=password]")!.value = "";
    setWord("Enregistré");
  }
  async function attempt() {
    setWord("");
    const sent = await run(() => tryMail());
    if (sent) setWord(`Message envoyé à ${sent.to}`);
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit} autoComplete="off">
      <div className="flex flex-wrap items-center gap-3">
        <span className={mail.open ? ui.pillOk : ui.pillWarn}>{mail.open ? "Ouvert" : "Fermé"}</span>
        <span className={ui.meta}>{mail.open ? "Les vérifications d’adresse et les mots de passe oubliés partent." : "Personne ne peut vérifier son adresse ni retrouver son mot de passe."}</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
        <Field label="Serveur SMTP" name="host" defaultValue={server?.host} placeholder="smtp.exemple.com" required spellCheck={false} />
        <Field label="Port" name="port" type="number" min={1} max={65535} defaultValue={server?.port ?? 465} required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Compte" name="user" defaultValue={server?.user} autoComplete="off" spellCheck={false} />
        <Field label="Mot de passe" name="password" type="password" autoComplete="new-password" maxLength={400}
          hint={server?.user ? "Laissez vide pour garder celui-ci." : "Chiffré sur le serveur. Il ne se réaffiche jamais."} />
      </div>
      <Field label="Adresse d’envoi" name="from" defaultValue={server?.from ?? "Zendaya <contact@zendaya.tech>"} required spellCheck={false} />
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap items-center gap-3">
        <button className={ui.btn} disabled={busy}>Enregistrer</button>
        {mail.open ? <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void attempt()}>M’envoyer un message d’essai</button> : null}
        {server ? (
          <button type="button" className={ui.btnGhost} disabled={busy}
            onClick={() => window.confirm("Effacer ce service ? Les e-mails s’arrêteront.") && void run(() => forgetMail())}>Effacer</button>
        ) : null}
        {said(word)}
      </div>
    </form>
  );
}

function Reglages() {
  const { pay, mail } = Route.useLoaderData();
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Réglages</p>
          <h1 className={ui.pageTitle}>Paiements et e-mails.</h1>
        </div>
      </header>

      <section className={ui.section} aria-labelledby="moyens">
        <h2 className={ui.sectionTitle} id="moyens">Qui encaisse quoi</h2>
        <Methods key={JSON.stringify([pay.methods, pay.providers.map(({ ready, test }) => [ready, test])])} pay={pay} />
      </section>

      <section className={ui.section} aria-labelledby="services">
        <h2 className={ui.sectionTitle} id="services">Services de paiement</h2>
        {pay.providers.map((one) => (
          <Provider key={one.id} one={one} used={pay.methods.filter(({ provider }) => provider === one.id).map(({ id }) => METHODS[id])} />
        ))}
        <Notify url={pay.notify} />
      </section>

      <section className={ui.section} aria-labelledby="emails">
        <h2 className={ui.sectionTitle} id="emails">Envoi des e-mails</h2>
        <MailForm key={mail.server?.host} mail={mail} />
      </section>
    </>
  );
}
