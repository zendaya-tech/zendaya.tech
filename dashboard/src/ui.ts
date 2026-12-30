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

export const head =
  "flex flex-wrap items-end justify-between gap-x-5 gap-y-4";

export const section = "flex flex-col gap-3";

export const sectionTitle = "m-0 px-1 text-[15px] font-[500] text-z-muted";

export const grid =
  "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

export const card =
  `${surface} grid content-start gap-2 p-5 md:p-6`;

export const cardWarn =
  "grid content-start gap-2 rounded-[28px] bg-z-warn-bg p-5 md:p-6";

export const cardLabel = "inline-flex items-center gap-2 text-[13px] text-z-muted";

export const cardValue = "text-[18px] font-[500] break-words";

/** Bouton plein, en gélule. */
export const btn =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-z-cta px-6 text-[14px] font-[560] text-white no-underline transition-colors hover:bg-z-cta-hover hover:text-white disabled:pointer-events-none disabled:opacity-40";

/** Bouton secondaire : contour fin, fond transparent. */
export const btnGhost =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-z-line-strong bg-transparent px-4 text-[14px] font-[520] whitespace-nowrap text-z-violet no-underline transition-colors hover:bg-z-surface-2 hover:text-z-violet disabled:pointer-events-none disabled:opacity-40 md:px-5";

/** Pastille d'action de la page d'accueil, sous l'identité. */
export const chip =
  "inline-flex min-h-10 items-center gap-2 rounded-full border border-z-line-strong bg-z-surface px-5 text-[14px] font-[520] text-z-ink no-underline transition-colors hover:bg-z-surface-2 hover:text-z-ink";

export const list =
  `${surface} m-0 list-none overflow-hidden p-0`;

/**
 * Une ligne : le texte à gauche, l'action à droite. Sur téléphone, l'état
 * passe sous le texte (`rowState`) pour que l'action garde sa place.
 */
export const row =
  "grid grid-flow-dense grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 has-[>[data-tile]]:grid-cols-[auto_minmax(0,1fr)_auto] md:flex md:gap-5";

export const rowState = "max-md:col-start-1 max-md:justify-self-start";

/** Les lignes d'un groupe sont séparées par un filet, pas encadrées. */
export const listItem =
  `${row} border-b border-z-line px-5 py-4 transition-colors last:border-b-0 hover:bg-z-surface-2/50 md:px-6 md:py-5`;

export const listBody =
  "grid min-w-0 gap-1 only:col-span-full md:flex-1";

export const listTitle = "text-[15px] font-[500] text-z-ink";

export const listText =
  "text-[13.5px] leading-relaxed text-z-muted [overflow-wrap:anywhere]";

export const tile =
  "grid size-10 flex-none place-items-center rounded-full text-[14px] font-[640]";

export const empty =
  `${surface} px-6 py-10 text-center text-[14px] text-z-muted`;

/** Avis en ligne, avec un filet d'accent à gauche. */
export const notice =
  "flex items-start gap-3 rounded-[20px] bg-z-surface px-5 py-4 text-[14px] leading-relaxed text-z-muted md:px-6 md:py-5";

export const note = "m-0 text-[14px] leading-relaxed text-z-muted";

export const link =
  "font-[500] text-z-violet underline-offset-4 transition-colors hover:underline";

// coquille
export const shell = "min-h-screen bg-z-bg";

/** Barre supérieure fixe : logo, recherche, compte. */
export const topbar =
  "sticky top-0 z-20 flex min-h-[60px] items-center gap-2 bg-z-bg/90 px-4 py-2 backdrop-blur-md max-md:border-b max-md:border-z-line md:min-h-[72px] md:gap-6 md:px-6";

export const searchBox =
  "min-h-12 w-full rounded-full bg-z-surface-2 pl-12 pr-4 text-[15px] text-z-ink outline-none transition-colors placeholder:text-z-soft focus:bg-z-surface focus:shadow-[0_1px_6px_rgba(32,33,36,0.28)]";

export const body =
  "md:flex md:items-start";

/** Navigation de côté. Sur téléphone, `tabs` la remplace. */
export const side =
  "sticky top-[72px] flex w-[250px] flex-none flex-col gap-0.5 px-3 pt-2 pb-8 max-md:hidden";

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
  "mx-auto flex w-full min-w-0 max-w-[920px] flex-col gap-7 px-4 pt-6 pb-[calc(96px+env(safe-area-inset-bottom))] md:flex-1 md:gap-8 md:px-8 md:pt-4 md:pb-24";

export const truncate = "overflow-hidden text-ellipsis whitespace-nowrap";

export const productCard =
  `${surface} grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 p-5 sm:grid-cols-1 sm:content-start sm:gap-3 sm:p-6`;

export const productMark =
  "grid size-11 place-items-center rounded-full text-[16px] font-[640]";

export const productName =
  "m-0 text-[17px] font-[520] sm:text-[18px]";

export const productText = "m-0 text-[13.5px] leading-relaxed text-z-muted";

/** Pastille d'état, à la place d'un texte coloré nu. */
export const pillOk =
  "inline-flex items-center gap-1.5 rounded-full bg-z-ok/[0.14] px-3 py-1 text-[12.5px] font-[540] text-z-ok";

export const pillWarn =
  "inline-flex items-center gap-1.5 rounded-full bg-z-warn/[0.16] px-3 py-1 text-[12.5px] font-[540] text-z-warn";

export const statusOk = pillOk;
export const statusWarn = pillWarn;

export const form = "grid max-w-[560px] gap-5";

/** Case à cocher et sa phrase. */
export const tick =
  "flex min-h-8 cursor-pointer items-center gap-3 text-[14.5px] text-z-ink [&_input]:size-[18px] [&_input]:accent-z-cta";

/** Pages de connexion : la question à gauche, la réponse à droite ; tout l'écran sur téléphone. */
export const authCard =
  "grid w-full max-w-[960px] gap-x-12 gap-y-6 bg-z-surface max-md:flex-1 max-md:content-start max-md:px-[22px] max-md:pt-7 md:min-h-[380px] md:grid-cols-2 md:rounded-[28px] md:p-9";
export const authTitle =
  "m-0 mt-5 mb-3 text-[clamp(1.8rem,4vw,2.5rem)] font-[400] leading-[1.18] tracking-[-0.01em] text-z-ink [overflow-wrap:anywhere]";
export const authForm = "flex min-w-0 flex-1 flex-col gap-4";
/** L'autre choix à gauche, en texte ; le bouton qui avance à droite. */
export const authActions = "mt-auto flex items-center justify-end gap-2 pt-5 [&>:first-child:not(:last-child)]:mr-auto";
export const btnText =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent px-3.5 text-[14.5px] font-[560] text-z-violet no-underline transition-colors hover:bg-z-violet/10 hover:text-z-violet disabled:opacity-40 -ml-3.5";
export const accountChip =
  "inline-flex min-h-10 max-w-full cursor-pointer items-center gap-2.5 rounded-full border border-z-line-strong bg-transparent py-1 pr-3.5 pl-1.5 text-[14.5px] text-z-ink transition-colors hover:bg-z-surface-2";

export const field = "grid gap-2";

export const fieldLabel = "text-[13px] font-[500] text-z-muted";

export const input =
  "min-h-[52px] rounded-[14px] border border-z-line-strong bg-z-surface px-4 text-[15px] text-z-ink outline-none transition-colors placeholder:text-z-soft focus:border-z-violet";

export const badge = "inline-flex items-center rounded-full px-3 py-1 text-[12.5px] font-[540]";

export const mono = "font-mono text-[12px] break-words text-z-soft";

export const meta = "text-[13px] text-z-soft";

/** Bouton rond de la barre supérieure, assez large pour un doigt. */
export const iconBtn =
  "grid size-11 flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-z-muted transition-colors hover:bg-z-surface-2 hover:text-z-ink";

/** Barre d'onglets du téléphone, au-dessus de la barre système. */
export const tabs =
  "fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-z-line bg-z-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden";

export const tab =
  "group flex min-w-0 flex-col items-center gap-1 pt-2 pb-2 text-[11px] font-[500] max-[359px]:text-[10px] text-z-muted no-underline [&.is-active]:font-[620] [&.is-active]:text-z-violet";

export const tabIcon =
  "grid h-7 w-13 place-items-center rounded-full transition-colors group-[.is-active]:bg-z-violet/12 [&_svg]:stroke-current";

/** Ce qui s'ouvre par-dessus la page : listes déroulantes et menus (Headless UI). */
export const floating =
  "z-50 origin-top overflow-y-auto rounded-[20px] border border-z-line bg-z-surface p-1.5 text-z-ink shadow-[0_12px_40px_rgba(32,33,36,0.2)] outline-none transition duration-150 ease-out data-closed:scale-[0.97] data-closed:opacity-0 motion-reduce:transition-none";
export const floatingItem =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[14px] border-0 bg-transparent px-3 py-2 text-left text-[14.5px] text-z-ink no-underline select-none hover:text-z-ink data-focus:bg-z-surface-2 data-disabled:opacity-40";

/** Une fenêtre au-dessus de la page, et le voile derrière elle. */
export const veil = "fixed inset-0 bg-[#0c081ab8] transition duration-200 data-closed:opacity-0 motion-reduce:transition-none";
export const dialog =
  "w-full rounded-[28px] bg-z-surface text-z-ink shadow-[0_24px_80px_rgba(10,6,30,0.45)] transition duration-200 ease-out data-closed:translate-y-3 data-closed:scale-[0.98] data-closed:opacity-0 motion-reduce:transition-none";

/** Le menu du compte et ses lignes. */
export const menu = `${floating} w-[min(300px,calc(100vw-24px))] p-2`;
export const menuItem = `${floatingItem} [&_svg]:stroke-current`;

export const avatar =
  "grid size-9 flex-none place-items-center rounded-full bg-z-surface-2 object-cover text-[13px] font-[640] text-z-violet";

/** Portrait du compte, en grand, sur la page d'accueil et le profil. */
export const avatarBig =
  "grid size-[84px] flex-none place-items-center overflow-hidden rounded-full object-cover";

export const avatarHero =
  "grid size-[92px] place-items-center overflow-hidden rounded-full object-cover md:size-[112px]";
