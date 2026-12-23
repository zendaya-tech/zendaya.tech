import * as ui from "../ui";
import { createFileRoute } from "@tanstack/react-router";
import { getAudit } from "../server/admin";

export const Route = createFileRoute("/journal")({
  component: Journal,
  loader: () => getAudit(),
});

function Journal() {
  const entries = Route.useLoaderData();

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>Journal</p>
          <h1 className={ui.pageTitle}>Ce qui s’est passé.</h1>
        </div>
      </header>

      <section className={ui.section}>
        <ul className={ui.list}>
          {entries.map((entry) => (
            <li className={ui.listItem} key={entry.id}>
              <span className={ui.listBody}>
                <strong>{entry.action}</strong>
                <span>{entry.actor}</span>
              </span>
              <span className={ui.meta}>{entry.at}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
