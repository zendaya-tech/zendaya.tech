import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { whatsapp } from "../access";
import { useAction, Wrong } from "../components/action";
import { Bar, Choice } from "../components/Filters";
import { Lines, text } from "../components/form";
import { Pages } from "../components/Pages";
import {
  closeTicket, getLeads, getTicket, getTickets, removeLead, replyTicket, setLead,
  type Conversation, type Lead, type Ticket, type TicketState,
} from "../server/admin";
import * as ui from "../ui";

const STATES = [["attente", "Sans réponse"], ["fermees", "Fermées"], ["toutes", "Toutes"]] as const;
type View = { vue?: "projets"; state?: Exclude<TicketState, "ouvertes">; page?: number };

export const Route = createFileRoute("/_app/demandes")({
  component: Demandes,
  validateSearch: (search): View => ({
    ...(search.vue === "projets" ? { vue: "projets" as const } : {}),
    ...(STATES.some(([id]) => id === search.state) ? { state: search.state as View["state"] } : {}),
    ...(Number(search.page) > 0 ? { page: Math.trunc(Number(search.page)) } : {}),
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps: { vue, state, page } }) => (vue === "projets"
    ? { help: null, projects: await getLeads({ data: { page } }) }
    : { help: await getTickets({ data: { state, page } }), projects: null }),
});

function State({ ticket }: { ticket: Ticket }) {
  if (ticket.closed) return <span className={`${ui.badge} ${ui.rowState} bg-z-surface-2 text-z-muted`}>Fermée</span>;
  return ticket.waiting ? <span className={`${ui.pillWarn} ${ui.rowState}`}>À répondre</span> : <span className={`${ui.pillOk} ${ui.rowState}`}>Répondue</span>;
}

function Thread({ ticket, back }: { ticket: Conversation; back: () => void }) {
  const [shown, setShown] = useState(ticket);
  const { busy, error, run } = useAction();

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const wanted = text(new FormData(form), "text");
    const next = await run(() => replyTicket({ data: { id: shown.id, text: wanted } }));
    if (!next) return;
    setShown(next);
    form.reset();
  }

  return (
    <section className={ui.section}>
      <button type="button" className={`${ui.btnText} self-start`} onClick={back}>← Toutes les demandes</button>
      <div className={`${ui.card} gap-5`}>
        <div className={ui.row}>
          <span className={ui.listBody}>
            <h2 className="m-0 text-[19px] font-[500] [overflow-wrap:anywhere]">{shown.subject}</h2>
            <span className={ui.listText}>
              <Link className={ui.link} to="/utilisateurs/$id" params={{ id: String(shown.user.id) }}>{shown.user.name}</Link> · {shown.user.email}
            </span>
          </span>
          <State ticket={shown} />
        </div>
        <ol className="m-0 grid list-none gap-3 p-0">
          {shown.messages.map((one, index) => (
            <li key={index} className={`grid max-w-[85%] gap-1 rounded-[20px] px-4 py-3 ${one.team ? "justify-self-end bg-z-violet/12" : "justify-self-start bg-z-surface-2"}`}>
              <span className="text-[12.5px] text-z-muted">{one.team ? "L’équipe" : shown.user.name} · {one.date}</span>
              <p className="m-0 text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{one.text}</p>
            </li>
          ))}
        </ol>
        <form className="grid gap-4" onSubmit={send}>
          <Lines label="Votre réponse" name="text" required maxLength={4000} hint="La personne reçoit un e-mail et lit la réponse dans son compte." />
          <Wrong>{error}</Wrong>
          <div className="flex flex-wrap gap-3">
            <button className={ui.btn} disabled={busy}>Répondre</button>
            {shown.closed ? null : (
              <button type="button" className={ui.btnGhost} disabled={busy}
                onClick={async () => { const next = await run(() => closeTicket({ data: { id: shown.id } })); if (next) setShown(next); }}>Fermer la demande</button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}

/** « 6 72 00 59 34 » ou une adresse : ce que la personne a écrit devient un lien. */
function Contact({ lead }: { lead: Lead }) {
  const digits = lead.contact.replace(/\D/g, "");
  if (lead.contact.includes("@")) return <a className={ui.btnGhost} href={`mailto:${encodeURIComponent(lead.contact.trim())}`}>Écrire</a>;
  if (digits.length < 9) return null;
  const phone = digits.length === 9 ? `237${digits}` : digits.replace(/^00/, "");
  return (
    <a className={ui.btnGhost} href={whatsapp(phone, "Bonjour, ici Zendaya Technology. Vous nous avez parlé de votre projet sur zendaya.tech.")} target="_blank" rel="noopener noreferrer">WhatsApp</a>
  );
}

function Project({ lead }: { lead: Lead }) {
  const { busy, error, run } = useAction();
  return (
    <article className={`${ui.card} gap-3`}>
      <h2 className={`${ui.listTitle} m-0 flex flex-wrap items-center gap-3`}>{lead.name}{lead.done ? <span className={ui.pillOk}>Traité</span> : <span className={ui.pillWarn}>À rappeler</span>}</h2>
      <p className="m-0 text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{lead.need}</p>
      <span className={ui.listText}>{[lead.contact, lead.budget, lead.deadline, lead.date].filter(Boolean).join(" · ")}</span>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-2.5">
        <Contact lead={lead} />
        <button type="button" className={ui.btnGhost} disabled={busy} onClick={() => void run(() => setLead({ data: { id: lead.id, done: !lead.done } }))}>{lead.done ? "À reprendre" : "Marquer traité"}</button>
        <button type="button" className={`${ui.btnGhost} text-z-danger!`} disabled={busy}
          onClick={() => window.confirm(`Effacer le projet de ${lead.name} ? Rien ne pourra être récupéré.`) && void run(() => removeLead({ data: { id: lead.id } }))}>Effacer</button>
      </div>
    </article>
  );
}

function Demandes() {
  const { help, projects } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [open, setOpen] = useState<Conversation | null>(null);
  const { busy, error, run } = useAction();
  const tab = (on: boolean) => `${ui.chip} ${on ? "border-z-violet bg-z-violet/10 text-z-violet" : ""}`;

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Demandes</p>
          <h1 className={ui.pageTitle}>Ce qu’on nous écrit.</h1>
        </div>
      </header>
      <Bar>
        <Link className={tab(help !== null)} to="/demandes" search={{}} onClick={() => setOpen(null)}>Aide</Link>
        <Link className={tab(projects !== null)} to="/demandes" search={{ vue: "projets" }} onClick={() => setOpen(null)}>Projets du site</Link>
        {help && !open ? <Choice label="État" value={search.state} all="Ouvertes" options={STATES} onPick={(state) => void navigate({ search: { state: state as View["state"] } })} /> : null}
      </Bar>
      <Wrong>{error}</Wrong>

      {help && open ? <Thread key={open.id} ticket={open} back={() => setOpen(null)} /> : null}
      {help && !open ? (help.tickets.length === 0 ? <p className={ui.empty}>Aucune demande ici.</p> : (
        <ul className={ui.list}>
          {help.tickets.map((ticket) => (
            <li className={ui.listItem} key={ticket.id}>
              <span className={ui.listBody}>
                <span className={`${ui.listTitle} [overflow-wrap:anywhere]`}>{ticket.subject}</span>
                <span className={ui.listText}>{ticket.user.name} · {ticket.date}</span>
              </span>
              <State ticket={ticket} />
              <button type="button" className={ui.btnGhost} disabled={busy} aria-label={`Lire : ${ticket.subject}`}
                onClick={async () => setOpen((await run(() => getTicket({ data: { id: ticket.id } }))) ?? null)}>Lire</button>
            </li>
          ))}
        </ul>
      )) : null}
      {projects ? (projects.leads.length === 0 ? <p className={ui.empty}>Aucun projet reçu pour l’instant.</p> : projects.leads.map((lead) => <Project key={lead.id} lead={lead} />)) : null}

      {open ? null : (
        <Pages page={search.page ?? 0} pages={(help ?? projects)!.pages}
          link={(page, look, label) => <Link className={look} to="/demandes" search={{ ...search, page }}>{label}</Link>} />
      )}
    </>
  );
}
