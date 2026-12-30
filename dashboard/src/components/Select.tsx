import { Description, Field, Label, Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/react";
import type { ReactNode } from "react";
import * as ui from "../ui";

export type Option = { value: string; name: string; hint?: string; mark?: ReactNode };

/**
 * Une liste déroulante. Avec `name`, elle part avec son formulaire ; avec
 * `value` et `onPick`, la page tient le choix. Sans `label`, elle prend la
 * taille d'un filtre et `aria` la nomme.
 */
export function Select({ label, aria, hint, name, value, defaultValue, options, onPick, disabled, className = "" }: {
  label?: string; aria?: string; hint?: string; name?: string; value?: string; defaultValue?: string; options: readonly Option[];
  onPick?: (value: string) => void; disabled?: boolean; className?: string;
}) {
  const list = (
    <Listbox name={name} value={value} defaultValue={value === undefined ? defaultValue ?? options[0]?.value ?? "" : undefined} onChange={onPick} disabled={disabled}>
      <ListboxButton aria-label={label ? undefined : aria} className={`${ui.input} ${label ? "" : "min-h-10! px-3.5! text-[14px]! max-sm:flex-1"} group flex w-full min-w-0 cursor-pointer items-center justify-between gap-3 text-left hover:bg-z-surface-2/60 data-disabled:cursor-default data-disabled:opacity-50 data-open:border-z-violet ${label ? "" : "sm:w-auto"} ${className}`}>
        {({ value: chosen }) => {
          const one = options.find((option) => option.value === chosen) ?? options[0];
          return (
            <>
              <span className="flex min-w-0 items-center gap-2.5">{one?.mark}<span className={ui.truncate}>{one?.name ?? "—"}</span></span>
              <svg className="size-4 flex-none stroke-z-soft transition-transform group-data-open:rotate-180" viewBox="0 0 16 16" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
            </>
          );
        }}
      </ListboxButton>
      <ListboxOptions transition anchor={{ to: "bottom start", gap: 6, padding: 12 }} className={`${ui.floating} max-h-72! min-w-(--button-width) max-w-[calc(100vw-24px)]`}>
        {options.map((one) => (
          <ListboxOption key={one.value} value={one.value} className={`${ui.floatingItem} group`}>
            {one.mark}
            <span className="grid min-w-0 flex-1 gap-0.5"><span className="group-data-selected:font-[600]">{one.name}</span>{one.hint ? <span className="text-[12.5px] text-z-muted">{one.hint}</span> : null}</span>
            <svg className="invisible size-4 flex-none stroke-z-violet group-data-selected:visible" viewBox="0 0 16 16" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  );
  if (!label) return list;
  return (
    <Field className={`${ui.field} content-start`} disabled={disabled}>
      <Label className={ui.fieldLabel}>{label}</Label>
      {list}
      {hint ? <Description className={ui.meta}>{hint}</Description> : null}
    </Field>
  );
}
