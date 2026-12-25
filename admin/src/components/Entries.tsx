import * as ui from "../ui";
import type { Entry } from "../server/admin";

export function Entries({ entries }: { entries: Entry[] }) {
  if (entries.length === 0) return <p className={ui.empty}>Rien pour l’instant.</p>;
  return (
    <ul className={ui.list}>
      {entries.map((entry) => (
        <li className={ui.listItem} key={entry.id}>
          <span className={`${ui.listBody} col-span-full`}>
            <span className={ui.listTitle}>{entry.action}</span>
            <span className={ui.listText}>
              {[entry.target === entry.actor ? "" : entry.target, entry.detail].filter(Boolean).join(" · ") || entry.actor}
            </span>
          </span>
          <span className={`${ui.meta} ${ui.rowState} col-span-full flex flex-wrap gap-x-3 md:grid md:justify-items-end md:text-right`}>
            <span>{entry.at}</span>
            <span>{entry.actor}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
