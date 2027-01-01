import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useAction, Wrong } from "../components/action";
import { destination, NewsEditor, Ribbon } from "../components/NewsEditor";
import { getNews, removeNews } from "../server/store";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/actualites")({
  component: Actualites,
  loader: () => getNews(),
});

const written = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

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
        Une nouvelle, une offre ou une promotion. Chacune a sa couleur, et un bouton si vous voulez. Le site montre les cinq plus récentes, l’une après l’autre, une minute au plus après votre changement.
      </p>
      <Wrong>{error}</Wrong>
      {editing === "+" ? <NewsEditor news={null} close={close} /> : null}
      {news.length === 0 && editing === null ? <p className={ui.empty}>Aucune actualité : la bande n’apparaît pas.</p> : null}
      {news.map((one) => editing === one.id ? <NewsEditor key={one.id} news={one} close={close} /> : (
        <article className={ui.card} key={one.id}>
          <h2 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3`}>
            {one.text}
            {one.over ? <span className={ui.pillWarn}>Terminée</span> : <span className={ui.pillOk}>En ligne</span>}
          </h2>
          <Ribbon text={one.text} color={one.color} end={!one.url ? "rien" : one.button ? "bouton" : "lien"} label={one.label || "En savoir plus"} />
          <p className={`${ui.note} break-words`}>{[one.text_en, destination(one.url), one.until ? `jusqu’au ${written(one.until)}` : ""].filter(Boolean).join(" · ")}</p>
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
