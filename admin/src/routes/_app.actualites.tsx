import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useAction, Wrong } from "../components/action";
import { Field, text } from "../components/form";
import { getNews, removeNews, saveNews, type News } from "../server/store";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/actualites")({
  component: Actualites,
  loader: () => getNews(),
});

const written = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function Editor({ news, close }: { news: News | null; close: () => void }) {
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = { id: news?.id ?? null, text: text(form, "text"), text_en: text(form, "text_en"), url: text(form, "url"), until: text(form, "until") };
    if (await run(async () => (await saveNews({ data }), true))) close();
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit}>
      <Field label="Texte" name="text" defaultValue={news?.text} maxLength={140} required autoFocus hint="Une phrase courte : elle tient sur une ligne." />
      <Field label="Texte en anglais" name="text_en" defaultValue={news?.text_en} maxLength={140} hint="Vide : le site montre le français." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lien « En savoir plus »" name="url" defaultValue={news?.url} maxLength={300} placeholder="/abonnements/" hint="Une page du site, ou une adresse https://. Vide : pas de lien." />
        <Field label="Dernier jour" name="until" type="date" defaultValue={news?.until ?? ""} hint="Vide : elle reste jusqu’à ce que vous la retiriez." />
      </div>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-3">
        <button className={ui.btn} disabled={busy}>{news ? "Enregistrer" : "Publier"}</button>
        <button type="button" className={ui.btnGhost} onClick={close}>Annuler</button>
      </div>
    </form>
  );
}

function Actualites() {
  const news = Route.useLoaderData();
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState<number | "+" | null>(null);
  const close = () => setEditing(null);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Actualités</p>
          <h1 className={ui.pageTitle}>La bande en haut du site.</h1>
        </div>
        <button type="button" className={`${ui.btn} max-sm:w-full`} onClick={() => setEditing("+")}>Ajouter une actualité</button>
      </header>
      <p className={ui.notice}>
        Une nouvelle, une offre ou une promotion. Le site montre les cinq plus récentes, l’une après l’autre, une minute au plus après votre changement.
      </p>
      <Wrong>{error}</Wrong>
      {editing === "+" ? <Editor news={null} close={close} /> : null}
      {news.length === 0 && editing === null ? <p className={ui.empty}>Aucune actualité : la bande n’apparaît pas.</p> : null}
      {news.map((one) => editing === one.id ? <Editor key={one.id} news={one} close={close} /> : (
        <article className={ui.card} key={one.id}>
          <h2 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3`}>
            {one.text}
            {one.over ? <span className={ui.pillWarn}>Terminée</span> : <span className={ui.pillOk}>En ligne</span>}
          </h2>
          <p className={`${ui.note} break-words`}>{[one.text_en, one.url, one.until ? `jusqu’au ${written(one.until)}` : ""].filter(Boolean).join(" · ")}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className={ui.btnGhost} onClick={() => setEditing(one.id)} aria-label={`Modifier ${one.text}`}>Modifier</button>
            <button type="button" className={ui.btnGhost} disabled={busy} aria-label={`Retirer ${one.text}`}
              onClick={() => window.confirm("Retirer cette actualité du site ?") && void run(() => removeNews({ data: { id: one.id } }))}>Retirer</button>
          </div>
        </article>
      ))}
    </>
  );
}
