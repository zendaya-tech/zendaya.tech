import type { ReactNode } from "react";
import * as ui from "../ui";

export type Share = { name: string; value: number; told: ReactNode };

/** Des parts comparées sur la même ligne de départ. `told` : le chiffre, écrit en toutes lettres. */
export function Shares({ title, rows, empty }: { title: string; rows: Share[]; empty: string }) {
  const top = Math.max(1, ...rows.map((row) => row.value));
  return (
    <div className={`${ui.card} gap-4`}>
      <h3 className={`${ui.cardLabel} m-0 font-[400]`}>{title}</h3>
      {rows.length === 0 ? <p className={`${ui.listText} m-0`}>{empty}</p> : (
        <ul className="m-0 grid list-none gap-3.5 p-0">
          {rows.map((row, index) => (
            <li key={index} className="grid gap-1.5">
              <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-[14px]">
                <span className="min-w-0 font-[500] text-z-ink [overflow-wrap:anywhere]">{row.name}</span>
                <span className="text-z-muted tabular-nums">{row.told}</span>
              </span>
              <span className="h-2 overflow-hidden rounded-r-[4px] bg-z-surface-2" aria-hidden="true">
                <span className="block h-full rounded-r-[4px] bg-z-violet" style={{ width: row.value === 0 ? 0 : `max(3px, ${(row.value / top) * 100}%)` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
