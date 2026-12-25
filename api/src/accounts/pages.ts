/** Les pages de connexion, pour Kora et pour les applications externes. */

import { randomBytes } from "node:crypto";
import type { Response } from "express";
import { MIN_PASSWORD } from "./accounts.service.js";

export type Page = { status: number; headers: Record<string, string>; body: string };

export const sendPage = (response: Response, { status, headers, body }: Page) =>
  void response.status(status).set(headers).send(body);

const clean = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const LOGO = `<svg viewBox="52.5 100 1160 1160" width="68" height="68" aria-hidden="true"><defs><linearGradient id="k" gradientUnits="userSpaceOnUse" x1="440" y1="960" x2="602" y2="726"><stop offset="0" stop-color="#23073B"/><stop offset=".52" stop-color="#46128A"/><stop offset="1" stop-color="#7016FB"/></linearGradient></defs><rect x="52.5" y="100" width="1160" height="1160" rx="278" fill="#fff"/><path fill="#23073B" d="M386 305H456V548C456 696.7 339 807.4 225 852V784C341.9 718.5 386 624.7 386 548ZM498.5 305H571V548C571 698 471.8 891 225 964V900C398.9 838 498.5 688.7 498.5 548Z"/><path fill="url(#k)" d="M615 540V548C615 768.9 445.4 960.3 225 999V1055C488.7 1016.1 599.2 860.6 645 752L691 560Z"/><path fill="#7016FB" d="M615 305H691V523.5L887 305H1009L686 654C801 780 921 907 1040 1028H899L645 752L614 600C615 580 615 565 615 548Z"/></svg>`;

const STYLE = `
:root{color-scheme:light dark;--ink:#170d2b;--soft:#665c7d;--line:#ded7ee;--card:#fffffff2;--sky:linear-gradient(160deg,#e7dffd,#f6f3ff 55%,#ffe9da);--field:#fff}
@media(prefers-color-scheme:dark){:root{--ink:#f4f0ff;--soft:#b0a6c9;--line:#ffffff24;--card:#1b1233f2;--sky:radial-gradient(circle at 70% 10%,#3a1d78,#120a26 60%);--field:#ffffff0f}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;background:var(--sky) fixed;color:var(--ink);font:16px/1.5 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif}
main{width:min(420px,100%);padding:36px;border-radius:28px;background:var(--card);border:1px solid var(--line);box-shadow:0 30px 80px #2a0f5c2e}
h1{margin:20px 0 4px;font-size:1.75rem;line-height:1.15;letter-spacing:-.02em}p{margin:0;color:var(--soft)}
form{display:grid;gap:14px;margin-top:26px}label{display:grid;gap:6px;font-size:.9rem;font-weight:600}
input{font:inherit;padding:12px 14px;border-radius:13px;border:1px solid var(--line);background:var(--field);color:inherit}
input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid #7016fb66;outline-offset:1px;border-color:#7016fb}
button{font:inherit;font-weight:650;margin-top:6px;padding:13px;border:0;border-radius:14px;background:#7016fb;color:#fff;cursor:pointer}button:hover{background:#5d0be0}
ul{margin:14px 0 0;padding:14px 14px 14px 34px;border-radius:13px;border:1px solid var(--line);font-size:.93rem}.wrong{margin-top:20px;padding:11px 14px;border-radius:12px;background:#e5484d1f;color:var(--ink)}.other{margin-top:22px;text-align:center;font-size:.93rem}a{color:inherit;font-weight:650}small{color:var(--soft);font-weight:400}`;

/** `returns` : le navigateur bloque aussi la redirection qui suit un formulaire. */
function page(title: string, body: string, status = 200, returns = ""): Page {
  const nonce = randomBytes(16).toString("base64");
  return {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self' ${returns}; frame-ancestors 'none'; base-uri 'none'`,
    },
    body: `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${clean(title)}</title><style nonce="${nonce}">${STYLE}</style><main>${LOGO}${body}</main></html>`,
  };
}

/** Ce qu'on demande à la personne qui se connecte, et ce que le formulaire doit rapporter. */
export type Ask = {
  action: string; fields: Record<string, string>; about: string;
  /** Une application externe : son nom, ce qu'elle verra, et où l'on repart. */
  app?: string; rights?: string[]; returns?: string;
};

export function signInPage(ask: Ask, given: { create: boolean; name?: string; email?: string; otp?: boolean; error?: string; status?: number }): Page {
  const { create } = given;
  const kept = Object.entries(ask.fields)
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${clean(value)}">`)
    .join("");
  const other = new URLSearchParams({ ...ask.fields, ...(create ? {} : { mode: "creer" }) });
  const title = create ? "Crée ton compte Zendaya" : "Connecte-toi à Zendaya";
  const rights = ask.rights?.length
    ? `<ul aria-label="Ce que ${clean(ask.app ?? "")} pourra faire">${ask.rights.map((one) => `<li>${clean(one)}</li>`).join("")}</ul>` : "";
  const button = ask.app ? `Autoriser ${clean(ask.app)}` : create ? "Créer mon compte" : "Se connecter";
  return page(
    title,
    `<h1>${title}</h1><p>${clean(ask.about)}${rights ? " Elle pourra :" : ""}</p>${rights}
${given.error ? `<p class="wrong" role="alert">${clean(given.error)}</p>` : ""}
<form method="post" action="${ask.action}">${kept}<input type="hidden" name="mode" value="${create ? "creer" : "entrer"}">
${create ? `<label>Ton nom<input name="name" autocomplete="name" required maxlength="80" value="${clean(given.name ?? "")}"></label>` : ""}
<label>Adresse e-mail<input name="email" type="email" autocomplete="username" required maxlength="200" value="${clean(given.email ?? "")}"></label>
<label>Mot de passe<input name="password" type="password" required maxlength="200" ${create ? `minlength="${MIN_PASSWORD}" autocomplete="new-password"` : 'autocomplete="current-password"'}>${create ? `<small>Au moins ${MIN_PASSWORD} caractères.</small>` : ""}</label>
${given.otp ? '<label>Code de double authentification<input name="otp" autocomplete="one-time-code" required maxlength="20"><small>Ou un de tes codes de secours.</small></label>' : ""}
<button>${button}</button></form>
<p class="other">${create ? "Tu as déjà un compte ?" : "Pas encore de compte ?"} <a href="${ask.action}?${clean(other.toString())}">${create ? "Se connecter" : "En créer un"}</a></p>`,
    given.status, ask.returns,
  );
}

export const donePage = () =>
  page("C'est bon", "<h1>C'est bon !</h1><p>Kora termine la connexion. Tu peux fermer cet onglet.</p>");

export const thanksPage = () =>
  page("Merci", "<h1>Merci !</h1><p>Kora vérifie le paiement et installe l'application. Tu peux fermer cet onglet.</p>");

export const wrongPage = (text: string, status: number) =>
  page("Connexion impossible", `<h1>Connexion impossible</h1><p>${clean(text)}</p>`, status);
