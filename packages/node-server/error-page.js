/**
 * Les pages de panne. Chacune tient dans un seul fichier, sans image ni
 * feuille de style à part : elle doit s'afficher quand le reste est arrêté,
 * et sur n'importe quelle adresse de Zendaya. En français, puis en anglais si
 * le navigateur le demande.
 */
const PAGES = {
  400: ["Demande illisible", "Le navigateur a envoyé quelque chose que nous n’avons pas compris. Rechargez la page.", "Unreadable request", "The browser sent something we could not understand. Reload the page."],
  403: ["Accès fermé", "Cette page ne vous est pas ouverte.", "No access", "This page is not open to you."],
  404: ["Cette page n’existe pas", "L’adresse est peut-être mal écrite, ou la page a changé de place.", "This page does not exist", "The address may be mistyped, or the page has moved."],
  408: ["C’est trop long", "Votre connexion a été coupée en route. Réessayez.", "That took too long", "Your connection dropped along the way. Try again."],
  413: ["C’est trop gros", "Ce fichier dépasse la taille acceptée.", "Too large", "This file is over the accepted size."],
  429: ["Doucement", "Trop de demandes en peu de temps. Réessayez dans quelques minutes.", "Slow down", "Too many requests in a short time. Try again in a few minutes."],
  500: ["Panne de notre côté", "Ce n’est pas vous, c’est nous. Rien n’est perdu : réessayez dans un instant.", "Something broke on our side", "It is not you, it is us. Nothing is lost: try again in a moment."],
  502: ["Le service redémarre", "Il revient dans quelques instants. Vos données sont intactes.", "The service is restarting", "It will be back in a few moments. Your data is safe."],
  503: ["De retour très vite", "Le service est en pause, souvent pour une mise à jour. Vos données sont intactes.", "Back very soon", "The service is paused, often for an update. Your data is safe."],
  504: ["Pas de réponse", "Le service met trop de temps à répondre. Réessayez dans un instant.", "No answer", "The service is taking too long to answer. Try again in a moment."],
};
export const ERROR_CODES = Object.keys(PAGES).map(Number);
/** Réessayer n'a de sens que si la panne peut passer. */
const passing = (code) => code === 408 || code === 429 || code >= 500;

export function errorPage(code) {
  const [title, text, titleEn, textEn] = PAGES[code] ?? PAGES[500];
  const both = (fr, en) => `<span lang="fr">${fr}</span><span lang="en">${en}</span>`;
  const home = `<a class="${passing(code) ? "" : "main"}" href="https://zendaya.tech/">${both("Aller à l’accueil", "Go to the home page")}</a>`;
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>${title} · Zendaya</title>
<style>
:root{color-scheme:light dark;--bg:#f0f4f9;--ink:#1f1f24;--soft:#444a53;--line:#c4ccd6;--violet:#5b32ce;--ghost:#5b32ce2e}
@media(prefers-color-scheme:dark){:root{--bg:#0d1016;--ink:#f6f4fb;--soft:#aba5bf;--line:#4a525f;--violet:#b39bff;--ghost:#b39bff33}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:32px 24px;background:var(--bg);color:var(--ink);font:17px/1.55 Outfit,"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;text-align:center}
main{display:grid;justify-items:center;gap:16px;max-width:44ch}svg{width:52px;height:52px}
.code{margin:0;font-size:clamp(6rem,24vw,11rem);line-height:.95;font-weight:650;letter-spacing:-.05em;color:var(--ghost)}
h1{margin:0;font-size:clamp(1.7rem,5vw,2.4rem);line-height:1.15;font-weight:560;letter-spacing:-.02em}p{margin:0;color:var(--soft)}
.go{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-top:10px}a,button{display:inline-flex;align-items:center;min-height:48px;padding:0 24px;border:1px solid var(--line);border-radius:99px;background:none;color:var(--violet);font:inherit;font-weight:560;text-decoration:none;cursor:pointer}
.main{border-color:#5b32ce;background:#5b32ce;color:#fff}.main:hover{background:#4a26b0}:focus-visible{outline:2px solid var(--violet);outline-offset:3px}
[lang=en]:not(html){display:none}html[lang=en] [lang=fr]{display:none}html[lang=en] [lang=en]{display:inline}
</style><script>if(!/^fr/i.test(navigator.language))document.documentElement.lang="en"</script></head>
<body><main>
<svg viewBox="0 0 640 640" aria-hidden="true"><path fill="#9f46f7" transform="translate(-183.5 -191)" d="M243 378 315 266Q330 242 352 242H766C792 242 804 270 791 297L776 319 540 625Q531 637 519 637H452C438 637 433 626 442 614L621 374C632 360 624 342 604 342L382 344Q363 344 354 355L343 369Q337 377 328 377ZM781 642 711 752Q693 779 663 779L256 780C217 780 197 739 221 702L450 398Q462 382 475 382H532C546 383 551 395 542 407L369 635C351 657 362 678 384 678L640 676Q655 676 664 666L677 650Q686 638 697 638L770 639Q781 639 780 642Z"/></svg>
<p class="code" aria-hidden="true">${code}</p><h1>${both(title, titleEn)}</h1><p>${both(text, textEn)}</p>
<div class="go">${passing(code) ? `<button class="main" onclick="location.reload()">${both("Réessayer", "Try again")}</button>` : ""}${home}</div>
</main></body></html>
`;
}
