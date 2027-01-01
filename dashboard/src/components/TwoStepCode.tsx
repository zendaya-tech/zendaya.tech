import { useEffect, useId, useRef, useState } from "react";
import * as ui from "../ui";
import { Field } from "./form";

/**
 * Six cases pour un code à six chiffres. Dessous, un seul champ : coller le
 * code, l'effacer ou le laisser remplir par le téléphone marche comme partout.
 * Le même fichier existe dans dashboard/ et admin/ : corriger les deux.
 */
export function SixDigits({ label, name, wrong, autoFocus }: { label: string; name: string; wrong?: string | null; autoFocus?: boolean }) {
  const [typed, setTyped] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  // Un code refusé ne se corrige pas : on repart de la première case.
  useEffect(() => {
    if (!wrong) return;
    setTyped("");
    field.current?.focus();
  }, [wrong]);

  return (
    <div className={ui.field}>
      <label className={ui.fieldLabel} htmlFor={id}>{label}</label>
      <span className="group relative grid max-w-[380px] grid-cols-6 gap-2 sm:gap-2.5">
        <input ref={field} id={id} name={name} value={typed} required autoFocus={autoFocus} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" title={label} aria-invalid={wrong ? true : undefined}
          onChange={(event) => setTyped(event.target.value.replace(/\D/g, "").slice(0, 6))}
          // On écrit toujours à la suite, où que la personne ait touché.
          onSelect={({ currentTarget: one }) => { if (one.selectionStart === one.selectionEnd && one.selectionEnd !== one.value.length) one.setSelectionRange(one.value.length, one.value.length); }}
          className="absolute inset-0 z-10 size-full cursor-text border-0 bg-transparent p-0 text-[16px] caret-transparent outline-none [-webkit-text-fill-color:transparent] selection:bg-transparent [&:-webkit-autofill]:[transition:background-color_99999s]" />
        {Array.from({ length: 6 }, (_, index) => {
          const next = index === Math.min(typed.length, 5);
          return (
            <span key={index} aria-hidden="true"
              className={`grid h-14 place-items-center rounded-[14px] border bg-z-surface text-[24px] font-[500] tabular-nums text-z-ink transition-[border-color,box-shadow] sm:h-[60px] ${wrong && !typed ? "border-z-danger" : typed[index] ? "border-z-violet" : "border-z-line-strong"} ${next ? "group-focus-within:border-z-violet group-focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-z-violet)_22%,transparent)]" : ""}`}>
              {typed[index] ?? (next ? <span className="hidden h-6 w-0.5 rounded-full bg-z-violet group-focus-within:block motion-safe:animate-pulse" /> : null)}
            </span>
          );
        })}
      </span>
    </div>
  );
}

/** La seconde étape d'une connexion : le code du téléphone, ou un code de secours. `say` traduit. */
export function TwoStepCode({ wrong, say = (text) => text }: { wrong: string | null; say?: (text: string) => string }) {
  const [rescue, setRescue] = useState(false);
  return (
    <>
      <p className={ui.note}>{say(rescue ? "Entrez un des codes de secours gardés en activant la double authentification." : "Ouvrez votre application d’authentification et entrez le code à six chiffres.")}</p>
      {rescue ? <Field label={say("Code de secours")} name="otp" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={20} required autoFocus />
        : <SixDigits label={say("Code")} name="otp" wrong={wrong} autoFocus />}
      <button type="button" className={`${ui.btnText} self-start`} onClick={() => setRescue(!rescue)}>{say(rescue ? "Utiliser mon téléphone" : "Téléphone perdu ? Utiliser un code de secours")}</button>
    </>
  );
}
