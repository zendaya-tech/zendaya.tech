// Chaînes de classes réutilisées par les écrans.
//
// Le vocabulaire visuel : fond bleuté, cartes blanches très arrondies,
// pas de bordure franche, typographie claire et large. La hiérarchie
// vient du fond et de l'espacement, pas des filets.
//
// Toutes les couleurs passent par les jetons de @zendaya/theme : aucun
// voile blanc ni noir en dur, sinon le thème clair et le thème sombre ne
// peuvent pas partager les mêmes classes. Poser data-theme="dark" sur
// <html> suffit à tout inverser.

/** Carte blanche, sans bordure : c'est le fond bleuté qui la détache. */
const surface = "rounded-[28px] bg-z-surface";

export const eyebrow = "m-0 mb-1.5 text-[13px] font-[500] text-z-muted";

/** Titre de page : grand et de graisse normale, jamais compressé. */
export const pageTitle =
  "m-0 text-[clamp(1.75rem,3vw,2.2rem)] font-[400] leading-[1.2] tracking-[-0.01em] text-z-ink";

export const head = "flex flex-wrap items-end justify-between gap-5";

export const section = "flex flex-col gap-3";

export const sectionTitle = "m-0 px-1 text-[15px] font-[500] text-z-muted";

export const grid = "grid grid-cols-1 gap-4 md:grid-cols-3";

export const card = `${surface} grid content-start gap-2 p-6`;

export const cardWarn = "grid content-start gap-2 rounded-[28px] bg-z-warn-bg p-6";

export const cardLabel = "inline-flex items-center gap-2 text-[13px] text-z-muted";

export const cardValue = "text-[18px] font-[500] break-words";

/** Bouton plein, en gélule. */
export const btn =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-z-cta px-6 text-[14px] font-[560] text-white no-underline transition-colors hover:bg-z-cta-hover hover:text-white disabled:pointer-events-none disabled:opacity-40";

/** Bouton secondaire : contour fin, fond transparent. */
export const btnGhost =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-z-line-strong bg-transparent px-5 text-[14px] font-[520] text-z-violet no-underline transition-colors hover:bg-z-surface-2 hover:text-z-violet disabled:pointer-events-none disabled:opacity-40";

/** Pastille d'action de la page d'accueil, sous l'identité. */
export const chip =
  "inline-flex min-h-10 items-center gap-2 rounded-full border border-z-line-strong bg-z-surface px-5 text-[14px] font-[520] text-z-ink no-underline transition-colors hover:bg-z-surface-2 hover:text-z-ink";

export const list = `${surface} m-0 list-none overflow-hidden p-0`;

/** Les lignes d'un groupe sont séparées par un filet, pas encadrées. */
export const listItem =
  "flex flex-wrap items-center gap-5 border-b border-z-line px-6 py-5 transition-colors last:border-b-0 hover:bg-z-surface-2/50";

export const listBody = "grid min-w-0 flex-[999_1_240px] gap-1";

export const listTitle = "text-[15px] font-[500] text-z-ink";

export const listText = "text-[13.5px] leading-relaxed text-z-muted";

export const tile =
  "grid size-10 flex-none place-items-center rounded-full text-[14px] font-[640]";

export const empty =
  `${surface} px-6 py-10 text-center text-[14px] text-z-muted`;

/** Avis en ligne, avec un filet d'accent à gauche. */
export const notice =
  "flex items-start gap-3 rounded-[20px] bg-z-surface px-6 py-5 text-[14px] leading-relaxed text-z-muted";

export const note = "m-0 text-[14px] leading-relaxed text-z-muted";

export const link =
  "font-[500] text-z-violet underline-offset-4 transition-colors hover:underline";

// coquille
export const shell = "min-h-screen bg-z-bg";

/** Barre supérieure fixe : marque, recherche, compte. */
export const topbar =
  "sticky top-0 z-20 flex items-center gap-4 bg-z-bg px-4 py-2.5";

export const searchBox =
  "min-h-12 w-full rounded-full bg-z-surface-2 pl-12 pr-4 text-[15px] text-z-ink outline-none transition-colors placeholder:text-z-soft focus:bg-z-surface focus:shadow-[0_1px_6px_rgba(32,33,36,0.28)]";

export const body = "flex flex-wrap items-start";

export const side =
  "sticky top-[68px] flex max-w-[270px] flex-[1_1_230px] flex-col gap-0.5 px-3 pb-8 max-md:static max-md:max-w-none max-md:flex-row max-md:flex-wrap max-md:gap-1 max-md:overflow-x-auto max-md:pb-3";

/**
 * Entrée de navigation : gélule pleine largeur, pastille de couleur à
 * gauche. L'état actif est porté par le fond de la gélule et par la
 * graisse du texte, jamais par la seule couleur de la pastille, qui ne
 * survivrait pas au thème sombre.
 */
export const navLink =
  "flex min-h-12 items-center gap-4 rounded-full px-3 text-[14px] font-[500] text-z-muted no-underline transition-colors hover:bg-z-surface-2 hover:text-z-ink [&.is-active]:bg-z-surface-2 [&.is-active]:font-[600] [&.is-active]:text-z-ink";

/** Pastille ronde de l'icône, dans sa teinte propre. */
export const navIcon =
  "grid size-9 flex-none place-items-center rounded-full bg-[var(--tint)] text-white [&_svg]:stroke-white";

export const main =
  "mx-auto flex min-w-0 max-w-[920px] flex-[999_1_620px] flex-col gap-8 px-[clamp(18px,3vw,40px)] pt-4 pb-24";

export const truncate = "overflow-hidden text-ellipsis whitespace-nowrap";

export const productCard = `${surface} grid content-start gap-3 p-6`;

export const productMark =
  "grid size-11 place-items-center rounded-full text-[16px] font-[640]";

export const productName = "m-0 text-[18px] font-[520]";

export const productText = "m-0 text-[13.5px] leading-relaxed text-z-muted";

/** Pastille d'état, à la place d'un texte coloré nu. */
export const pillOk =
  "inline-flex items-center gap-1.5 rounded-full bg-z-ok/[0.14] px-3 py-1 text-[12.5px] font-[540] text-z-ok";

export const pillWarn =
  "inline-flex items-center gap-1.5 rounded-full bg-z-warn/[0.16] px-3 py-1 text-[12.5px] font-[540] text-z-warn";

export const statusOk = pillOk;
export const statusWarn = pillWarn;

export const form = "grid max-w-[560px] gap-5";

export const field = "grid gap-2";

export const fieldLabel = "text-[13px] font-[500] text-z-muted";

export const input =
  "min-h-[52px] rounded-[14px] border border-z-line-strong bg-z-surface px-4 text-[15px] text-z-ink outline-none transition-colors placeholder:text-z-soft focus:border-z-violet";

export const badge = "inline-flex items-center rounded-full px-3 py-1 text-[12.5px] font-[540]";

export const mono = "font-mono text-[12px] break-words text-z-soft";

export const meta = "text-[13px] text-z-soft";

/** Pastille de marque, dans le coin de la barre supérieure. */
export const brandMark =
  "grid size-[32px] flex-none place-items-center rounded-full text-[15px] font-extrabold text-white";

export const avatar =
  "grid size-[34px] flex-none place-items-center rounded-full bg-z-surface-2 text-[13px] font-[640] text-z-violet";

/** Portrait du compte, en grand, sur la page d'accueil et le profil. */
export const avatarBig =
  "grid size-[84px] flex-none place-items-center overflow-hidden rounded-full object-cover";

export const avatarHero =
  "grid size-[112px] place-items-center overflow-hidden rounded-full object-cover";
