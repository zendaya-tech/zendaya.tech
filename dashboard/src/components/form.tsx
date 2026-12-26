import { useState, type ComponentProps, type FormEvent } from "react";
import { useT } from "../i18n";
import * as ui from "../ui";

export function Field({ label, ...input }: { label: string } & ComponentProps<"input">) {
  return (
    <label className={ui.field}>
      <span className={ui.fieldLabel}>{label}</span>
      <input className={ui.input} required {...input} />
    </label>
  );
}

/** Un mot de passe, qu'on peut relire avant de l'envoyer. */
export function Secret({ note, ...field }: { note?: string } & ComponentProps<typeof Field>) {
  const t = useT();
  const [seen, setSeen] = useState(false);
  return (
    <div className="grid gap-2">
      <Field {...field} type={seen ? "text" : "password"} />
      {note ? <p className="m-0 text-[13px] text-z-muted">{note}</p> : null}
      <label className={ui.tick}>
        <input type="checkbox" checked={seen} onChange={(event) => setSeen(event.target.checked)} />{t("Afficher le mot de passe")}
      </label>
    </div>
  );
}

export const read = (event: FormEvent<HTMLFormElement>, name: string) =>
  String(new FormData(event.currentTarget).get(name) ?? "");
