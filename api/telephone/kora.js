// L'objet `kora` donné à chaque addon. Tout passe par des demandes au
// navigateur, qui vérifie les droits de son côté.
((send, timer, log) => {
  const waiting = new Map(), timers = new Map(), listeners = new Map();
  let next = 1;
  const words = (e) => (e && e.stack ? `${e.message}\n${e.stack}` : String(e));
  const call = (method, ...args) => {
    const id = next++;
    const answer = new Promise((ok, no) => waiting.set(id, [ok, no]));
    // Sans `await`, l'erreur est déjà au journal.
    answer.catch(() => {});
    if (!send(id, method, JSON.stringify(args.map((a) => (a === undefined ? null : a))))) {
      waiting.get(id)[1](new Error("trop de demandes à la fois"));
      waiting.delete(id);
    }
    return answer;
  };
  const start = (fn, ms, args, every) => {
    if (typeof fn !== "function") throw new TypeError("une fonction est attendue");
    const id = next++;
    ms = Math.max(every ? 50 : 0, Number(ms) || 0);
    timers.set(id, { fn, args, every: every ? ms : null });
    timer(id, ms);
    return id;
  };
  const watch = (work) => { Promise.resolve(work).catch((e) => log(words(e))); };
  const launch = (fn, ...args) => { try { watch(fn(...args)); } catch (e) { log(words(e)); } };
  const on = (name, fn) => {
    if (typeof fn !== "function") throw new TypeError("une fonction est attendue");
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    return () => listeners.get(name).delete(fn);
  };
  const some = (group, names) =>
    Object.freeze(Object.fromEntries(names.map((n) => [n, (...a) => call(`${group}.${n}`, ...a)])));

  // --- Les pages dessinées par Kora ---

  // Une fonction ne voyage pas : on envoie son numéro. Celles des dernières
  // versions restent, un clic a pu partir juste avant.
  const handlers = new Map(), kept = new Map(), views = new Map(), apps = new Map();
  const clean = (node, made) => {
    // `erreur && text(erreur)` ne laisse pas de trou.
    if (node === null || node === undefined || node === "" || typeof node === "boolean") return [];
    if (Array.isArray(node)) return node.flatMap((n) => clean(n, made));
    if (typeof node !== "object") return [{ type: "text", text: String(node) }];
    const out = {};
    for (const [key, value] of Object.entries(node)) {
      if (key === "children") out.children = clean(value, made);
      else if (typeof value === "function") {
        const id = next++;
        handlers.set(id, value);
        made.push(id);
        out[key] = id;
      } else if (value !== undefined && value !== null) out[key] = value;
    }
    return [out];
  };
  const show = (place, tree) => {
    const made = [], nodes = clean(tree, made);
    const past = kept.get(place) || [];
    past.push(made);
    if (past.length > 4) for (const id of past.shift()) handlers.delete(id);
    kept.set(place, past);
    const page = nodes.length === 1 ? nodes[0] : { type: "column", children: nodes };
    return call(place === "sidebar" ? "ui.sidebar" : "ui.show", place, page);
  };
  const redraw = (place) => {
    const view = views.get(place);
    if (!view || view.asked) return;
    view.asked = true;
    Promise.resolve().then(async () => {
      view.asked = false;
      try { show(place, await view.draw()); } catch (e) { log(words(e)); }
    });
  };
  const place = (id, draw) => {
    views.set(id, { draw, asked: false });
    redraw(id);
  };
  const fill = (id) => (values) => call("ui.fill", id, values);
  // Une option d'abord, ou tout de suite le contenu.
  const box = (type, named) => (...rest) => {
    const head = named ? { title: rest.shift() } : {};
    const o = rest[0];
    const plain = o && typeof o === "object" && !Array.isArray(o) && !("type" in o);
    return { type, ...head, ...(plain ? rest.shift() : {}), children: rest };
  };
  const options = (list) =>
    (list || []).map((o) => (o && typeof o === "object" ? o : { id: String(o), text: String(o) }));
  const input = (more) => (id, o) => ({ type: "input", id, ...more, ...o });
  const cards = (list) => (list || []).map((c) => ({ ...c, id: String(c.id) }));
  const ui = Object.freeze({
    column: box("column"), row: box("row"), grid: box("grid"),
    card: box("card", true), dialog: box("dialog", true),
    title: (text, o) => ({ type: "title", text, ...o }),
    text: (text, o) => ({ type: "text", text, ...o }),
    badge: (text, o) => ({ type: "badge", text, ...o }),
    stat: (label, value, o) => ({ type: "stat", label, value, ...o }),
    image: (file, o) => ({ type: "image", file, ...o }),
    divider: () => ({ type: "divider" }),
    space: () => ({ type: "space" }),
    button: (text, o) => ({ type: "button", text, ...(typeof o === "function" ? { onClick: o } : o) }),
    calendar: (o) => ({ type: "calendar", ...o }),
    board: (columns, o) => ({
      type: "board", ...o,
      columns: options(columns).map((c) => ({ ...c, id: String(c.id), cards: cards(c.cards) })),
    }),
    map: (points, o) => ({ type: "map", points: cards(points), ...o }),
    scan: (fn, o) => ({ type: "scan", id: "scan", onScan: fn, ...o }),
    password: input({ password: true }),
    input: input({}), number: input({ number: true }), area: input({ lines: 5 }),
    select: (id, list, o) => ({ type: "select", id, options: options(list), ...o }),
    tabs: (id, list, o) => ({ type: "tabs", id, options: options(list), ...o }),
    toggle: (id, label, o) => ({ type: "switch", id, label, ...o }),
    table: (o) => ({
      type: "table", ...o, actions: options(o.actions),
      rows: (o.rows || []).map((r) => (Array.isArray(r) ? { cells: r } : r)),
    }),
    chart: (form, data, o) => ({ type: "chart", form, data, ...o }),
    progress: (value, o) => ({ type: "progress", value, ...o }),
  });

  // --- Les applications ---

  const TYPES = { text: "string", number: "number", boolean: "boolean", list: "object", object: "object" };
  const run = async (app, name, given) => {
    const spec = apps.get(app);
    const action = spec && spec.actions && Object.hasOwn(spec.actions, name) && spec.actions[name];
    if (!action) throw new Error(`« ${name} » n'existe pas dans cette application`);
    const wanted = action.input || {};
    for (const key of Object.keys(given))
      if (!Object.hasOwn(wanted, key)) throw new Error(`« ${key} » n'est pas demandé`);
    for (const [key, kind] of Object.entries(wanted)) {
      const type = String(kind).replace("?", ""), value = given[key];
      if (value === undefined || value === null) {
        if (String(kind).endsWith("?")) continue;
        throw new Error(`Il manque « ${key} » (${type})`);
      }
      if (typeof value !== TYPES[type] || (type === "list" && !Array.isArray(value)))
        throw new Error(`« ${key} » doit être : ${type}`);
    }
    const found = await action.run(given);
    redraw(app);
    return found === undefined ? null : found;
  };
  const app = (id, spec) => {
    apps.set(id, spec);
    const actions = Object.entries(spec.actions || {}).map(([name, a]) => ({
      name, about: a.about || "", input: a.input || {},
    }));
    call("apps.define", id, actions);
    if (spec.view) place(id, spec.view);
    if (spec.onMessage) on(`message:${id}`, spec.onMessage);
    on(`open:${id}`, async () => { if (spec.onOpen) await spec.onOpen(); redraw(id); });
    if (spec.onClose) on(`close:${id}`, spec.onClose);
    return Object.freeze({
      refresh: () => redraw(id),
      fill: fill(id),
      set: (change) => call("apps.set", id, change),
      open: () => call("apps.open", id),
      close: () => call("apps.close", id),
      send: (value) => call("apps.send", id, value),
    });
  };
  on("ui", async ({ place: from, handler, args }) => {
    const fn = handlers.get(handler);
    if (!fn) return;
    try { await fn(...args); } finally { redraw(from); }
  });
  on("run", async ({ call: id, app, action, input }) => {
    let value = null, error = null;
    try { value = await run(app, action, input); } catch (e) { error = String((e && e.message) || e); }
    call("apps.reply", id, value, error);
  });

  // --- Ses données ---

  const DB = ["add", "get", "change", "remove", "find", "count", "sum", "group"];
  const tables = (group) => (name) => Object.freeze({
    ...Object.fromEntries(DB.map((n) => [n, (...a) => call(`${group}.${n}`, name, ...a)])),
    onChange: (fn) => on(`${group}:${name}`, fn),
  });
  // Une date se donne comme on veut ; ici tout voyage en millisecondes.
  const time = (at) => {
    const ms = typeof at === "number" ? at : at instanceof Date ? at.getTime()
      : Date.parse(/^\d{4}-\d\d-\d\d$/.test(at) ? `${at}T09:00` : at);
    if (!Number.isFinite(ms)) throw new TypeError(`« ${at} » n'est pas une date`);
    return ms;
  };

  globalThis.setTimeout = (fn, ms, ...args) => start(fn, ms, args, false);
  globalThis.setInterval = (fn, ms, ...args) => start(fn, ms, args, true);
  globalThis.clearTimeout = globalThis.clearInterval = (id) => { timers.delete(id); };
  const print = (...args) =>
    log(args.map((a) => (typeof a === "string" ? a : a instanceof Error ? words(a) : JSON.stringify(a))).join(" "));
  globalThis.console = Object.freeze({ log: print, info: print, warn: print, error: print });

  globalThis.kora = Object.freeze({
    set: (id, change) => call("set", id, change),
    write: (id, text) => call("write", id, text),
    erase: (id) => call("write", id, null),
    background: (place, value) => call("background", place, value),
    frame: (change) => call("frame", change),
    ui,
    app,
    sidebar: (draw) => {
      place("sidebar", draw);
      return Object.freeze({ refresh: () => redraw("sidebar"), fill: fill("sidebar") });
    },
    apps: some("apps", ["list", "run"]),
    notice: (text) => call("notice", text),
    openPanel: (file, size) => call("openPanel", file, size),
    closePanel: () => call("closePanel"),
    onClick: (id, fn) => on(`click:${id}`, fn),
    onCommand: (id, fn) => on(`command:${id}`, fn),
    onMenu: (id, fn) => on(`menu:${id}`, fn),
    on,
    fetch: async (url, options) => {
      const found = await call("fetch", String(url), options);
      return Object.freeze({
        ok: found.status >= 200 && found.status < 300,
        status: found.status,
        text: async () => found.body,
        json: async () => JSON.parse(found.body),
      });
    },
    tabs: some("tabs", ["list", "open", "close", "show", "pin", "sleep", "mute", "group", "ungroup"]),
    spaces: some("spaces", ["list", "create", "change", "show", "moveTabs"]),
    storage: some("storage", ["get", "set", "remove"]),
    db: tables("db"),
    shared: tables("shared"),
    user: () => call("user"),
    files: some("files",
      ["read", "write", "list", "remove", "table", "writeTable", "pdf", "open", "pick"]),
    print: (doc) => call("print", doc),
    remind: (id, o) => call("remind", String(id), { ...o, at: time(o.at) }),
    unremind: (id) => call("unremind", String(id)),
    reminders: () => call("reminders"),
    page: some("page", ["read"]),
    ai: (text, o) => call("ai", text, o),
    publish: (name, value) => call("publish", name, value),
    subscribe: (name, fn) => on(`news:${name}`, fn),
  });

  return {
    watch,
    fire: (id) => {
      const t = timers.get(id);
      if (!t) return;
      if (t.every === null) timers.delete(id);
      else timer(id, t.every);
      launch(t.fn, ...t.args);
    },
    answer: (id, value, error) => {
      const w = waiting.get(id);
      waiting.delete(id);
      if (!w) return;
      if (error === null) return w[0](value);
      log(error);
      w[1](new Error(error));
    },
    event: (name, value) => { for (const fn of [...(listeners.get(name) || [])]) launch(fn, value); },
  };
})
