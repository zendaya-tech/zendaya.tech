import * as ui from "../ui";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useAction, Wrong } from "../components/action";
import { can } from "../access";
import { Field, text, Tick } from "../components/form";
import { shrink } from "../components/logo";
import { readBase64 } from "../components/photo";
import { getSubmissionFile, getSubmissions, judge, type Submission } from "../server/admin";
import { publishAddon, removeAddon, type Addon } from "../server/store";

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

const MAX_ZIP = 5_000_000;

/** Ajouter un addon, ou en envoyer une nouvelle version : le fichier part à chaque fois. */
function Editor({ addon, close }: { addon: Addon | null; close: () => void }) {
  const { busy, error, run } = useAction();
  const [icon, setIcon] = useState(addon?.icon ?? "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("zip") as File;
    const published = await run(async () => {
      if (file.size > MAX_ZIP) throw new Error("Une archive .zip de 5 Mo au plus.");
      await publishAddon({ data: {
        id: addon?.id ?? text(form, "id"), name: text(form, "name"), about: text(form, "about"), version: text(form, "version"),
        price: Number(text(form, "price")), types: form.getAll("types").map(String), color: form.has("tinted") ? text(form, "color") : "", icon, zip: await readBase64(file),
      } });
      return true;
    });
    if (published) close();
  }
  const pick = async (file: File) => setIcon(file.type === "image/svg+xml" ? (await file.text()).replace(/^[\s\S]*?(?=<svg)/, "") : await shrink(file));

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom" name="name" defaultValue={addon?.name} required maxLength={60} />
        <Field label="Identifiant" name="id" defaultValue={addon?.id} readOnly={addon !== null} required pattern="[a-z0-9\-]{1,60}"
          hint={addon ? undefined : "Le dossier de l’addon, comme « notes-rapides ». Ne se change plus."} />
        <Field label="Version" name="version" defaultValue={addon?.version} required maxLength={20} placeholder="1.0" />
        <Field label="Prix, en FCFA" name="price" type="number" min={0} max={500000} step={5} defaultValue={addon?.price ?? 0} required hint="Zéro : gratuit." />
      </div>
      <Field label="En une phrase" name="about" defaultValue={addon?.about} maxLength={300} />
      <fieldset className="m-0 flex flex-wrap gap-x-6 gap-y-1 border-0 p-0">
        <legend className={`${ui.fieldLabel} mb-1 p-0`}>C’est</legend>
        <Tick name="types" value="app" defaultChecked={addon ? addon.types.includes("app") : true}>Une application</Tick>
        <Tick name="types" value="theme" defaultChecked={addon?.types.includes("theme")}>Un thème</Tick>
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className={`${ui.btnGhost} focus-within:outline-2`}>
          {icon ? "Changer l’icône" : "Choisir une icône"}
          <input type="file" accept="image/svg+xml,image/png" className="sr-only" disabled={busy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void run(() => pick(file));
          }} />
        </label>
        {icon ? <Icon icon={icon} /> : null}
        <Tick name="tinted" defaultChecked={Boolean(addon?.color)}>Couleur de fond</Tick>
        <input type="color" name="color" aria-label="Couleur de fond" defaultValue={addon?.color || "#5b32ce"} className="h-10 w-14 cursor-pointer rounded-[8px] border border-z-line-strong bg-transparent p-1" />
      </div>
      <label className={ui.field}>
        <span className={ui.fieldLabel}>Fichier .zip de l’addon</span>
        <input type="file" name="zip" accept=".zip" required className={`${ui.input} py-2`} />
        <span className={ui.meta}>5 Mo au plus. Publié tout de suite : essayez-le dans Kora avant.</span>
      </label>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-3">
        <button className={ui.btn} disabled={busy}>{addon ? "Publier la nouvelle version" : "Publier"}</button>
        <button type="button" className={ui.btnGhost} onClick={close}>Annuler</button>
      </div>
    </form>
  );
}

/** Dans une balise img : un SVG venu d’ailleurs n’y exécute rien. */
const Icon = ({ icon }: { icon: string }) => (
  <img src={icon.startsWith("<svg") ? `data:image/svg+xml,${encodeURIComponent(icon.includes("xmlns=") ? icon : icon.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'))}` : icon} alt="" className="size-9 rounded-[9px] object-contain" />
);

function Boutique() {
  const { apps, live } = Route.useLoaderData();
  const mayEdit = can(getRouteApi("/_app").useLoaderData().operator, null);
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState<string | null>(null);
  const close = () => setEditing(null);
  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Addons Kora</p>
          <h1 className={ui.pageTitle}>La boutique dans Kora.</h1>
        </div>
        {mayEdit ? <button type="button" className={`${ui.btn} max-sm:w-full`} onClick={() => setEditing("+")}>Ajouter un addon</button> : null}
      </header>
      {editing === "+" ? <Editor addon={null} close={close} /> : null}

      <section className={ui.section} aria-labelledby="attente">
        <h2 className={ui.sectionTitle} id="attente">À vérifier ({apps.length})</h2>
        {apps.length === 0 ? <p className={ui.empty}>Rien à vérifier.</p> : apps.map((app) => <Proposal key={`${app.id} ${app.sha256}`} app={app} />)}
      </section>

      <section className={ui.section} aria-labelledby="en-ligne">
        <h2 className={ui.sectionTitle} id="en-ligne">En ligne ({live.length})</h2>
        <Wrong>{error}</Wrong>
        {live.length === 0 ? <p className={ui.empty}>Aucun addon en ligne.</p> : live.map((one) => editing === one.id ? <Editor key={one.id} addon={one} close={close} /> : (
          <article className={ui.card} key={one.id}>
            <h3 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3`}>
              {one.icon ? <Icon icon={one.icon} /> : null}
              {one.name}{one.version ? ` · ${one.version}` : ""}
            </h3>
            {one.about ? <p className={ui.note}>{one.about}</p> : null}
            <p className={`${ui.meta} m-0`}>
              {one.author} · {one.price === 0 ? "gratuit" : `${one.price.toLocaleString("fr-FR")} FCFA`}{one.sales > 0 ? ` · ${one.sales} vente${one.sales > 1 ? "s" : ""}` : ""}{one.fixed ? " · livré avec le serveur, il se change dans son dossier" : ""}
            </p>
            {mayEdit && !one.fixed ? (
              <div className="flex flex-wrap gap-3">
                {one.ours ? <button type="button" className={ui.btnGhost} onClick={() => setEditing(one.id)} aria-label={`Nouvelle version de ${one.name}`}>Nouvelle version</button> : null}
                <button type="button" className={ui.btnGhost} disabled={busy} aria-label={`Retirer ${one.name}`}
                  onClick={() => window.confirm(`Supprimer « ${one.name} » de la boutique de Kora ? Le fichier est effacé.`) && void run(() => removeAddon({ data: { id: one.id } }))}>Retirer</button>
              </div>
            ) : null}
          </article>
        ))}
      </section>
    </>
  );
}
