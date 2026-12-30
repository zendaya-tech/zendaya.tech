import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "../i18n";
import { METHODS } from "../methods";
import type { Method, OpenMethod, PayState } from "../server/account";
import * as ui from "../ui";

export function PayMethods({ methods, value, name, onPick }: { methods: OpenMethod[]; value: Method | undefined; name: string; onPick: (method: Method) => void }) {
  const t = useT();
  return (
    <fieldset className="m-0 grid gap-2 border-0 p-0">
      <legend className={`${ui.fieldLabel} mb-2 p-0`}>{t("Moyen de paiement")}</legend>
      <div className="grid gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
        {methods.map((one) => (
          <label key={one.id} className="flex min-h-13 cursor-pointer items-center gap-3 rounded-[16px] border border-z-line-strong px-4 text-[14.5px] font-[520] text-z-ink transition-colors hover:bg-z-surface-2 has-checked:border-z-violet has-checked:bg-z-violet/10 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-z-violet">
            <input type="radio" className="sr-only" name={name} value={one.id} checked={value === one.id} onChange={() => onPick(one.id)} />
            <span className="size-4 flex-none rounded-full" style={{ background: METHODS[one.id].color }} aria-hidden="true" />
            {t(METHODS[one.id].name)}{one.test ? ` (${t("Essai").toLowerCase()})` : ""}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Le numéro qui paie, sans l'indicatif. */
export const localPhone = (phone: string) => (/^2376\d{8}$/.test(phone) ? phone.slice(3) : "");
const spaced = (phone: string) => phone.replace(/\D/g, "").slice(-9).replace(/^(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4 $5");

export function PayPhone({ value, onChange, label }: { value: string; onChange: (value: string) => void; label?: string }) {
  const t = useT();
  return (
    <label className={ui.field}>
      <span className={ui.fieldLabel}>{label ?? t("Numéro qui paie")}</span>
      <span className={`${ui.input} flex items-center gap-3 focus-within:border-z-violet`}>
        <span className="flex-none text-z-muted">+237</span>
        <input className="min-h-11 w-full min-w-0 border-0 bg-transparent p-0 text-inherit outline-none" type="tel" inputMode="tel" autoComplete="tel-national" required
          pattern="[\s.\-]*(\+?237)?[\s.\-]*6([\s.\-]*[0-9]){8}[\s.\-]*" title={t("Neuf chiffres, et il commence par 6.")} placeholder="6 72 00 00 00"
          value={value} onChange={(event) => onChange(event.target.value)} />
      </span>
    </label>
  );
}

const EVERY = 4_000;
/** Une demande Mobile Money expire en quelques minutes : au-delà, on n'interroge plus tout seul. */
const LONG = 5 * 60_000;

/** La demande est partie sur le téléphone. On interroge le service jusqu'à sa réponse. */
export function Waiting({ phone, method, ussd, total, check, onPaid, onBack }: {
  phone: string; method: Method; ussd: string; total: string; check: () => Promise<PayState>; onPaid: () => void; onBack: () => void;
}) {
  const t = useT();
  const [state, setState] = useState<PayState | "longue">("attente");
  const [round, setRound] = useState(0);
  const now = useRef({ check, onPaid });
  now.current = { check, onPaid };
  useEffect(() => {
    let timer = 0;
    let over = false;
    const start = Date.now();
    const ask = async () => {
      const found = await now.current.check().catch(() => "attente" as const);
      if (over) return;
      if (found === "payee") return now.current.onPaid();
      if (found === "refusee") return setState("refusee");
      if (Date.now() - start > LONG) return setState("longue");
      timer = window.setTimeout(ask, EVERY);
    };
    setState("attente");
    timer = window.setTimeout(ask, EVERY);
    return () => { over = true; window.clearTimeout(timer); };
  }, [round]);

  const brand = METHODS[method];
  if (state === "refusee") return (
    <div className="grid gap-5" role="alert">
      <Badge color="var(--color-z-danger)"><path d="M7 7l10 10M17 7 7 17" /></Badge>
      <div className="grid gap-2 text-center">
        <h3 className="m-0 text-[20px] font-[540] text-z-ink">{t("Le paiement n’est pas passé")}</h3>
        <p className={ui.note}>{t("Il a été refusé ou annulé, et rien n’a été débité. Vérifiez votre solde, puis réessayez.")}</p>
      </div>
      <button type="button" className={`${ui.btn} min-h-13 w-full`} onClick={onBack}>{t("Réessayer")}</button>
    </div>
  );
  return (
    <div className="grid gap-5" role="status">
      <Badge color={brand.color} waiting={state === "attente"}><rect x="7" y="3" width="10" height="18" rx="2.4" /><path d="M11 17.8h2" /></Badge>
      <div className="grid gap-2 text-center">
        <h3 className="m-0 text-[20px] font-[540] text-z-ink">{t(state === "longue" ? "Toujours pas de réponse" : "Validez sur votre téléphone")}</h3>
        <p className={ui.note}>{t("Une demande de {total} est arrivée au +237 {phone}.", { total, phone: spaced(phone) })}</p>
      </div>
      <ol className="m-0 grid list-none gap-3 rounded-[20px] bg-z-surface-2 p-4 text-[14px] text-z-ink [counter-reset:pas]">
        {[t("Ouvrez le message {name} sur ce téléphone.", { name: brand.name }), ...(ussd ? [t("Rien ne s’affiche ? Composez {code}.", { code: ussd })] : []), t("Tapez votre code secret sur le téléphone, jamais ici.")].map((step) => (
          <li key={step} className="flex items-start gap-3 [counter-increment:pas] before:grid before:size-6 before:flex-none before:place-items-center before:rounded-full before:bg-z-violet/15 before:text-[12.5px] before:font-[640] before:text-z-violet before:content-[counter(pas)]"><span>{step}</span></li>
        ))}
      </ol>
      <p className={`${ui.note} text-center`}>{t(state === "longue" ? "Si vous avez validé, le paiement arrivera ici tout seul : vous pouvez fermer cette page." : "Cette page avance toute seule dès que c’est fait.")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        {state === "longue" ? <button type="button" className={ui.btn} onClick={() => setRound(round + 1)}>{t("Vérifier encore")}</button> : null}
        <button type="button" className={ui.btnGhost} onClick={onBack}>{t("Changer de numéro")}</button>
      </div>
    </div>
  );
}

/** Le rond de couleur en tête d'une étape. */
export function Badge({ color, waiting = false, children }: { color: string; waiting?: boolean; children: ReactNode }) {
  return (
    <span className="relative mx-auto grid size-18 place-items-center" aria-hidden="true">
      {waiting ? <span className="absolute inset-0 animate-ping rounded-full opacity-25 motion-reduce:hidden" style={{ background: color }} /> : null}
      <span className="relative grid size-16 place-items-center rounded-full" style={{ background: color }}>
        <svg className="size-8" viewBox="0 0 24 24" fill="none" stroke={color === "#ffcc00" ? "#1f1f24" : "#fff"} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{children}</svg>
      </span>
    </span>
  );
}

export function Done({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-5 text-center" role="status">
      <Badge color="#117a58"><path d="m6.5 12.5 3.8 3.8 7.4-8.4" /></Badge>
      <h3 className="m-0 text-[20px] font-[540] text-z-ink">{title}</h3>
      {children}
    </div>
  );
}
