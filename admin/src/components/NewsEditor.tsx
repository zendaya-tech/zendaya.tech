import { type FormEvent, useState } from "react";
import type { News } from "../server/store";
import { saveNews } from "../server/store";
import * as ui from "../ui";
import { useAction, Wrong } from "./action";
import { Field } from "./form";
import { Select } from "./Select";

const COLORS = [["#5b32ce", "Violet"], ["#c62828", "Rouge"], ["#1b7a3d", "Vert"], ["#1d5fc4", "Bleu"], ["#b04a08", "Orange"], ["#b8256e", "Rose"], ["#0f7480", "Turquoise"], ["#1d1f24", "Noir"]] as const;

/** Blanc ou presque noir : ce qui se lit le mieux sur cette couleur. Le même calcul que sur le site (Band.astro). */
export function inkOn(color: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255).map((one) => (one <= 0.04045 ? one / 12.92 : ((one + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.5 ? "#ffffff" : "#16161a";
}

/** Où mène l'annonce : comment on l'écrit ici, et l'adresse que le site reçoit. */
const phone = (value: string) => { const digits = value.replace(/\D/g, "").replace(/^00/, ""); return /^[26]\d{8}$/.test(digits) ? `237${digits}` : digits; };
const PLACES = {
  page: { name: "Une page du site", label: "Page", hint: "Comme /abonnements/, /boutique/ ou /kora/.", placeholder: "/abonnements/", write: (value: string) => `/${value.replace(/^\/+/, "")}`, read: /^(\/.*)$/ },
  web: { name: "Une autre adresse web", label: "Adresse", hint: "Elle commence par https://.", placeholder: "https://", write: (value: string) => (/^[a-z]+:/i.test(value) ? value : `https://${value}`), read: /^(https:\/\/(?!wa\.me\/).*)$/ },
  whatsapp: { name: "WhatsApp", label: "Numéro WhatsApp", hint: "La discussion s’ouvre avec ce numéro.", placeholder: "672 00 59 34", write: (value: string) => `https://wa.me/${phone(value)}`, read: /^https:\/\/wa\.me\/(.*)$/ },
  phone: { name: "Un appel", label: "Numéro à appeler", hint: "Le téléphone propose d’appeler.", placeholder: "672 00 59 34", write: (value: string) => `tel:+${phone(value)}`, read: /^tel:\+?(.*)$/ },
  mail: { name: "Un e-mail", label: "Adresse e-mail", hint: "Un message s’ouvre, prêt à écrire.", placeholder: "contact@zendaya.tech", write: (value: string) => `mailto:${value}`, read: /^mailto:(.*)$/ },
  assistant: { name: "L’assistant du site", label: "", hint: "La bulle de discussion s’ouvre.", placeholder: "", write: () => "#assistant", read: /^#(assistant)$/ },
} as const;
type Place = keyof typeof PLACES;
const placeOf = (url: string): Place => (Object.keys(PLACES) as Place[]).find((one) => PLACES[one].read.test(url)) ?? "page";

/** « WhatsApp : 237672005934 », pour qui relit la liste. */
export function destination(url: string) {
  const { name, read } = PLACES[placeOf(url)];
  return url === "" ? "" : url === "#assistant" ? name : `${name} : ${read.exec(url)?.[1] ?? url}`;
}

/** L'annonce comme elle se verra. */
export function Ribbon({ text, color, end, label }: { text: string; color: string; end: "rien" | "lien" | "bouton"; label: string }) {
  const ink = inkOn(color);
  return (
    <p className="m-0 flex min-h-11 flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-[12px] px-4 py-2 text-center text-[15px] leading-snug transition-colors duration-300" style={{ background: color, color: ink }}>
      <span className="min-w-0 [overflow-wrap:anywhere]">{text}</span>
      {end === "bouton" ? <span className="rounded-full px-4 py-1 text-[13.5px] font-[600]" style={{ background: ink, color }}>{label}</span>
        : end === "lien" ? <span className="font-[620] underline underline-offset-4">{label}</span> : null}
    </p>
  );
}

export function NewsEditor({ news, close }: { news: News | null; close: () => void }) {
  const { busy, error, run } = useAction();
  const [given, setGiven] = useState({ text: news?.text ?? "", text_en: news?.text_en ?? "", color: news?.color ?? COLORS[0][0] as string, label: news?.label ?? "", label_en: news?.label_en ?? "", until: news?.until ?? "" });
  const [end, setEnd] = useState<"rien" | "lien" | "bouton">(!news?.url ? "rien" : news.button ? "bouton" : "lien");
  const [place, setPlace] = useState<Place>(placeOf(news?.url ?? ""));
  const [where, setWhere] = useState(PLACES[placeOf(news?.url ?? "")].read.exec(news?.url ?? "")?.[1] ?? "");
  const set = (name: keyof typeof given) => ({ value: given[name], onChange: (event: { target: { value: string } }) => setGiven({ ...given, [name]: event.target.value }) });
  const { label, hint, placeholder, write } = PLACES[place];
  const known = COLORS.some(([one]) => one === given.color);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = { ...given, id: news?.id ?? null, button: end === "bouton", url: end === "rien" ? "" : write(where.trim()) };
    if (await run(async () => (await saveNews({ data }), true))) close();
  }

  return (
    <form className={`${ui.card} gap-5`} onSubmit={submit}>
      <div className="grid gap-2">
        <span className={ui.fieldLabel}>Aperçu</span>
        <Ribbon text={given.text || "Votre annonce"} color={given.color} end={end} label={given.label || "En savoir plus"} />
      </div>
      <Field label="Texte" maxLength={140} required autoFocus hint="Une phrase courte : elle tient sur une ligne." {...set("text")} />
      <Field label="Texte en anglais" maxLength={140} hint="Vide : le site montre le français." {...set("text_en")} />

      <fieldset className="m-0 grid min-w-0 gap-2.5 border-0 p-0">
        <legend className={`${ui.fieldLabel} mb-2.5 p-0`}>Couleur</legend>
        <div className="flex flex-wrap items-center gap-2.5">
          {COLORS.map(([color, name]) => (
            <label key={color} title={name} className="relative grid size-11 cursor-pointer place-items-center rounded-full has-checked:shadow-[0_0_0_2px_var(--color-z-surface),0_0_0_4px_var(--color-z-ink)] has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-z-violet" style={{ background: color }}>
              <input type="radio" name="color" aria-label={name} checked={given.color === color} onChange={() => setGiven({ ...given, color })} className="absolute inset-0 m-0 size-full cursor-pointer opacity-0" />
            </label>
          ))}
          <label className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border px-3 text-[14px] text-z-ink ${known ? "border-z-line-strong" : "border-z-ink"}`}>
            <input type="color" value={given.color} onChange={(event) => setGiven({ ...given, color: event.target.value.toLowerCase() })} className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0" />
            Autre couleur
          </label>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Au bout de l’annonce" value={end} onPick={(value) => setEnd(value as typeof end)}
          options={[{ value: "rien", name: "Rien" }, { value: "lien", name: "Un lien discret" }, { value: "bouton", name: "Un bouton" }]} />
        {end === "rien" ? null : <Select label="Il mène à" value={place} onPick={(value) => { setPlace(value as Place); setWhere(""); }}
          hint={place === "assistant" ? hint : undefined} options={(Object.keys(PLACES) as Place[]).map((value) => ({ value, name: PLACES[value].name }))} />}
        {end === "rien" ? null : <>
          {place === "assistant" ? null : <Field key={place} label={label} value={where} onChange={(event) => setWhere(event.target.value)} maxLength={280} required placeholder={placeholder} hint={hint}
            type={place === "mail" ? "email" : place === "whatsapp" || place === "phone" ? "tel" : "text"} />}
          <Field label={end === "bouton" ? "Texte du bouton" : "Texte du lien"} maxLength={24} placeholder="En savoir plus" {...set("label")} />
          <Field label="Le même en anglais" maxLength={24} placeholder="Learn more" {...set("label_en")} />
        </>}
        <Field label="Dernier jour" type="date" hint="Vide : elle reste jusqu’à ce que vous la retiriez." {...set("until")} />
      </div>
      <Wrong>{error}</Wrong>
      <div className="flex flex-wrap gap-3">
        <button className={ui.btn} disabled={busy}>{news ? "Enregistrer" : "Publier"}</button>
        <button type="button" className={ui.btnGhost} onClick={close}>Annuler</button>
      </div>
    </form>
  );
}
