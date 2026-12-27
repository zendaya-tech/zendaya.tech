import { useRef, useState, type ComponentProps, type FormEvent } from "react";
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

/** Les mêmes règles que l'API (readNewPassword), cochées pendant la frappe. */
const RULES: [text: string, ok: (password: string, again: string) => boolean][] = [
  ["10 caractères ou plus", (password) => password.length >= 10],
  ["Au moins une lettre", (password) => /\p{L}/u.test(password)],
  ["Au moins un chiffre, un signe ou un espace", (password) => /[^\p{L}]/u.test(password)],
  ["Les deux sont identiques", (password, again) => password !== "" && password === again],
];

/** Choisir un mot de passe : deux fois, avec ses règles. Le formulaire ne part pas avant qu'elles soient suivies. */
export function NewPassword({ label, name = "password", autoFocus }: { label: string; name?: string; autoFocus?: boolean }) {
  const t = useT();
  const [seen, setSeen] = useState(false);
  const [typed, setTyped] = useState(["", ""]);
  const first = useRef<HTMLInputElement>(null);
  const second = useRef<HTMLInputElement>(null);
  const kept = RULES.map(([, ok]) => ok(typed[0], typed[1]));
  function check() {
    const [password, again] = [first.current!.value, second.current!.value];
    const good = RULES.slice(0, 3).every(([, ok]) => ok(password, again));
    first.current!.setCustomValidity(password === "" || good ? "" : t("Ce mot de passe ne suit pas encore toutes les règles."));
    second.current!.setCustomValidity(again === "" || again === password ? "" : t("Les deux mots de passe ne sont pas les mêmes."));
    setTyped([password, again]);
  }
  const both = { type: seen ? "text" : "password", autoComplete: "new-password", maxLength: 200, onInput: check };
  return (
    <div className="grid gap-4">
      <Field {...both} ref={first} label={label} name={name} minLength={10} autoFocus={autoFocus} aria-describedby={`${name}-regles`} />
      <Field {...both} ref={second} label={t("Le même, encore une fois")} name={`${name}-again`} />
      <ul id={`${name}-regles`} className="m-0 grid list-none gap-1 p-0 text-[13.5px]">
        {RULES.map(([text], index) => (
          <li key={text} className={`flex gap-2.5 ${kept[index] ? "text-z-ink" : "text-z-muted"}`}>
            <span className={`w-4 flex-none text-center ${kept[index] ? "font-[700] text-z-violet" : ""}`} aria-hidden="true">{kept[index] ? "✓" : "○"}</span>
            {t(text)}<span className="sr-only">{t(kept[index] ? "fait" : "à faire")}</span>
          </li>
        ))}
      </ul>
      <label className={ui.tick}>
        <input type="checkbox" checked={seen} onChange={(event) => setSeen(event.target.checked)} />{t("Afficher le mot de passe")}
      </label>
    </div>
  );
}

export const read = (event: FormEvent<HTMLFormElement>, name: string) =>
  String(new FormData(event.currentTarget).get(name) ?? "");
