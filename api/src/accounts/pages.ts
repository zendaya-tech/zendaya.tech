/** Les pages de connexion, pour Kora et pour les applications externes : une question par écran. */

import { randomBytes } from "node:crypto";
import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/server";
import type { Response } from "express";
import { MIN_PASSWORD } from "./accounts.service.js";
import type { Known } from "./browsers.service.js";
import { LOGO } from "./logo.js";

export type Page = { status: number; headers: Record<string, string>; body: string };

export const sendPage = (response: Response, { status, headers, body }: Page) =>
  void response.status(status).set(headers).send(body);

const clean = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const STYLE = `
:root{color-scheme:light dark;--bg:#f0f4f9;--card:#fff;--ink:#1f1f24;--soft:#444a53;--line:#c4ccd6;--thin:#dde3ea;--violet:#5b32ce;--tint:#5b32ce1a;--cta:#5b32ce;--hover:#4a26b0;--wrong:#b3261e}
@media(prefers-color-scheme:dark){:root{--bg:#0d1016;--card:#171b22;--ink:#f6f4fb;--soft:#aba5bf;--line:#4a525f;--thin:#2b313a;--violet:#b39bff;--tint:#a88bff26;--hover:#6d44e2;--wrong:#f0867d}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;align-content:center;justify-items:center;gap:14px;padding:24px;background:var(--bg);color:var(--ink);font:16px/1.5 Outfit,"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif}
main{width:min(960px,100%);min-height:380px;padding:36px;border-radius:28px;background:var(--card);display:grid;grid-template-columns:1fr 1fr;gap:20px 48px}
h1{margin:22px 0 12px;font-size:clamp(1.8rem,4vw,2.5rem);line-height:1.18;font-weight:400;letter-spacing:-.01em;overflow-wrap:anywhere}p{margin:0;color:var(--soft);overflow-wrap:anywhere}
.logos{display:flex;align-items:center;gap:12px;color:var(--soft)}.logos img,.tile{width:48px;height:48px;border-radius:12px;object-fit:contain}.tile{display:grid;place-items:center;background:var(--tint);color:var(--violet);font-size:20px;font-weight:600}
.right{display:flex;flex-direction:column;gap:16px;padding-top:66px;min-width:0}form{display:flex;flex-direction:column;gap:16px;flex:1}
label{display:grid;gap:6px;font-size:.88rem;color:var(--soft)}label small{font-size:.85rem}
input{font:inherit;color:var(--ink)}input:not([type=checkbox]){width:100%;min-height:56px;padding:0 16px;border-radius:12px;border:1px solid var(--line);background:transparent}
.tick{display:flex;align-items:center;gap:12px;min-height:32px;font-size:.93rem;color:var(--ink);cursor:pointer}.tick input{width:18px;height:18px;margin:0;accent-color:var(--cta)}
input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--violet);outline-offset:2px}
button,.link{font:inherit;font-size:.93rem;font-weight:560;min-height:44px;padding:0 14px;border:0;border-radius:99px;background:transparent;color:var(--violet);text-decoration:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
button:hover,.link:hover{background:var(--tint)}.go{padding:0 26px;background:var(--cta);color:#fff}.go:hover{background:var(--hover)}
.act{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:auto;padding-top:20px}.act .first{margin-right:auto;margin-left:-14px}
.key{border:1px solid var(--line);align-self:flex-start;padding:0 20px}
.chip{display:inline-flex;align-items:center;gap:10px;max-width:100%;min-height:40px;padding:4px 14px 4px 5px;border:1px solid var(--line);border-radius:99px;color:var(--ink);font-size:.93rem;text-decoration:none;margin-top:6px}.chip span:nth-child(2){overflow:hidden;text-overflow:ellipsis}
.face{width:30px;height:30px;flex:none;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:var(--tint);color:var(--violet);font-size:.78rem;font-weight:600}
.who{display:flex;align-items:center;border-bottom:1px solid var(--thin)}.who form{flex:1;min-width:0}.who form+form{flex:none}
.pick{width:100%;min-height:68px;padding:8px;border-radius:12px;justify-content:flex-start;gap:14px;color:var(--ink);font-weight:450;text-align:left}.pick small{display:block;color:var(--soft);font-weight:400;overflow-wrap:anywhere}
ul{list-style:none;margin:0;padding:0;display:grid;gap:12px}li{display:flex;gap:12px;color:var(--ink)}li::before{content:"✓";color:var(--violet);font-weight:700}
.rules{gap:4px;font-size:.88rem}.rules li{color:var(--soft);gap:9px}.rules li::before{content:"○";color:inherit;font-weight:400;width:1em;text-align:center}.rules li.ok{color:var(--ink)}.rules li.ok::before{content:"✓";color:var(--violet);font-weight:700}
.at{margin-top:14px;font-size:.88rem}.tick a{color:var(--violet)}button.chip{font-weight:450;width:auto;justify-self:start;align-self:flex-start;justify-content:flex-start;background:transparent}
.asked{display:grid;gap:6px;color:var(--soft)}.asked small{font-size:.85rem}.six{display:grid}.six b{display:none}.six.on{position:relative;grid-template-columns:repeat(6,1fr);gap:9px;max-width:380px}.six.on b{display:grid;place-items:center;height:60px;border:1px solid var(--line);border-radius:14px;color:var(--ink);font-size:24px;font-weight:500;font-variant-numeric:tabular-nums}
.six.on input{position:absolute;inset:0;z-index:1;height:100%;padding:0;border:0;outline:0;background:transparent;caret-color:transparent;-webkit-text-fill-color:transparent}.six.on input::selection{background:transparent}.six.on input:-webkit-autofill{transition:background-color 99999s}
.six.on b.full{border-color:var(--violet)}.six.on:focus-within b.next{border-color:var(--violet);box-shadow:0 0 0 3px var(--tint)}.six.on:focus-within b.next:empty::after{content:"";width:2px;height:24px;border-radius:2px;background:var(--violet)}.rescue{align-self:flex-start;margin-left:-14px}
.wrong{color:var(--wrong);font-size:.93rem}.sr{position:absolute;width:1px!important;height:1px!important;min-height:0!important;padding:0!important;overflow:hidden;clip-path:inset(50%)}[hidden]{display:none!important}
footer{width:min(960px,100%);display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 24px;padding:0 20px;font-size:.8rem;color:var(--soft)}footer a{color:inherit;text-decoration:none;margin-left:20px}footer a:hover{text-decoration:underline}
@media(max-width:700px){body{display:flex;flex-direction:column;padding:0;background:var(--card)}main{width:100%;flex:1;align-content:start;grid-template-columns:1fr;padding:28px 22px;border-radius:0}.right{padding-top:12px}footer{padding:14px 22px calc(14px + env(safe-area-inset-bottom))}footer a:first-child{margin-left:0}}`;

/** Les règles d'un nouveau mot de passe, cochées pendant la frappe. L'API les revérifie (readNewPassword). */
const RULES = [
  ["long", `${MIN_PASSWORD} caractères ou plus`], ["letter", "Au moins une lettre"],
  ["mark", "Au moins un chiffre, un signe ou un espace"], ["same", "Les deux sont identiques"],
] as const;

/** Montrer le mot de passe, cocher les règles, et la clé d'accès. La page marche aussi sans. */
const SCRIPT = `
const $=(s)=>document.querySelector(s),see=$("#see"),key=$("#key");
if(see){see.closest("label").hidden=false;see.onchange=()=>{for(const i of document.querySelectorAll("[data-secret]"))i.type=see.checked?"text":"password"}}
const rules=$("#rules");
if(rules){const f=rules.closest("form"),one=f.password,two=f.again,check=()=>{const v=one.value,ok={long:v.length>=${MIN_PASSWORD},letter:/\\p{L}/u.test(v),mark:/[^\\p{L}]/u.test(v),same:v!==""&&v===two.value};
for(const li of rules.children)li.classList.toggle("ok",ok[li.dataset.rule]);
one.setCustomValidity(v===""||(ok.long&&ok.letter&&ok.mark)?"":"Ce mot de passe ne suit pas encore toutes les règles.");two.setCustomValidity(two.value===""||ok.same?"":"Les deux mots de passe ne sont pas les mêmes.")};f.addEventListener("input",check);check()}
const six=$("#six");
if(six){const f=six.querySelector("input"),boxes=six.querySelectorAll("b"),swap=$("#rescue"),name=$("#otp-label");let app=true;
const draw=()=>{if(!app)return;f.value=f.value.replace(/\\D/g,"").slice(0,6);const v=f.value;boxes.forEach((b,i)=>{b.textContent=v[i]||"";b.className=(v[i]?"full ":"")+(i===Math.min(v.length,5)?"next":"")})};
const mode=()=>{six.classList.toggle("on",app);f.inputMode=app?"numeric":"text";if(app)f.pattern="[0-9]{6}";else f.removeAttribute("pattern");f.autocomplete=app?"one-time-code":"off";name.textContent=app?"Code":"Code de secours";swap.textContent=app?"Téléphone perdu ? Utiliser un code de secours":"Utiliser mon téléphone";draw()};
f.removeAttribute("maxlength");$("#otp-help").hidden=true;swap.hidden=false;swap.onclick=()=>{app=!app;f.value="";mode();f.focus()};f.addEventListener("input",draw);
document.addEventListener("selectionchange",()=>{const n=f.value.length;if(app&&document.activeElement===f&&f.selectionStart===f.selectionEnd&&f.selectionEnd!==n)f.setSelectionRange(n,n)});mode()}
const bytes=(t)=>Uint8Array.from(atob(t.replace(/-/g,"+").replace(/_/g,"/")),(c)=>c.charCodeAt(0));
const text=(b)=>b?btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,""):undefined;
if(key&&window.PublicKeyCredential){key.hidden=false;key.onclick=async()=>{try{
const o=JSON.parse(key.dataset.options),c=await navigator.credentials.get({publicKey:{...o,challenge:bytes(o.challenge),allowCredentials:[]}}),r=c.response;
const f=$("#with-key");f.answer.value=JSON.stringify({id:c.id,rawId:text(c.rawId),type:c.type,clientExtensionResults:{},response:{clientDataJSON:text(r.clientDataJSON),authenticatorData:text(r.authenticatorData),signature:text(r.signature),userHandle:text(r.userHandle)}});f.submit()
}catch{$("#key-wrong").hidden=false}}}`;

type Look = { title: string; left: string; right: string; status?: number; returns?: string };

/** `returns` : le navigateur bloque aussi la redirection qui suit un formulaire. */
function page({ title, left, right, status = 200, returns = "" }: Look): Page {
  const nonce = randomBytes(16).toString("base64");
  return {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; img-src data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; form-action 'self' ${returns}; frame-ancestors 'none'; base-uri 'none'`,
    },
    body: `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,viewport-fit=cover"><meta name="robots" content="noindex"><title>${clean(title)} · Zendaya</title><link rel="icon" href="${LOGO}"><style nonce="${nonce}">${STYLE}</style><main><div>${left}</div><div class="right">${right}</div></main><footer><span>Compte Zendaya</span><span><a href="https://zendaya.tech/#contact">Aide</a><a href="https://zendaya.tech/cgu">Conditions</a></span></footer><script nonce="${nonce}">${SCRIPT}</script></html>`,
  };
}

/** Qui demande la connexion, et ce que chaque formulaire doit rapporter. */
export type Ask = {
  action: string; fields: Record<string, string>;
  app: { name: string; about: string; logo?: string };
  /** Une application externe : ce qu'elle verra, d'où elle vient, et où l'on repart. */
  outside?: { rights: string[]; site: string; returns: string };
};

const zendaya = `<div class="logos"><img src="${LOGO}" alt="Zendaya"></div>`;
const wrong = (text?: string) => (text ? `<p class="wrong" role="alert">${clean(text)}</p>` : "");
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase();
const face = ({ name, avatar }: Pick<Known, "name" | "avatar">) =>
  avatar ? `<img class="face" src="${clean(avatar)}" alt="">` : `<span class="face" aria-hidden="true">${clean(initials(name))}</span>`;

/** Tout ce que les écrans d'une même demande ont en commun. */
export class SignInPages {
  constructor(private readonly ask: Ask) {}

  private form(step: string, inner: string, extra: Record<string, string> = {}, attributes = "") {
    const kept = Object.entries({ ...this.ask.fields, step, ...extra })
      .map(([name, value]) => `<input type="hidden" name="${name}" value="${clean(value)}">`).join("");
    return `<form method="post" action="${this.ask.action}"${attributes}>${kept}${inner}</form>`;
  }
  private to(screen: string) {
    return `${this.ask.action}?${clean(new URLSearchParams({ ...this.ask.fields, ...(screen ? { screen } : {}) }).toString())}`;
  }
  private get forWhom() {
    return `<p>pour continuer vers <strong>${clean(this.ask.app.name)}</strong>${this.ask.app.about ? `, ${clean(this.ask.app.about)}` : ""}</p>`;
  }
  private make(look: Look) {
    return page({ ...look, returns: this.ask.outside?.returns ?? "" });
  }
  private chip(who: { name: string; avatar: string | null; email: string }) {
    return `<a class="chip" href="${this.to("autre")}" title="Changer de compte">${face(who)}<span>${clean(who.email)}</span><span aria-hidden="true">▾</span></a>`;
  }

  choose(known: Known[]) {
    const rows = known.map((one) => `<div class="who">${
      this.form("compte", `<button class="pick">${face(one)}<span>${clean(one.name)}<small>${clean(one.email)}</small></span></button>`, { account: String(one.id) })
    }${this.form("oublier", `<button aria-label="Retirer ${clean(one.email)} de cet appareil">Retirer</button>`, { account: String(one.id) })}</div>`).join("");
    return this.make({
      title: "Choisir un compte", left: `${zendaya}<h1>Choisissez un compte</h1>${this.forWhom}`,
      right: `<div>${rows}<a class="link pick" href="${this.to("autre")}"><span class="face" aria-hidden="true">+</span>Utiliser un autre compte</a></div>`,
    });
  }

  email(passkey: PublicKeyCredentialRequestOptionsJSON, given: { email?: string; error?: string; status?: number } = {}) {
    return this.make({
      title: "Connexion", status: given.status, left: `${zendaya}<h1>Connexion</h1>${this.forWhom}`,
      right: `${this.form("adresse", `<label>Adresse e-mail<input name="email" type="email" autocomplete="username webauthn" required autofocus maxlength="200" value="${clean(given.email ?? "")}"></label>
${wrong(given.error)}<button type="button" id="key" class="key" hidden data-options="${clean(JSON.stringify(passkey))}">Utiliser une clé d’accès</button><p id="key-wrong" class="wrong" role="alert" hidden>La clé d’accès n’a pas été utilisée. Le mot de passe marche toujours.</p>
<div class="act"><a class="link first" href="${this.to("creer")}">Créer un compte</a><button class="go">Suivant</button></div>`)}${this.form("cle", "", { answer: "" }, ' id="with-key" hidden')}`,
    });
  }

  password(given: { email: string; forgot: string | null; error?: string; status?: number }) {
    const who = { name: given.email, avatar: null, email: given.email };
    return this.make({
      title: "Mot de passe", status: given.status, left: `${zendaya}<h1>Bienvenue</h1>${this.chip(who)}`,
      right: this.form("motdepasse", `<input class="sr" name="email" type="email" autocomplete="username" readonly tabindex="-1" aria-hidden="true" value="${clean(given.email)}">
<label>Mot de passe<input name="password" type="password" data-secret autocomplete="current-password" required autofocus maxlength="200"></label>
${wrong(given.error)}<label class="tick" hidden><input type="checkbox" id="see">Afficher le mot de passe</label>
<label class="tick"><input type="checkbox" name="remember" value="1">Rester connecté sur cet appareil</label>
<div class="act">${given.forgot ? `<a class="link first" href="${clean(given.forgot)}">Mot de passe oublié ?</a>` : ""}<button class="go">Suivant</button></div>`),
    });
  }

  code(who: { name: string; avatar: string | null; email: string }, pass: string, given: { error?: string; status?: number } = {}) {
    return this.make({
      title: "Validation en deux étapes", status: given.status,
      left: `${zendaya}<h1>Validation en deux étapes</h1><p>Confirmez que c’est bien vous.</p>${this.chip(who)}`,
      right: this.form("code", `<p>Ouvrez votre application d’authentification et entrez le code à six chiffres.</p>
<div class="asked"><label for="otp" id="otp-label">Code</label><span class="six" id="six"><input id="otp" name="otp" aria-describedby="otp-help" autocomplete="one-time-code" required autofocus maxlength="20">${'<b aria-hidden="true"></b>'.repeat(6)}</span><small id="otp-help">Téléphone perdu : entrez un de vos codes de secours.</small></div>
<button type="button" id="rescue" class="rescue" hidden>Téléphone perdu ? Utiliser un code de secours</button>
${wrong(given.error)}<label class="tick"><input type="checkbox" name="trust" value="1">Ne plus demander de code ici pendant 30 jours</label>
<div class="act"><button class="go">Suivant</button></div>`, { pass }),
    });
  }

  /** Créer un compte, en trois écrans : ce qui est déjà donné voyage dans le formulaire, sauf le mot de passe. */
  private creating(at: number, title: string, below: string, right: string, status?: number) {
    return this.make({ title, status, left: `${zendaya}<h1>${title}</h1>${below}<p class="at">Étape ${at} sur 3</p>`, right });
  }

  newName(given: { name?: string; error?: string; status?: number } = {}) {
    return this.creating(1, "Créez votre compte Zendaya", this.forWhom,
      this.form("nom", `<label>Votre nom<input name="name" autocomplete="name" required autofocus maxlength="80" value="${clean(given.name ?? "")}"></label>
${wrong(given.error)}<div class="act"><a class="link first" href="${this.to("autre")}">J’ai déjà un compte</a><button class="go">Suivant</button></div>`), given.status);
  }

  newEmail(given: { name: string; email?: string; error?: string; status?: number }) {
    return this.creating(2, "Votre adresse e-mail", "<p>Elle vous servira à vous connecter.</p>",
      this.form("nouvelle-adresse", `<label>Adresse e-mail<input name="email" type="email" autocomplete="username" required autofocus maxlength="200" value="${clean(given.email ?? "")}"></label>
${wrong(given.error)}<div class="act"><a class="link first" href="${this.to("creer")}">Retour</a><button class="go">Suivant</button></div>`, { name: given.name }), given.status);
  }

  newPassword(given: { name: string; email: string; error?: string; status?: number }) {
    return this.creating(3, "Choisissez un mot de passe",
      this.form("nom", `<button class="chip" title="Changer d’adresse">${face({ name: given.name, avatar: null })}<span>${clean(given.email)}</span><span aria-hidden="true">▾</span></button>`,
        { name: given.name, email: given.email }),
      this.form("creer", `<input class="sr" name="email" type="email" autocomplete="username" readonly tabindex="-1" aria-hidden="true" value="${clean(given.email)}">
<label>Mot de passe<input name="password" type="password" data-secret autocomplete="new-password" required autofocus minlength="${MIN_PASSWORD}" maxlength="200" aria-describedby="rules"></label>
<label>Le même, encore une fois<input name="again" type="password" data-secret autocomplete="new-password" required maxlength="200"></label>
<ul id="rules" class="rules">${RULES.map(([id, text]) => `<li data-rule="${id}">${text}</li>`).join("")}</ul>
<label class="tick" hidden><input type="checkbox" id="see">Afficher le mot de passe</label>
<label class="tick"><input type="checkbox" name="terms" value="1" required><span>J’accepte les <a href="https://zendaya.tech/cgu" target="_blank" rel="noopener">conditions d’utilisation</a> de Zendaya</span></label>
${wrong(given.error)}<div class="act"><button class="go">Créer mon compte</button></div>`, { name: given.name }), given.status);
  }

  /** Une application externe : la personne accepte ou refuse, en sachant à qui elle parle. */
  consent(who: { name: string; avatar: string | null; email: string }, pass: string) {
    const { app, outside } = this.ask;
    const tile = app.logo ? `<img src="${clean(app.logo)}" alt="">` : `<span class="tile" aria-hidden="true">${clean(initials(app.name).slice(0, 1))}</span>`;
    return this.make({
      title: `Autoriser ${app.name}`,
      left: `<div class="logos"><img src="${LOGO}" alt="Zendaya"><span aria-hidden="true">⇄</span>${tile}</div><h1>${clean(app.name)} veut accéder à votre compte</h1>${this.chip(who)}`,
      right: `<p>${clean(app.name)} (${clean(outside?.site ?? "")}) pourra :</p><ul>${(outside?.rights ?? []).map((one) => `<li>${clean(one)}</li>`).join("")}</ul>
<p>Vous pourrez retirer cet accès à tout moment, dans votre compte Zendaya.</p>
<div class="act">${this.form("refuser", '<button type="submit">Refuser</button>', { pass }, ' class="first"')}${this.form("accord", '<button class="go">Autoriser</button>', { pass })}</div>`,
    });
  }
}

const word = (title: string, text: string, status = 200) =>
  page({ title, status, left: `${zendaya}<h1>${clean(title)}</h1>`, right: `<p>${clean(text)}</p>` });

export const donePage = () => word("C’est bon !", "Kora termine la connexion. Vous pouvez fermer cet onglet.");
export const thanksPage = () => word("Merci !", "Kora vérifie le paiement et installe l’application. Vous pouvez fermer cet onglet.");
export const wrongPage = (text: string, status: number) => word("Connexion impossible", text, status);

/** Une erreur ouverte dans un navigateur. */
const ERRORS: Record<number, string> = { 403: "Accès fermé", 404: "C’est introuvable", 410: "Ce lien a expiré", 413: "C’est trop gros", 429: "Doucement" };
export const errorPage = (text: string, status: number) => word(ERRORS[status] ?? (status >= 500 ? "Panne de notre côté" : "Ça n’a pas marché"), text, status);
