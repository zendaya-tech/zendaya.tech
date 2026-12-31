import { useState, type KeyboardEvent } from "react";
import type { Week } from "../server/figures";
import * as ui from "../ui";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const HOURS = 24;
const figure = (value: number) => value.toLocaleString("fr-FR").replace(/\s/g, " ");
const moment = (at: number) => `${DAYS[Math.floor(at / HOURS)]}, de ${at % HOURS} h à ${(at % HOURS) + 1} h`;

/** La semaine, heure par heure : plus c'est foncé, plus il se passe de choses. Souris, doigt ou flèches du clavier. */
export function Rhythm({ title, week, one, more, empty = "Rien pour l’instant.", note }: { title: string; week: Week; one: string; more: string; empty?: string; note?: string }) {
  const [at, setAt] = useState<number | null>(null);
  const all = week.flat();
  const top = Math.max(...all);
  const best = all.indexOf(top);
  const shown = at ?? best;

  function move(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -HOURS, ArrowDown: HOURS }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    setAt(Math.min(all.length - 1, Math.max(0, shown + step)));
  }

  return (
    <figure className={`${ui.card} m-0 min-w-0 gap-4`}>
      <figcaption className="grid gap-0.5">
        <span className={ui.cardLabel}>{title}</span>
        {top === 0 ? <span className={ui.listText}>{empty}</span> : (
          <span aria-live="polite" className="flex flex-wrap items-baseline gap-x-2">
            <strong className="text-[19px] leading-tight font-[500] text-z-ink">{moment(shown)}</strong>
            <span className={ui.meta}>{figure(all[shown])} {all[shown] > 1 ? more : one}{at === null ? ", le moment le plus actif" : ""}</span>
          </span>
        )}
      </figcaption>
      {top === 0 ? null : (
        <div tabIndex={0} role="group" aria-label={`${title}. Flèches du clavier pour lire chaque heure.`} onKeyDown={move}
          onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          className="grid grid-cols-[auto_repeat(24,minmax(0,1fr))] gap-0.5 rounded-[4px] text-[11.5px] leading-none text-z-soft outline-offset-4">
          {week.map((hours, day) => [
            <span key={DAYS[day]} className="self-center pr-1.5" aria-hidden="true">{DAYS[day].slice(0, 3)}</span>,
            ...hours.map((value, hour) => {
              const cell = day * HOURS + hour;
              return (
                <span key={cell} onPointerEnter={() => setAt(cell)} onPointerDown={() => setAt(cell)}
                  className={`h-5 rounded-[3px] ${at === cell ? "outline-2 outline-z-ink" : ""}`}
                  // Une seule teinte. Dès la première fois, la case se distingue du vide.
                  style={{ background: value === 0 ? "var(--color-z-surface-2)" : `color-mix(in oklab, var(--color-z-violet) ${Math.round(25 + (75 * value) / top)}%, var(--color-z-surface-2))` }} />
              );
            }),
          ])}
          <span />
          {[0, 6, 12, 18].map((hour) => <span key={hour} className="col-span-6 pt-1" aria-hidden="true">{hour} h</span>)}
        </div>
      )}
      {note ? <p className={`${ui.meta} m-0`}>{note}</p> : null}
    </figure>
  );
}
