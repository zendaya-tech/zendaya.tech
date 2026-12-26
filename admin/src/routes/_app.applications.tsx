import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useAction, Wrong } from "../components/action";
import { Field, lines, Lines, text, Tick } from "../components/form";
import { shrink } from "../components/logo";
import { getClients, removeClient, saveClient, type Client } from "../server/admin";

export const Route = createFileRoute("/_app/applications")({
  component: Applications,
  loader: () => getClients(),
});

const SCOPES = [
  ["openid", "Identifier la personne"],
  ["profile", "Son nom et sa photo"],
  ["email", "Son adresse e-mail"],
] as const;

function Editor({ client, close }: { client: Client | null; close: () => void }) {
  const { busy, error, run } = useAction();
  const [logo, setLogo] = useState(client?.logo ?? "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = {
      isNew: client === null,
      id: client?.id ?? text(form, "id"),
      name: text(form, "name"), about: text(form, "about"), logo,
      redirects: lines(form, "redirects"), scopes: form.getAll("scopes").map(String),
      disabled: form.has("disabled"),
    };
    if (await run(async () => (await saveClient({ data }), true))) close();
  }
  async function remove() {
    if (!client || !window.confirm(`Supprimer ${client.name} ? ${client.accounts} compte(s) en seront déconnectés.`)) return;
    if (await run(async () => (await removeClient({ data: { id: client.id } }), true))) close();
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom affiché" name="name" defaultValue={client?.name} required maxLength={60} autoFocus />
        <Field label="Identifiant (client_id)" name="id" defaultValue={client?.id} readOnly={client !== null}
          required pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" placeholder="forge-web" hint={client ? undefined : "Ne se change plus ensuite."} />
      </div>
      <Field label="À quoi elle sert" name="about" defaultValue={client?.about} maxLength={200} />
      <div className="flex flex-wrap items-center gap-4">
        {logo ? <img src={logo} alt="" width={48} height={48} className="size-12 rounded-[12px] object-contain" /> : <span className={ui.meta}>Aucun logo</span>}
        <label className={`${ui.btnGhost} focus-within:outline-2`}>
          {logo ? "Changer le logo" : "Ajouter un logo"}
          <input type="file" accept="image/png,image/jpeg" className="sr-only" disabled={busy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void run(async () => setLogo(await shrink(file)));
          }} />
        </label>
        {logo ? <button type="button" className={ui.btnGhost} onClick={() => setLogo("")}>Retirer</button> : null}
        <span className={ui.meta}>Montré à la personne au moment de la connexion.</span>
      </div>
      <Lines label="Adresses de retour, une par ligne" name="redirects" rows={3} required
        defaultValue={client?.redirects.join("\n")} placeholder="https://forge.domilix.com/auth/callback" />
      <fieldset className="m-0 grid gap-1 border-0 p-0">
        <legend className={`${ui.fieldLabel} mb-1 p-0`}>Ce qu’elle peut demander</legend>
        {SCOPES.map(([id, label]) => (
          <Tick key={id} name="scopes" value={id} defaultChecked={client ? client.scopes.includes(id) : true}>
            {label} <span className={ui.mono}>{id}</span>
          </Tick>
        ))}
      </fieldset>
      {client ? <Tick name="disabled" defaultChecked={client.disabled}>Désactivée : plus personne ne peut s’y connecter</Tick> : null}
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-3">
        <button className={ui.btn} disabled={busy}>{client ? "Enregistrer" : "Déclarer"}</button>
        <button type="button" className={ui.btnGhost} onClick={close}>Annuler</button>
        {client ? <button type="button" className={`${ui.btnGhost} ml-auto text-z-danger!`} disabled={busy} onClick={remove}>Supprimer</button> : null}
      </div>
    </form>
  );
}

function Applications() {
  const clients = Route.useLoaderData();
  const [editing, setEditing] = useState<string | null>(null);
  const close = () => setEditing(null);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Applications externes</p>
          <h1 className={ui.pageTitle}>Se connecter avec Zendaya.</h1>
        </div>
        <button type="button" className={`${ui.btn} max-sm:w-full`} onClick={() => setEditing("+")}>Déclarer une application</button>
      </header>
      <p className={`${ui.note} max-w-[64ch]`}>
        Seules les applications déclarées ici peuvent demander une connexion avec
        un compte Zendaya, et seulement vers leurs adresses de retour.
      </p>

      {editing === "+" ? <Editor client={null} close={close} /> : null}
      {clients.length === 0 && editing === null ? <p className={ui.empty}>Aucune application déclarée.</p> : null}
      {clients.map((client) => editing === client.id ? (
        <Editor key={client.id} client={client} close={close} />
      ) : (
        <article className={`${ui.card} grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4`} key={client.id}>
          <div className="grid min-w-0 gap-1.5">
            <h2 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3`}>
              {client.logo ? <img src={client.logo} alt="" width={28} height={28} className="size-7 rounded-[8px] object-contain" /> : null}
              {client.name}
              {client.disabled ? <span className={ui.pillWarn}>Désactivée</span> : null}
            </h2>
            {client.about ? <p className={ui.note}>{client.about}</p> : null}
            <span className={ui.mono}>{client.id}</span>
            {client.redirects.map((one) => <span className={`${ui.mono} break-all`} key={one}>{one}</span>)}
            <span className={ui.listText}>
              {client.scopes.join(", ")} · {client.accounts} compte{client.accounts > 1 ? "s" : ""}
            </span>
          </div>
          <button type="button" className={`${ui.btnGhost} justify-self-start`} onClick={() => setEditing(client.id)} aria-label={`Modifier ${client.name}`}>Modifier</button>
        </article>
      ))}
    </>
  );
}
