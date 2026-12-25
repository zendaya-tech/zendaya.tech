import type { ComponentProps, FormEvent } from "react";
import * as ui from "../ui";

export function Field({ label, ...input }: { label: string } & ComponentProps<"input">) {
  return (
    <label className={ui.field}>
      <span className={ui.fieldLabel}>{label}</span>
      <input className={ui.input} required {...input} />
    </label>
  );
}

export const read = (event: FormEvent<HTMLFormElement>, name: string) =>
  String(new FormData(event.currentTarget).get(name) ?? "");
