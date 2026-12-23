// Chaînes de classes réutilisées par les écrans.
//
// Toutes les couleurs passent par les jetons de @zendaya/theme : aucun
// voile blanc ni noir en dur, sinon le thème clair et le thème sombre ne
// peuvent pas partager les mêmes classes. Poser data-theme="dark" sur
// <html> suffit à tout inverser.

const surface = "rounded-2xl bg-z-surface ring-1 ring-z-line ring-inset";

export const eyebrow =
  "m-0 mb-2 text-[11.5px] font-[700] uppercase tracking-[0.16em] text-z-violet";

export const pageTitle =
  "m-0 text-[clamp(2rem,3.4vw,2.6rem)] font-[760] leading-[1.04] tracking-[-0.04em]";

export const head =
  "flex flex-wrap items-end justify-between gap-5 border-b border-z-line pb-7";

export const section = "flex flex-col gap-4";

export const sectionTitle =
  "m-0 text-[11.5px] font-[700] uppercase tracking-[0.16em] text-z-soft";

export const grid = "grid grid-cols-1 gap-4 md:grid-cols-3";

export const card = `${surface} grid content-start gap-2.5 p-6 shadow-sm`;

export const cardWarn =
  "grid content-start gap-2.5 rounded-2xl bg-z-warn-bg p-6 ring-1 ring-z-warn-line ring-inset";

export const cardLabel =
  "inline-flex items-center gap-2 text-[12.5px] font-[560] text-z-muted";

export const cardValue = "text-[19px] font-[660] tracking-[-0.02em] break-words";

export const btn =
  "inline-flex min-h-11 items-center justify-center gap-2.5 rounded-full bg-z-cta px-6 text-[0.9rem] font-[640] text-white no-underline shadow-sm transition-colors hover:bg-z-cta-hover hover:text-white disabled:pointer-events-none disabled:opacity-40";

export const btnGhost =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-z-surface px-4 text-[0.84rem] font-[620] text-z-ink no-underline ring-1 ring-z-line-strong ring-inset transition-colors hover:bg-z-surface-2 hover:text-z-ink";

export const list = `${surface} m-0 list-none overflow-hidden p-0 shadow-sm`;

export const listItem =
  "flex flex-wrap items-center gap-4 border-b border-z-line px-6 py-5 transition-colors last:border-b-0 hover:bg-z-surface-2/40";

export const listBody = "grid min-w-0 flex-[999_1_240px] gap-1";

export const tile =
  "grid size-10 flex-none place-items-center rounded-xl text-base font-[720]";

export const empty =
  "rounded-2xl border border-dashed border-z-line-strong px-6 py-10 text-center text-sm text-z-muted";

/** Bandeau d'information en ligne, avec un filet d'accent à gauche. */
export const notice =
  "flex items-start gap-3 rounded-xl border-l-2 border-z-violet bg-z-violet/[0.07] px-5 py-4 text-[13.5px] leading-relaxed text-z-muted";

export const note = "m-0 text-[13.5px] leading-relaxed text-z-muted";

export const link =
  "font-[600] text-z-violet underline decoration-z-violet/40 underline-offset-4 transition-colors hover:text-z-ink hover:decoration-z-ink/40";

// coquille
export const shell = "flex min-h-screen flex-wrap";

export const side =
  "flex max-w-[278px] flex-[1_1_240px] flex-col gap-8 border-r border-z-line bg-z-surface px-4 pt-7 pb-8 max-md:max-w-none max-md:border-r-0 max-md:border-b";

export const navLink =
  "relative flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-[14px] font-[540] text-z-muted no-underline transition-colors hover:bg-z-surface-2 hover:text-z-ink [&.is-active]:bg-z-surface-2 [&.is-active]:font-[620] [&.is-active]:text-z-ink [&_svg]:flex-none [&_svg]:stroke-z-soft [&.is-active_svg]:stroke-z-violet [&.is-active]:before:absolute [&.is-active]:before:left-0 [&.is-active]:before:top-1/2 [&.is-active]:before:h-5 [&.is-active]:before:w-[2px] [&.is-active]:before:-translate-y-1/2 [&.is-active]:before:rounded-full [&.is-active]:before:bg-z-violet";

export const main =
  "flex min-w-0 flex-[999_1_620px] flex-col gap-10 bg-z-bg px-[clamp(22px,4vw,56px)] pt-10 pb-20";

export const truncate = "overflow-hidden text-ellipsis whitespace-nowrap";

export const productCard = `${surface} grid content-start gap-3 p-6 shadow-sm transition-shadow hover:shadow-md`;

export const productMark =
  "grid size-10 place-items-center rounded-xl text-[15px] font-[720]";

export const productName = "m-0 text-[19px] font-[680] tracking-[-0.025em]";

export const productText = "m-0 text-[13.5px] leading-relaxed text-z-muted";

/** Pastille d'état, à la place d'un texte coloré nu. */
export const pillOk =
  "inline-flex items-center gap-1.5 rounded-full bg-z-ok/[0.12] px-2.5 py-1 text-[11.5px] font-[650] text-z-ok";

export const pillWarn =
  "inline-flex items-center gap-1.5 rounded-full bg-z-warn/[0.14] px-2.5 py-1 text-[11.5px] font-[650] text-z-warn";

export const statusOk = pillOk;
export const statusWarn = pillWarn;

export const form = "grid max-w-[560px] gap-5";

export const field = "grid gap-2";

export const fieldLabel = "text-[12.5px] font-[620] text-z-muted";

export const input =
  "min-h-[48px] rounded-xl bg-z-surface px-4 text-[15px] text-z-ink ring-1 ring-z-line-strong ring-inset transition-shadow placeholder:text-z-soft focus:ring-z-violet";

export const badge =
  "inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-[650]";

export const mono = "font-mono text-[12px] break-words text-z-soft";

export const meta = "text-[12.5px] text-z-soft";

/** Pastille de marque, dans le coin de la barre latérale. */
export const brandMark =
  "grid size-[34px] flex-none place-items-center rounded-[9px] text-[17px] font-extrabold text-white";

export const avatar =
  "grid size-[34px] flex-none place-items-center rounded-full bg-z-surface-2 text-[13px] font-bold text-z-violet";
