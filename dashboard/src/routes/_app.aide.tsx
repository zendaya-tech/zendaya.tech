import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useAction, Wrong } from "../components/action";
import { Field, read } from "../components/form";
import { useT } from "../i18n";
import { answerTicket, getTicket, getTickets, openTicket, type Conversation, type Ticket } from "../server/account";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/aide")({ component: Aide, loader: () => getTickets() });

function State({ ticket }: { ticket: Ticket }) {
  const t = useT();
  if (ticket.closed) return <span className={`${ui.badge} ${ui.rowState} bg-z-surface-2 text-z-muted`}>{t("Fermée")}</span>;
  return ticket.waiting ? <span className={`${ui.pillWarn} ${ui.rowState}`}>{t("En attente")}</span> : <span className={`${ui.pillOk} ${ui.rowState}`}>{t("Répondue")}</span>;
}

const Message = () => {
  const t = useT();
  return (
    <label className={ui.field}>
      <span className={ui.fieldLabel}>{t("Votre message")}</span>
      <textarea className={`${ui.input} py-3`} name="text" rows={4} required maxLength={4000} />
    </label>
  );
};

function Thread({ ticket, back }: { ticket: Conversation; back: () => void }) {
  const t = useT();
  const [shown, setShown] = useState(ticket);
  const { busy, error, run } = useAction();

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const text = read(event, "text");
    const next = await run(() => answerTicket({ data: { id: shown.id, text } }));
    if (!next) return;
    setShown(next);
    form.reset();
  }

  return (
    <section className={ui.section}>
      <button type="button" className={`${ui.btnText} self-start`} onClick={back}>← {t("Toutes mes demandes")}</button>
      <div className={`${ui.card} gap-5`}>
        <div className={ui.row}><h2 className={`${ui.listBody} m-0 text-[19px] font-[500] [overflow-wrap:anywhere]`}>{shown.subject}</h2><State ticket={shown} /></div>
        <ol className="m-0 grid list-none gap-3 p-0">
          {shown.messages.map((one, index) => (
            <li key={index} className={`grid max-w-[85%] gap-1 rounded-[20px] px-4 py-3 ${one.team ? "justify-self-start bg-z-surface-2" : "justify-self-end bg-z-violet/12"}`}>
              <span className="text-[12.5px] text-z-muted">{t(one.team ? "L’équipe Zendaya" : "Vous")} · {one.date}</span>
              <p className="m-0 text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{one.text}</p>
            </li>
          ))}
        </ol>
        <form className={ui.form} onSubmit={send}>
          <Message />
          <Wrong>{error}</Wrong>
          <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Envoyer")}</button>
        </form>
      </div>
    </section>
  );
}

function Aide() {
  const t = useT();
  const tickets = Route.useLoaderData();
  const [open, setOpen] = useState<Conversation | null>(null);
  const { busy, error, run } = useAction();

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = { subject: read(event, "subject"), text: read(event, "text") };
    setOpen((await run(() => openTicket({ data }))) ?? null);
  }

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>{t("Aide")}</p>
          <h1 className={ui.pageTitle}>{t("Comment pouvons-nous vous aider ?")}</h1>
        </div>
      </header>
      {open ? <Thread ticket={open} back={() => setOpen(null)} /> : (
        <>
          <section className={ui.section}>
            <h2 className={ui.sectionTitle}>{t("Nouvelle demande")}</h2>
            <form className={`${ui.card} gap-5`} onSubmit={create}>
              <Field label={t("Sujet")} name="subject" maxLength={120} />
              <Message />
              <p className={ui.note}>{t("La réponse arrive ici. N’écrivez jamais votre mot de passe.")}</p>
              <Wrong>{error}</Wrong>
              <button className={`${ui.btn} sm:justify-self-start`} disabled={busy}>{t("Envoyer")}</button>
            </form>
          </section>
          {tickets.length > 0 ? (
            <section className={ui.section}>
              <h2 className={ui.sectionTitle}>{t("Mes demandes")}</h2>
              <ul className={ui.list}>
                {tickets.map((ticket) => (
                  <li className={ui.listItem} key={ticket.id}>
                    <span className={ui.listBody}>
                      <span className={`${ui.listTitle} [overflow-wrap:anywhere]`}>{ticket.subject}</span>
                      <span className={ui.listText}>{ticket.date}</span>
                    </span>
                    <State ticket={ticket} />
                    <button type="button" className={ui.btnGhost} disabled={busy}
                      onClick={async () => setOpen((await run(() => getTicket({ data: { id: ticket.id } }))) ?? null)}>{t("Lire")}</button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
