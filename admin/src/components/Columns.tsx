import { useState, type KeyboardEvent } from "react";
import * as ui from "../ui";

const figure = (value: number) => value.toLocaleString("fr-FR").replace(/\s/g, " ");
const compact = (value: number) => (value >= 1e6 ? `${figure(value / 1e6)} M` : value >= 10_000 ? `${figure(value / 1000)} k` : figure(value));

/** Un haut d'axe rond, et pair pour que la ligne du milieu tombe juste. */
function ceiling(max: number) {
  if (max <= 2) return 2;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((step) => step * unit).find((top) => top >= max && top % 2 === 0) ?? 10 * unit;
}

export type Point = { name: string; short: string; value: number };

/** Une seule mesure, une colonne par mois ou par jour. Souris, doigt ou flèches du clavier : le chiffre exact s'affiche. `whole` : au repos, ce total plutôt que la dernière colonne. */
export function Columns({ title, points, unit = "", now, whole }: { title: string; points: Point[]; unit?: string; now: string; whole?: number }) {
  const [at, setAt] = useState<number | null>(null);
  const last = points.length - 1;
  const top = ceiling(Math.max(...points.map((one) => one.value)));
  const shown = points[at ?? last];

  function move(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    setAt(Math.min(last, Math.max(0, (at ?? last) + step)));
  }

  return (
    <figure className={`${ui.card} m-0 gap-4`}>
      <figcaption className="grid gap-0.5">
        <span className={ui.cardLabel}>{title}</span>
        <span aria-live="polite" className="flex flex-wrap items-baseline gap-x-2">
          <strong className="text-[26px] leading-tight font-[500] text-z-ink">{figure(at === null && whole !== undefined ? whole : shown.value)}{unit}</strong>
          <span className={ui.meta}>{at === null ? now : shown.name}</span>
        </span>
      </figcaption>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-[11.5px] text-z-soft">
        <div className="flex h-[132px] flex-col justify-between text-right leading-none [&>*]:-translate-y-1/2 [&>:last-child]:translate-y-1/2" aria-hidden="true">
          <span>{compact(top)}</span><span>{compact(top / 2)}</span><span>0</span>
        </div>
        <div tabIndex={0} role="group" aria-label={`${title}. Flèches gauche et droite pour lire chaque valeur.`} onKeyDown={move}
          onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          className="relative flex h-[132px] items-stretch rounded-[4px] outline-offset-4">
          <span className="absolute inset-x-0 top-0 h-px bg-z-line" /><span className="absolute inset-x-0 top-1/2 h-px bg-z-line" />
          <span className="absolute inset-x-0 bottom-0 h-px bg-z-line-strong" />
          {points.map((one, index) => (
            <span key={one.name} onPointerEnter={() => setAt(index)} onPointerDown={() => setAt(index)} className={`relative flex flex-1 items-end justify-center ${points.length > 40 ? "px-[0.5px]" : "px-px"}`}>
              <span className={`w-full max-w-[24px] bg-z-violet ${points.length > 40 ? "rounded-t-[2px]" : "rounded-t-[4px]"} transition-opacity ${at !== null && at !== index ? "opacity-35" : ""}`}
                style={{ height: one.value === 0 ? 0 : `max(2px, ${(one.value / top) * 100}%)` }} />
            </span>
          ))}
        </div>
        <span />
        <div className="flex justify-between pt-2" aria-hidden="true"><span>{points[0].short}</span><span>{points[last].short}</span></div>
      </div>
    </figure>
  );
}

/** Les mêmes chiffres, en tableau. */
export function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className={`${ui.card} group`}>
      <summary className="cursor-pointer text-[14px] font-[520] text-z-violet">Voir les chiffres en tableau</summary>
      <div className="overflow-x-auto">
        <table className="mt-3 w-full border-collapse text-[13.5px] tabular-nums [&_td]:border-t [&_td]:border-z-line [&_td]:py-2 [&_td]:pr-4 [&_th]:py-2 [&_th]:pr-4 [&_th]:text-left [&_th]:font-[500] [&_th]:text-z-muted">
          <thead><tr>{head.map((one) => <th key={one} scope="col">{one}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row[0]}>{row.map((one, index) => <td key={index}>{typeof one === "number" ? figure(one) : one}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}
