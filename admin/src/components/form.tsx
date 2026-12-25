import type { ComponentProps, ReactNode } from "react";
import * as ui from "../ui";

export function Field({ label, hint, ...input }: { label: string; hint?: string } & ComponentProps<"input">) {
  return (
    <label className={`${ui.field} content-start`}>
      <span className={ui.fieldLabel}>{label}</span>
      <input className={`${ui.input} read-only:text-z-soft`} {...input} />
      {hint ? <span className={ui.meta}>{hint}</span> : null}
    </label>
  );
}

export function Lines({ label, hint, ...area }: { label: string; hint?: string } & ComponentProps<"textarea">) {
  return (
    <label className={`${ui.field} content-start`}>
      <span className={ui.fieldLabel}>{label}</span>
      <textarea className={`${ui.input} py-3 leading-relaxed`} rows={4} {...area} />
      {hint ? <span className={ui.meta}>{hint}</span> : null}
    </label>
  );
}

export function Tick({ children, ...input }: { children: ReactNode } & ComponentProps<"input">) {
  return (
    <label className="flex min-h-8 items-center gap-3 text-[14px] text-z-ink">
      <input type="checkbox" className="size-[18px] flex-none accent-z-cta" {...input} />
      <span>{children}</span>
    </label>
  );
}

/** Une ligne par valeur, dans une zone de texte. */
export const lines = (form: FormData, name: string) =>
  String(form.get(name) ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
