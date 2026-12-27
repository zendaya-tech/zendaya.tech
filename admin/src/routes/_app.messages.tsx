import { createFileRoute } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { useAction, Wrong } from "../components/action";
import { Field, Lines, text } from "../components/form";
import { getMessages, sendMessage, withdrawMessage } from "../server/settings";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/messages")({
  component: Messages,
  loader: () => getMessages(),
});

const LINKS = [["", "Aucun"], ["/abonnements", "Abonnements"], ["/paiements", "Paiements"], ["/profil", "Profil"], ["/securite", "Sécurité"], ["/aide", "Aide"]] as const;

function Messages() {
  const { accounts, messages } = Route.useLoaderData();
  const { busy, error, run } = useAction();
  const everyone = `${accounts} compte${accounts > 1 ? "s" : ""}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    const data = { title: text(form, "title"), text: text(form, "text"), path: text(form, "path") };
    if (!window.confirm(`Envoyer « ${data.title} » à ${everyone} ?`)) return;
    if (await run(async () => (await sendMessage({ data }), true))) target.reset();
  }

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Messages</p>
          <h1 className={ui.pageTitle}>Écrire à tous les comptes.</h1>
        </div>
        <p className={ui.meta}>{everyone}</p>
      </header>

      <form className={`${ui.card} gap-5`} onSubmit={submit}>
        <Field label="Titre" name="title" maxLength={100} required />
        <Lines label="Message" name="text" maxLength={2000} rows={5} required hint="Il arrive sous la cloche du tableau de bord de chacun, tout de suite." />
        <label className={`${ui.field} sm:max-w-[280px]`}>
          <span className={ui.fieldLabel}>Bouton vers une page</span>
          <select name="path" className={ui.input}>{LINKS.map(([path, name]) => <option key={path} value={path}>{name}</option>)}</select>
        </label>
        <Wrong>{error}</Wrong>
        <button className={`${ui.btn} justify-self-start`} disabled={busy}>Envoyer à tous</button>
      </form>

      <section className={ui.section} aria-labelledby="envoyes">
        <h2 className={ui.sectionTitle} id="envoyes">Déjà envoyés</h2>
        {messages.length === 0 ? <p className={ui.empty}>Aucun message pour l’instant.</p> : (
          <ul className={ui.list}>
            {messages.map((one) => (
              <li className={ui.listItem} key={one.id}>
                <span className={ui.listBody}>
                  <span className={ui.listTitle}>{one.title}</span>
                  <span className={`${ui.listText} whitespace-pre-line`}>{one.text}</span>
                  <span className={ui.meta}>{one.date} · lu par {one.read}</span>
                </span>
                <button type="button" className={ui.btnGhost} disabled={busy} aria-label={`Retirer ${one.title}`}
                  onClick={() => window.confirm("Retirer ce message de tous les tableaux de bord ?") && void run(() => withdrawMessage({ data: { id: one.id } }))}>Retirer</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
