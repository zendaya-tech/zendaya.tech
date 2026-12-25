import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useAction, Wrong } from "../components/action";
import { Field } from "../components/form";
import { getSubmissionFile, getSubmissions, judge, type Submission } from "../server/admin";

export const Route = createFileRoute("/_app/boutique")({
  component: Boutique,
  loader: () => getSubmissions(),
});

function Proposal({ app }: { app: Submission }) {
  const { busy, error, run } = useAction();
  const [note, setNote] = useState("");
  // On n'accepte pas ce qu'on n'a pas téléchargé. Une nouvelle version remet à zéro.
  const [readSha, setReadSha] = useState<string | null>(null);

  async function download() {
    const zip = await run(() => getSubmissionFile({ data: { id: app.id } }));
    if (!zip) return;
    const bytes = Uint8Array.from(atob(zip), (letter) => letter.charCodeAt(0));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${app.id}.zip`;
    link.click();
    URL.revokeObjectURL(url);
    // L'empreinte du fichier reçu, pas celle de la liste : c'est lui qu'on aura lu.
    setReadSha([...digest].map((byte) => byte.toString(16).padStart(2, "0")).join(""));
  }
  const decide = (accept: boolean) => run(() => judge({ data: { id: app.id, accept, note: accept ? "" : note, sha256: readSha ?? "" } }));

  return (
    <article className={`${ui.card} gap-5`}>
      <div className={ui.row}>
        <span className={ui.listBody}>
          <span className={ui.listTitle}>{app.name}{app.version ? ` · ${app.version}` : ""}</span>
          <span className={ui.listText}>
            {app.author} · {app.price === 0 ? "gratuite" : `${app.price.toLocaleString("fr-FR")} FCFA`} · {app.live ? "mise à jour" : "nouvelle"}
          </span>
        </span>
        <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void download()}>Télécharger</button>
      </div>
      {app.about ? <p className={ui.note}>{app.about}</p> : null}
      <p className={`${ui.mono} m-0 break-all`}>{app.id} · {app.sha256}</p>
      <Field label="Motif, si vous refusez" value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
      <Wrong>{error}</Wrong>
      <div className="flex gap-3">
        <button type="button" className={`${ui.btn} max-sm:flex-1`} disabled={busy || !readSha}
          onClick={() => window.confirm(`Publier « ${app.name} » dans la boutique ?`) && void decide(true)}>
          Accepter
        </button>
        <button type="button" className={ui.btnGhost} disabled={busy || !note.trim()} onClick={() => void decide(false)}>Refuser</button>
      </div>
      {readSha ? null : <p className={`${ui.meta} m-0`}>Téléchargez et lisez le fichier avant de l’accepter.</p>}
    </article>
  );
}

function Boutique() {
  const apps = Route.useLoaderData();
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Boutique Kora</p>
          <h1 className={ui.pageTitle}>Applications à vérifier.</h1>
        </div>
        <p className={ui.meta}>{apps.length} en attente</p>
      </header>
      {apps.length === 0 ? <p className={ui.empty}>Rien à vérifier.</p> : apps.map((app) => <Proposal key={`${app.id} ${app.sha256}`} app={app} />)}
    </>
  );
}
