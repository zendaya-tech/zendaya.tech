// Les applications Kora sur le téléphone. Tout s'ouvre et s'écrit même sans
// Internet ; le reste part vers le compte Zendaya dès qu'il revient.

import { Base } from "./base.js";
import { draw, fill, h, Surface } from "./draw.js";
import { start } from "./frame.js";

const [OWN, TEAM] = [0, 1];
const [STORAGE, FILES] = [":garde", ":fichiers"];
const MAX_FILE = 1_000_000;
const at = (id) => document.getElementById(id);
const [top_, page, pages, over, told] = ["top", "page", "pages", "over", "told"].map(at);

// --- Ce qui reste sur le téléphone ---

const box = new Promise((ok, no) => {
  const open = indexedDB.open("kora", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("garde");
  [open.onsuccess, open.onerror] = [() => ok(open.result), () => no(open.error)];
});
async function kept(mode, work) {
  const store = (await box).transaction("garde", mode).objectStore("garde"), ask = work(store);
  return new Promise((ok, no) => {
    [store.transaction.oncomplete, store.transaction.onabort] = [() => ok(ask.result), () => no(store.transaction.error)];
  });
}
const load = (key) => kept("readonly", (s) => s.get(key));
const save = (key, value) => kept("readwrite", (s) => s.put(value, key));
const wipe = () => kept("readwrite", (s) => s.clear());

// --- Le compte ---

let session = JSON.parse(localStorage.getItem("session") ?? "null");
let turning = null;
class Trouble extends Error { constructor(status, message) { super(message); this.status = status; } }

async function ask(method, path, body, token, signal) {
  let response;
  try {
    response = await fetch(`/api/browser${path}`, {
      method, signal, headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch { throw new Trouble(0, "Pas d'Internet pour le moment."); }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new Trouble(response.status, answer.error ?? "Zendaya ne répond pas bien. Réessaie.");
  return answer;
}
function enter(given) {
  session = { access: given.access, refresh: given.refresh, until: Date.now() + given.expires_in * 1000, account: given.account };
  localStorage.setItem("session", JSON.stringify(session));
}
// Deux onglets ouverts ne renouvellent pas le même jeton à la fois.
const renew = () => turning ??= navigator.locks.request("session", async () => {
  const other = JSON.parse(localStorage.getItem("session") ?? "null");
  if (!other) throw new Trouble(401, "Reconnecte-toi.");
  if (other.refresh !== session.refresh) session = other;
  else enter(await ask("POST", "/auth/refresh", { refresh: session.refresh }));
}).finally(() => { turning = null; });
async function call(method, path, body, signal) {
  if (!session) throw new Trouble(401, "Connecte-toi d'abord.");
  if (session.until < Date.now() + 30_000) await renew();
  try { return await ask(method, path, body, session.access, signal); } catch (error) {
    if (error.status !== 401) throw error;
    await renew();
    return ask(method, path, body, session.access, signal);
  }
}

// --- Petites fenêtres ---

let hiding;
function tell(text) {
  told.textContent = String(text).slice(0, 300);
  clearTimeout(hiding);
  hiding = setTimeout(() => { told.textContent = ""; }, 5000);
}
const attempt = async (work) => { try { return await work(); } catch (error) { tell(error.message); } };
let closing = null;
/** `inside(done)` : ce qu'elle contient ; rend ce qu'on donne à `done`. */
function sheet(title, inside) {
  closing?.();
  return new Promise((ok) => {
    const done = (value) => { closing = null; fill(over, []); ok(value ?? null); };
    closing = done;
    fill(over, [h("div", { class: "veil", onclick: (e) => { if (e.target === e.currentTarget) done(); } },
      h("section", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title },
        h("div", { class: "row between" }, h("h2", {}, title), h("button", { class: "round", "aria-label": "Fermer", onclick: () => done() }, "×")), inside(done)))]);
    over.querySelector("a, input, button.primary")?.focus();
  });
}
addEventListener("keydown", (e) => { if (e.key === "Escape") closing?.(); });

async function scan(read) {
  let film, on = true;
  const shown = sheet("Montre le code-barres", () => [h("video", { playsinline: true }), h("p", { class: "muted" }, "Tiens le code à plat, dans la lumière.")]);
  shown.then(() => { on = false; film?.getTracks().forEach((track) => track.stop()); });
  try {
    film = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    if (!on) return film.getTracks().forEach((track) => track.stop());
    const video = over.querySelector("video"), eye = new BarcodeDetector();
    video.srcObject = film;
    await video.play();
    while (on) {
      const [found] = await eye.detect(video);
      if (found && on) { closing?.(); return read(found.rawValue); }
      await new Promise((again) => setTimeout(again, 150));
    }
  } catch { if (on) { closing?.(); tell("La caméra ne s'ouvre pas. Tape le code à la main."); } }
}

// --- Fichiers et papiers ---

const bytesOf = (text) => new TextEncoder().encode(text);
const encode = (bytes) => { let text = ""; for (let ix = 0; ix < bytes.length; ix += 8192) text += String.fromCharCode(...bytes.subarray(ix, ix + 8192)); return btoa(text); };
const decode = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const words = (bytes) => { try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); } };

function cells(text) {
  const first = text.split("\n", 1)[0], mark = [";", "\t", ","].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows = [[]];
  let [word, quoted, was] = ["", false, false];
  const end = () => {
    const net = word.trim(), plain = net.replace(/[\s\u202f\u00a0]/g, "").replace(",", ".");
    rows.at(-1).push(was ? word : /^-?(0|[1-9]\d*)(\.\d+)?$/.test(plain) ? Number(plain) : net);
    [word, was] = ["", false];
  };
  for (let ix = 0; ix < text.length; ix++) {
    const c = text[ix];
    if (quoted) {
      if (c !== '"') word += c;
      else if (text[ix + 1] === '"') { word += c; ix++; } else quoted = false;
    } else if (c === '"' && !word.trim()) [quoted, was, word] = [true, true, ""];
    else if (c === mark) end();
    else if (c === "\n") { end(); rows.push([]); } else if (c !== "\r") word += c;
  }
  end();
  return rows.filter((row) => row.some((cell) => cell !== ""));
}
// Un tableur ne doit pas lire « =… » comme une formule.
const quote = (cell) => { const text = String(cell ?? ""); return typeof cell === "number" ? text.replace(".", ",") : `"${(/^[=+\-@\t]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`; };
const table = ({ columns = [], rows = [] }) => `\ufeff${[columns, ...rows].map((row) => row.map(quote).join(";")).join("\r\n")}`;

function paper(doc) {
  const line = (l) => {
    if (typeof l === "string") return h("p", {}, l);
    const style = { "font-size": l.size ? `${l.size * 1.3}px` : undefined, "font-weight": l.bold ? "700" : undefined, "text-align": { center: "center", end: "right" }[l.align] };
    if (l.divider) return h("hr");
    if (l.space) return h("div", { style: { height: `${Math.min(l.space, 300)}px` } });
    if (l.row) return h("div", { class: "row", style }, l.row.map((one) => h("span", {}, one)));
    if (l.table) return h("table", {}, h("tr", {}, (l.table.columns ?? []).map((c) => h("th", {}, c))), (l.table.rows ?? []).map((row) => h("tr", {}, row.map((c) => h("td", {}, c)))));
    return h("p", { style }, l.text ?? "");
  };
  return sheet(doc.title || "Document", () => [
    h("div", { class: "paper column tight" }, doc.title && h("h2", { style: { "text-align": doc.size === "ticket" ? "center" : undefined } }, doc.title), (doc.lines ?? []).map(line)),
    h("button", { class: "primary", onclick: () => print() }, "Imprimer ou garder en PDF")]);
}
const give = (name, bytes) => sheet("Ton fichier est prêt", (done) => {
  const url = URL.createObjectURL(new Blob([bytes]));
  setTimeout(() => URL.revokeObjectURL(url), 600_000);
  return h("div", { class: "column" }, h("a", { class: "go", href: url, download: name, onclick: () => setTimeout(done, 300) }, `Télécharger ${name}`));
});

// --- Une application ouverte ---

let open = null;

class App {
  constructor(id, { name, manifest, files }, saved, team) {
    Object.assign(this, { id, name, files, team, loose: new Map(), surfaces: new Map(), alive: true, leaving: new AbortController() });
    this.apps = (manifest.kora?.apps ?? []).map((app) => ({ ...app, badge: "" }));
    this.place = this.apps[0]?.id;
    this.key = `base:${session.account.id}:${id}`;
    this.base = new Base(saved, () => this.changed());
  }

  changed() {
    clearTimeout(this.saving);
    this.saving = setTimeout(() => this.store(), 150);
    clearTimeout(this.sending);
    this.sending = setTimeout(() => this.sync(), 900);
  }
  store() {
    clearTimeout(this.saving);
    return save(this.key, this.base.dump()).catch(() => tell("Ce téléphone n'a plus de place : tes changements ne sont pas gardés."));
  }

  async run() {
    if (this.apps.length === 0) return tell("Cette application n'a pas de page à montrer ici.");
    this.frame = await start(this.files[this.main ?? "addon.js"] ?? "", (data) => this.heard(data));
    this.sync();
    this.follow();
  }
  close() {
    this.alive = false;
    this.leaving.abort();
    clearTimeout(this.sending);
    this.frame?.stop();
    this.store();
  }
  heard(data) {
    if (!data || !this.alive) return;
    if (data.log !== undefined) return console.log(`${this.name} : ${data.log}`);
    if (data.stopped !== undefined) { console.log(data.stopped); return tell("Cette application s'est arrêtée. Ferme-la et rouvre-la."); }
    if (typeof data.method !== "string" || !Array.isArray(data.args)) return;
    Promise.resolve().then(() => this.answer(data.method, data.args))
      .then((value) => this.frame.answer(data.id, value ?? null, null), (error) => this.frame.answer(data.id, null, error.message));
  }
  go(place) { this.place = place; this.frame.event(`open:${place}`, null); show(); scrollTo(0, 0); }
  allows(can) {
    if (this.team && !this.team.can.includes(can)) throw new Error(`Ton rôle « ${this.team.role} » ne permet pas de ${can}`);
  }
  file(name) {
    const found = /^kora:(data|documents|cache)\/([^\\:*?"<>|]+)$/.exec(name ?? "");
    if (!found || found[2].split("/").some((part) => !part || part === "." || part === "..")) throw new Error(`« ${name} » : écris kora:data/nom, kora:documents/nom ou kora:cache/nom`);
    return { own: found[1] === "data", name: found[2] };
  }
  put(path, bytes, doc) {
    const { own, name } = this.file(path);
    if (own && !doc) {
      if (bytes.length > MAX_FILE) throw new Error("Sur le téléphone, un fichier fait 1 Mo au plus");
      this.base.put(FILES, name, encode(bytes));
    } else this.loose.set(path, { bytes, doc });
    return path;
  }
  read(path) {
    const { own, name } = this.file(path);
    const text = own ? this.base.kept(FILES, name) : null;
    const bytes = text === null ? this.loose.get(path)?.bytes : decode(text);
    if (!bytes) throw new Error(`« ${path} » n'existe pas sur ce téléphone`);
    return bytes;
  }

  async answer(method, args) {
    const [group, name] = method.split(".");
    const [a, b] = args;
    if (group === "db") return this.base.call(OWN, name, args);
    if (group === "shared") {
      const can = { add: "ajouter", change: "modifier", remove: "supprimer" }[name];
      if (can) this.allows(can);
      return this.base.call(TEAM, name, args);
    }
    switch (method) {
      case "storage.get": return this.base.kept(STORAGE, a);
      case "storage.set": return this.base.put(STORAGE, a, b);
      case "storage.remove": return this.base.put(STORAGE, a, null);
      case "user": {
        const { name: who } = session.account;
        return this.team ? { name: who, team: this.team.name, role: this.team.role, owner: this.team.role === null, can: this.team.can }
          : { name: who, team: null, role: null, owner: true, can: ["lire", "ajouter", "modifier", "supprimer"] };
      }
      case "ui.show": {
        if (!this.apps.some((app) => app.id === a)) throw new Error(`L'application « ${a} » n'est pas dans manifest.json`);
        if (!this.surfaces.has(a)) this.surfaces.set(a, new Surface());
        this.surfaces.get(a).show(b);
        return a === this.place ? show() : null;
      }
      case "ui.fill": { this.surfaces.get(a)?.fill(b); return show(); }
      case "apps.set": {
        const app = this.apps.find((one) => one.id === a);
        if (!app) throw new Error(`L'application « ${a} » n'existe pas`);
        if (b.title) app.title = String(b.title).slice(0, 40);
        if (b.badge !== undefined) app.badge = String(b.badge ?? "").slice(0, 20);
        if (b.hidden !== undefined) app.hidden = !!b.hidden;
        return show();
      }
      case "apps.open": return this.go(a);
      case "notice": return tell(a);
      case "tabs.open": return this.link(a);
      case "files.write": return this.put(a, typeof b?.base64 === "string" ? decode(b.base64) : bytesOf(typeof b === "string" ? b : JSON.stringify(b)));
      case "files.read": return b?.base64 ? encode(this.read(a)) : words(this.read(a));
      case "files.remove": { const { own, name: file } = this.file(a); this.loose.delete(a); return own ? this.base.put(FILES, file, null) : null; }
      case "files.table": {
        if (!/\.(csv|tsv|txt)$/i.test(a)) throw new Error("Sur le téléphone, un tableau se lit dans un .csv. Le .xlsx s'ouvre dans Kora");
        return cells(words(this.read(a)).replace(/^\ufeff/, ""));
      }
      case "files.writeTable": return this.put(String(a).replace(/\.xlsx$/i, ".csv"), bytesOf(table(b)));
      case "files.pdf": return this.put(a, null, b);
      case "files.open": {
        const loose = this.loose.get(a);
        // On ne l'attend pas : l'application continue derrière.
        if (loose?.doc) paper(loose.doc);
        else give(a.split("/").at(-1), this.read(a));
        return null;
      }
      case "print": paper(a); return null;
      case "files.pick": return this.pick(a);
      case "fetch": throw new Error("Sur le téléphone, une application ne va pas sur Internet : ouvre-la dans Kora");
      case "ai": throw new Error("L'IA répond dans Kora, sur ton PC");
      case "page.read": throw new Error("Lire une page se fait dans Kora, sur ton PC");
      case "remind": case "unremind": throw new Error("Les rappels se posent dans Kora, sur ton PC");
      case "reminders": case "apps.list": case "tabs.list": case "spaces.list": return [];
      // Ce qui habille Kora n'a pas de place ici.
      case "apps.define": case "ui.sidebar": case "set": case "write": case "background": case "frame": case "publish": case "closePanel": return null;
    }
    throw new Error(`kora.${method} ne marche pas sur le téléphone`);
  }

  link(given) {
    const url = new URL(typeof given === "string" ? given : given?.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Une adresse commence par https://");
    // La version Web de WhatsApp ne marche pas sur un téléphone.
    if (url.host === "web.whatsapp.com" && url.pathname === "/send") url.host = "api.whatsapp.com";
    sheet(`Ouvrir ${url.host} ?`, (done) => h("a", { class: "go", href: url.href, target: "_blank", rel: "noreferrer", onclick: () => setTimeout(done, 100) }, "Ouvrir"));
    return null;
  }
  async pick(how) {
    const types = (how?.types ?? []).filter((type) => /^\w{1,8}$/.test(type)).map((type) => `.${type}`);
    const file = await sheet("Choisis un fichier", (done) => h("input", { type: "file", accept: types.join(",") || undefined, onchange: (e) => done(e.target.files[0]) }));
    if (!file) return null;
    if (file.size > 20 * MAX_FILE) throw new Error("20 Mo au plus");
    const name = file.name.replace(/[\\/:*?"<>|]/g, "_");
    return { name, file: this.put(`kora:cache/${name}`, new Uint8Array(await file.arrayBuffer())), size: file.size };
  }

  // --- Vers le compte ---

  sync() { return this.syncing ??= this.exchange().catch((error) => this.failed(error)).finally(() => { this.syncing = null; }); }
  failed(error) {
    this.offline = error.status === 0;
    if (error.status === 401) return leave("Reconnecte-toi à ton compte Zendaya.");
    if (error.status !== 0) tell(error.message);
    show();
  }
  async exchange() {
    await this.meet();
    await this.scope(OWN, null);
    if (this.team) await this.scope(TEAM, this.team.id);
    if (!this.alive) return;
    this.offline = false;
    show();
  }
  /** L'équipe a pu changer sur le PC. */
  async meet() {
    const { team } = await call("GET", `/teams?app=${encodeURIComponent(this.id)}`);
    const before = JSON.stringify(this.team);
    if (this.team && !team) { this.base.forget(TEAM); delete this.base.marks[TEAM]; }
    this.team = team && { id: team.id, name: team.name, role: team.role, can: team.can };
    if (JSON.stringify(this.team) === before) return;
    await save(`equipe:${this.key}`, this.team);
    this.frame.event("team", await this.answer("user", []));
  }
  async scope(scope, team) {
    const { marks } = this.base, whose = String(team ?? session.account.id);
    if (marks[scope]?.whose !== whose) {
      // Ce qu'on prépare avant d'avoir une équipe part avec elle.
      if (marks[scope] && scope === TEAM) this.base.forget(TEAM);
      marks[scope] = { whose, after: 0 };
    }
    for (let more = true; more && this.alive;) {
      const sent = this.base.waiting(scope);
      const answer = await call("POST", "/apps/sync", { app: this.id, team, after: marks[scope].after, changes: sent });
      marks[scope].after = answer.seq;
      const news = this.base.passed(scope, sent, answer.refused, answer.rows);
      clearTimeout(this.sending);
      if (answer.refused.length) tell("Ton rôle ne permet pas ce changement : il a été annulé.");
      for (const kind of news) this.frame.event(kind === STORAGE ? "storage" : kind === FILES ? "files" : `${scope === OWN ? "db" : "shared"}:${kind}`, null);
      more = answer.more || this.base.waiting(scope).length > 0;
    }
  }
  /** Le serveur répond dès que l'équipe a du nouveau. */
  async follow() {
    while (this.alive) {
      const rest = (ms) => new Promise((again) => setTimeout(again, ms));
      if (document.hidden || !this.team || !this.base.marks[TEAM]) { await rest(3000); if (!this.team && !document.hidden && Date.now() - (this.looked ?? 0) > 30_000) { this.looked = Date.now(); await this.sync(); } continue; }
      try {
        const { news } = await call("GET", `/teams/${this.team.id}/wait?after=${this.base.marks[TEAM].after}`, undefined, this.leaving.signal);
        if (news && this.alive) await this.sync();
      } catch (error) { if (this.alive) { if (error.status === 404) await this.sync(); await rest(8000); } }
    }
  }
}

// --- Les écrans ---

let [asked, list, error, creating, busy] = [false, null, "", false, false];
const icon = (app) => app.icon && h("span", { class: "icon", style: { "--i": `url("${app.icon}")` } });

function show() {
  if (asked) return;
  asked = true;
  // Tout de suite après ce qui se passe : plusieurs changements, un dessin.
  queueMicrotask(() => { asked = false; paint(); });
}
function paint() {
  if (!session) {
    fill(top_, [h("strong", {}, "Mes apps Kora")]);
    fill(pages, []);
    return fill(page, [entry()]);
  }
  if (!open) {
    document.title = "Mes apps Kora";
    fill(top_, [h("strong", {}, "Mes apps Kora"), h("button", { onclick: () => leave() }, "Se déconnecter")]);
    fill(pages, []);
    return fill(page, [home()]);
  }
  document.title = open.name;
  const waiting = open.base.waiting(OWN).length + open.base.waiting(TEAM).length;
  fill(top_, [h("button", { class: "round", "aria-label": "Retour à mes apps", onclick: () => { open.close(); open = null; home_(); show(); } }, "‹"), h("strong", {}, open.name),
    open.offline ? h("span", { class: "badge" }, waiting ? `Hors ligne · ${waiting} à envoyer` : "Hors ligne") : open.team && h("span", { class: "badge" }, open.team.name)]);
  const shown = open.apps.filter((app) => !app.hidden);
  fill(pages, shown.length > 1 ? shown.map((app) => h("button", { key: app.id, "aria-current": app.id === open.place ? "page" : undefined, onclick: () => open.go(app.id) }, app.title, app.badge && h("span", { class: "badge" }, app.badge))) : []);
  const surface = open.surfaces.get(open.place);
  if (open.apps.find((app) => app.id === open.place)?.page) return fill(page, [h("p", { class: "muted" }, "Cette page est faite en HTML : elle s'ouvre seulement dans Kora, sur ton PC.")]);
  if (!surface) return fill(page, [h("p", { class: "muted" }, "Ouverture…")]);
  const now = open;
  try {
    fill(page, [h("div", { key: `${open.id}/${open.place}` }, draw(surface, {
      act: (handler, args) => now.frame.event("ui", { place: now.place, handler, args }), again: show, files: open.files, scan,
    }))]);
  } catch (wrong) { console.log(wrong); fill(page, [h("p", { class: "danger-text" }, wrong.message)]); }
}

function entry() {
  const send = async (e) => {
    e.preventDefault();
    if (busy) return;
    const { name, email, password } = Object.fromEntries(new FormData(e.target));
    [busy, error] = [true, ""];
    show();
    try {
      enter(await ask("POST", creating ? "/auth/sign-up" : "/auth/sign-in", { ...(creating ? { name } : {}), email, password, device: "Mon téléphone" }));
      home_();
    } catch (wrong) { error = wrong.message; }
    busy = false;
    show();
  };
  const field = (name, label, more) => h("label", { key: name, class: "field" }, h("span", {}, label), h("input", { name, required: true, ...more }));
  return h("form", { class: "column", onsubmit: send }, h("img", { class: "logo", src: "icone.svg", alt: "" }),
    h("h1", {}, creating ? "Créer un compte Zendaya" : "Tes apps, sur ton téléphone"),
    h("p", { class: "muted" }, "Le même compte que dans Kora. Tes apps et leurs données te suivent."),
    creating && field("name", "Ton nom", { autocomplete: "name", type: "text" }),
    field("email", "Adresse e-mail", { type: "email", autocomplete: "username" }),
    field("password", "Mot de passe", { type: "password", autocomplete: creating ? "new-password" : "current-password" }),
    error && h("p", { class: "danger-text", role: "alert" }, error),
    h("button", { class: "primary", disabled: busy }, creating ? "Créer mon compte" : "Me connecter"),
    h("button", { type: "button", onclick: () => { creating = !creating; error = ""; show(); } }, creating ? "J'ai déjà un compte" : "Créer un compte"));
}

function home() {
  if (!list) return h("p", { class: "muted" }, "Un instant…");
  return h("div", { class: "column" }, h("h1", {}, `Bonjour ${session.account.name.split(" ")[0]}`),
    list.length ? h("div", { class: "apps" }, list.map((app) => h("button", { key: app.app, onclick: () => attempt(() => launch(app.app)) },
      icon(app), h("strong", {}, app.name), !app.mine && h("span", { class: "muted" }, "Partagée par ton équipe"))))
      : h("div", { class: "card" }, h("h2", {}, "Rien ici pour le moment"), h("p", {}, "Dans Kora, sur ton PC : Paramètres, puis Addons. À côté de « Sur ton téléphone », choisis « Envoyer ».")),
    h("button", { onclick: () => attempt(join) }, "Rejoindre une équipe avec un code"),
    h("p", { class: "muted" }, "Pour l'avoir comme une vraie app : menu du navigateur, puis « Ajouter à l'écran d'accueil »."));
}
async function join() {
  const code = await sheet("Le code de ton équipe", (done) => h("form", { class: "column", onsubmit: (e) => { e.preventDefault(); done(new FormData(e.target).get("code")); } },
    h("input", { name: "code", required: true, placeholder: "ABCDE-FGHJK", autocapitalize: "characters", autocomplete: "off" }), h("button", { class: "primary" }, "Rejoindre")));
  if (!code) return;
  const team = await call("POST", "/teams/join", { code });
  tell(`Te voilà dans « ${team.name} ». Ton rôle : ${team.role}.`);
  await home_();
}
async function home_() {
  const key = `liste:${session.account.id}`;
  list = (await load(key)) ?? null;
  show();
  try {
    const { apps } = await call("GET", "/apps");
    list = await Promise.all(apps.map(async (app) => {
      const pack = await bring(app).catch(() => null);
      const shown = pack?.manifest.kora?.apps?.find((one) => one.icon)?.icon;
      return { ...app, icon: shown && pack.files[shown] };
    }));
    await save(key, list);
  } catch (wrong) {
    if (wrong.status === 401) return leave("Reconnecte-toi à ton compte Zendaya.");
    list ??= [];
    tell(wrong.message);
  }
  show();
}
/** L'application elle-même, prise une fois par version. */
async function bring({ app, at: when }) {
  const key = `app:${session.account.id}:${app}`, known = await load(key);
  if (known && (when === undefined || known.at === when)) return known.pack;
  const pack = await call("GET", `/apps/package?app=${encodeURIComponent(app)}`);
  await save(key, { at: when, pack });
  return pack;
}
async function launch(id) {
  const pack = await bring({ app: id });
  const key = `base:${session.account.id}:${id}`;
  open = new App(id, pack, await load(key), (await load(`equipe:${key}`)) ?? null);
  open.main = pack.manifest.main;
  show();
  scrollTo(0, 0);
  await open.run();
}
async function leave(why) {
  if (!why) {
    const sure = await sheet("Te déconnecter ?", (done) => [h("p", {}, "Tes apps et leurs données partent de ce téléphone. Ce qui n'a pas encore été envoyé serait perdu."), h("button", { class: "danger", onclick: () => done(true) }, "Me déconnecter")]);
    if (!sure) return;
    await call("POST", "/auth/logout").catch(() => {});
  }
  open?.close();
  [open, list, error] = [null, null, why ?? ""];
  session = null;
  localStorage.removeItem("session");
  // Une session finie toute seule ne doit rien faire perdre.
  if (!why) await wipe();
  show();
}

document.addEventListener("visibilitychange", () => { if (!open) return; if (document.hidden) open.store(); else open.sync(); });
addEventListener("online", () => open?.sync());
navigator.serviceWorker?.register("sw.js").catch(() => {});
if (session) home_(); else show();
