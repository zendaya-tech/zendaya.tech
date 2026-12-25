// Dessine sur le téléphone ce que `kora.ui` décrit (src/addons/ui.rs dans
// Kora). Ce qui vient d'une application n'est jamais lu comme du HTML.

const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"];
const SVG = "http://www.w3.org/2000/svg";
const DRAWN = new Set(["svg", "circle"]);

// --- Un petit arbre qu'on compare au précédent : un champ garde son curseur ---

const real = (children) => children.flat(9).filter((c) => c !== null && c !== undefined && c !== false && c !== "");
export const h = (tag, props, ...children) => ({ tag, props: props ?? {}, children: real(children) });

function make(node) {
  if (typeof node !== "object") return document.createTextNode(String(node));
  const made = DRAWN.has(node.tag) ? document.createElementNS(SVG, node.tag) : document.createElement(node.tag);
  dress(made, node);
  return made;
}
function dress(at, node) {
  const [old, now] = [at.worn ?? {}, node.props];
  for (const name of new Set([...Object.keys(old), ...Object.keys(now)])) {
    const value = now[name];
    if (name === "key" || (old[name] === value && name !== "value")) continue;
    if (name === "style") { at.removeAttribute("style"); for (const [k, v] of Object.entries(value ?? {})) if (v !== undefined) at.style.setProperty(k, v); }
    else if (name === "value" && node.tag !== "option") { if (value !== undefined && at.value !== value) at.value = value; }
    else if (name === "checked" || name.startsWith("on")) at[name] = value ?? null;
    else if (value === undefined || value === null || value === false) at.removeAttribute(name);
    else at.setAttribute(name, value === true ? "" : String(value));
  }
  at.worn = now;
  at.keyed = now.key;
  fill(at, node.children);
  // Ses options n'existaient pas encore.
  if (node.tag === "select" && at.value !== now.value) at.value = now.value;
}
/** Met ces enfants à la place de ceux d'avant. */
export function fill(at, children) {
  const old = [...at.childNodes], keyed = new Map(old.filter((o) => o.keyed !== undefined).map((o) => [o.keyed, o]));
  const free = old.filter((o) => o.keyed === undefined);
  const used = new Set();
  const nodes = real(children).map((child) => {
    const text = typeof child !== "object", key = text ? undefined : child.props.key;
    const same = (o) => o && !used.has(o) && (text ? o.nodeType === 3 : o.nodeType === 1 && o.localName === child.tag);
    const found = key !== undefined ? keyed.get(key) : free.find(same);
    if (!same(found)) return make(child);
    used.add(found);
    if (!text) dress(found, child);
    else if (found.data !== String(child)) found.data = String(child);
    return found;
  });
  for (const o of old) if (!used.has(o)) o.remove();
  nodes.forEach((node, ix) => { if (at.childNodes[ix] !== node) at.insertBefore(node, at.childNodes[ix] ?? null); });
}

// --- Les valeurs des champs ---

const isField = (node) => ["input", "select", "tabs", "switch", "scan"].includes(node.type);
const given = (node) => {
  if (node.type === "switch") return !!node.value;
  if (node.type === "scan") return "";
  const value = node.value === undefined || node.value === null ? "" : String(node.value);
  return node.type === "tabs" && !value ? node.options?.[0]?.id ?? "" : value;
};
const number = (text) => {
  const net = String(text).replace(/\s/g, "").replace(",", ".");
  return net !== "" && Number.isFinite(Number(net)) ? Number(net) : null;
};
const walk = (node, each) => { each(node); for (const child of node.children ?? []) walk(child, each); };

/** Une page : son arbre, ce qu'on y a saisi, et où la carte est posée. */
export class Surface {
  constructor() { this.tree = null; this.fields = new Map(); this.maps = new Map(); }
  show(tree) {
    const fields = new Map();
    walk(tree, (node) => {
      if (!isField(node)) return;
      const [old, now] = [this.fields.get(node.id), given(node)];
      fields.set(node.id, old && old.type === node.type && old.given === now ? { ...old, node } : { type: node.type, given: now, value: now, node });
    });
    [this.tree, this.fields] = [tree, fields];
  }
  fill(values) {
    for (const [id, value] of Object.entries(values)) {
      const field = this.fields.get(id);
      if (!field) throw new Error(`Le champ « ${id} » n'existe pas`);
      field.value = field.type === "switch" ? !!value : value === null ? "" : String(value);
    }
  }
  value(id) { const { node, value } = this.fields.get(id); return node.number ? number(value) : value; }
  form() { return Object.fromEntries([...this.fields.keys()].map((id) => [id, this.value(id)])); }
}

const LETTERS = ["L", "M", "M", "J", "V", "S", "D"];
const deux = (n) => String(n).padStart(2, "0");
const figure = (n, unit) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n)}${unit ? `\u00a0${unit}` : ""}`;

/** `act(handler, args)`, `again()` redessine, `files` les images, `scan(done)` la caméra. */
export function draw(surface, { act, again, files, scan }) {
  const run = (handler, ...args) => { if (handler !== undefined) act(handler, [...args, surface.form()]); };
  const size = (n, most = 4000) => (typeof n === "number" ? `${Math.min(Math.max(n, 0), most)}px` : undefined);
  const style = (node, more) => ({
    ...more, "max-width": size(node.width), height: size(node.height), gap: size(node.gap), padding: size(node.padding),
    "border-radius": size(node.radius), color: node.color, "background-color": node.background, flex: node.grow ? "1 1 160px" : undefined,
    "justify-content": { between: "space-between", center: "center", end: "flex-end" }[node.align],
  });
  const write = (id, value, handler) => { surface.fields.get(id).value = value; run(handler, surface.value(id)); };
  const labelled = (node, control) => h("label", { key: `f:${node.id}`, class: "field", style: style(node) }, node.label && h("span", {}, node.label), control);
  const inside = (node) => (node.children ?? []).map(one);

  const kinds = {
    column: (n) => h("div", { class: "column", style: style(n) }, inside(n)),
    row: (n) => h("div", { class: "row", style: style(n) }, inside(n)),
    grid: (n) => h("div", { class: "grid", style: style(n) }, inside(n)),
    card: (n) => h("section", { class: "card", style: style(n) }, n.title && h("h2", {}, n.title), inside(n)),
    dialog: (n) => h("div", { class: "veil", onclick: (e) => { if (e.target === e.currentTarget) run(n.onClose); } },
      h("section", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": n.title || "Fenêtre" },
        h("div", { class: "row between" }, h("h2", {}, n.title || ""), h("button", { class: "round", "aria-label": "Fermer", onclick: () => run(n.onClose) }, "×")), inside(n))),
    title: (n) => h("h1", { style: style(n) }, n.text),
    text: (n) => h("p", { class: n.muted ? "muted" : "", style: style(n, { "font-size": size(n.size, 72), "font-weight": n.bold ? "600" : undefined }) }, n.text),
    badge: (n) => h("span", { class: "badge", style: style(n) }, n.text),
    image: (n) => h("img", { src: files[n.file], alt: "", style: style(n) }),
    divider: () => h("hr"),
    space: () => h("div", { class: "space" }),
    stat: (n) => h("div", { class: "card stat", style: style(n) }, h("span", { class: "muted" }, n.label), h("strong", {}, n.value), n.detail && h("span", { class: "muted" }, n.detail)),
    button: (n) => h("button", { class: n.tone ?? "plain", disabled: !!n.disabled, style: style(n), onclick: () => run(n.onClick) },
      n.icon && files[n.icon] && h("img", { src: files[n.icon], alt: "" }), n.text),
    input: (n) => {
      const props = {
        id: `f-${n.id}`, placeholder: n.placeholder, value: surface.fields.get(n.id).value,
        oninput: (e) => write(n.id, e.target.value, n.onChange),
      };
      if (n.lines > 1) return labelled(n, h("textarea", { ...props, rows: Math.min(n.lines, 16) }));
      return labelled(n, h("input", {
        ...props, type: n.password ? "password" : "text", inputmode: n.number ? "decimal" : undefined, autocomplete: "off",
        enterkeyhint: n.onEnter === undefined ? undefined : "done",
        onkeydown: (e) => { if (e.key === "Enter" && !e.isComposing) run(n.onEnter, surface.value(n.id)); },
      }));
    },
    select: (n) => {
      const { value } = surface.fields.get(n.id);
      return labelled(n, h("select", { value, onchange: (e) => write(n.id, e.target.value, n.onChange) },
        !n.options.some((o) => o.id === value) && h("option", { value }, value || "Choisir"),
        n.options.map((o) => h("option", { key: o.id, value: o.id }, o.text))));
    },
    tabs: (n) => h("div", { class: "tabs", role: "tablist", style: style(n) }, n.options.map((o) => h("button", {
      key: o.id, role: "tab", "aria-selected": String(surface.fields.get(n.id).value === o.id),
      onclick: () => { write(n.id, o.id, n.onChange); again(); },
    }, o.text))),
    switch: (n) => h("label", { key: `f:${n.id}`, class: "switch", style: style(n) },
      h("input", { type: "checkbox", checked: surface.fields.get(n.id).value, onchange: (e) => write(n.id, e.target.checked, n.onChange) }), n.label),
    scan: (n) => {
      const read = (code) => {
        code = code.trim();
        surface.fields.get(n.id).value = "";
        again();
        if (code) run(n.onScan, code);
      };
      return h("div", { key: `f:${n.id}`, class: "row scan", style: style(n) },
        h("label", { class: "field grow" }, n.label && h("span", {}, n.label), h("input", {
          type: "text", placeholder: n.placeholder, autocomplete: "off", enterkeyhint: "done", value: surface.fields.get(n.id).value,
          oninput: (e) => { surface.fields.get(n.id).value = e.target.value; },
          onkeydown: (e) => { if (e.key === "Enter") read(e.target.value); },
        })),
        "BarcodeDetector" in globalThis && h("button", { onclick: () => scan(read) }, "Scanner"));
    },
    table: (n) => (n.rows.length === 0 ? h("p", { class: "muted" }, n.empty || "Rien") : h("div", { class: "scroll", style: style(n) }, h("table", {},
      h("thead", {}, h("tr", {}, n.columns.map((c) => h("th", {}, c)), n.actions?.length > 0 && h("th", {}))),
      h("tbody", {}, n.rows.map((row, ix) => h("tr", { key: String(row.id ?? ix), class: n.onClick === undefined ? "" : "click", onclick: () => run(n.onClick, String(row.id ?? "")) },
        row.cells.map((c) => h("td", { class: String(c ?? "").length < 14 ? "short" : "" }, c ?? "")),
        n.actions?.length > 0 && h("td", { class: "acts" }, n.actions.map((a) => h("button", { onclick: (e) => { e.stopPropagation(); run(n.onAction, a.id, String(row.id ?? "")); } }, a.text))))))))),
    chart: (n) => h("div", { class: "chart", style: style(n) }, n.form === "parts" ? parts(n) : bars(n)),
    progress: (n) => h("div", { class: "column tight", style: style(n) }, n.label && h("span", { class: "muted" }, n.label), h("progress", { value: String(n.value), max: String(n.max || 1) })),
    calendar, board, map,
  };
  const one = (node) => {
    if (!Object.hasOwn(kinds, node.type)) throw new Error(`Page mal décrite : « ${node.type} » n'existe pas`);
    return kinds[node.type](node);
  };

  // Couché : les noms se lisent en entier sur un écran étroit.
  function bars(n) {
    const most = Math.max(...n.data.map((d) => d.value), 0) || 1;
    return n.data.map((d) => h("div", { class: "bar" }, h("span", {}, d.label),
      h("i", {}, h("b", { style: { width: `${(d.value / most) * 100}%`, "background-color": d.color ?? SERIES[0] } })), h("span", { class: "muted" }, figure(d.value, n.unit))));
  }
  function parts(n) {
    let data = n.data.filter((d) => d.value > 0).map((d, ix) => ({ ...d, ix }));
    if (data.length > SERIES.length) {
      const big = new Set([...data].sort((a, b) => b.value - a.value).slice(0, SERIES.length - 1));
      const rest = data.filter((d) => !big.has(d)).reduce((sum, d) => sum + d.value, 0);
      data = [...data.filter((d) => big.has(d)), { label: "Autres", value: rest }];
    }
    const all = data.reduce((sum, d) => sum + d.value, 0) || 1, around = 2 * Math.PI * 40;
    let from = 0;
    const colors = data.map((d, ix) => d.color ?? SERIES[ix % SERIES.length]);
    const rings = data.map((d, ix) => {
      const long = (d.value / all) * around;
      const ring = h("circle", { cx: "50", cy: "50", r: "40", fill: "none", "stroke-width": "16", "stroke-dasharray": `${Math.max(long - 1.5, 0.5)} ${around}`, "stroke-dashoffset": String(-from), style: { stroke: colors[ix] } });
      from += long;
      return ring;
    });
    return h("div", { class: "row" }, h("svg", { viewBox: "0 0 100 100", class: "ring", "aria-hidden": "true" }, rings),
      h("div", { class: "column tight grow" }, data.map((d, ix) => h("div", { class: "row key" }, h("i", { style: { "background-color": colors[ix] } }), h("span", { class: "grow" }, d.label), h("span", { class: "muted" }, figure(d.value, n.unit))))));
  }

  function calendar(n) {
    const [year, month] = n.month.split("-").map(Number);
    const go = (step) => { const d = new Date(year, month - 1 + step, 1); run(n.onMonth, `${d.getFullYear()}-${deux(d.getMonth() + 1)}`); };
    const before = (new Date(year, month - 1, 1).getDay() + 6) % 7, days = new Date(year, month, 0).getDate(), now = new Date();
    const name = (day) => `${n.month}-${deux(day)}`, today = `${now.getFullYear()}-${deux(now.getMonth() + 1)}-${deux(now.getDate())}`;
    const marks = n.marks ?? [], here = marks.filter((m) => m.day.startsWith(n.month)).sort((a, b) => (a.day < b.day ? -1 : 1));
    const title = new Date(year, month - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    return h("div", { class: "column", style: style(n) },
      h("div", { class: "row between" }, h("button", { class: "round", "aria-label": "Mois d'avant", onclick: () => go(-1) }, "‹"), h("strong", {}, title), h("button", { class: "round", "aria-label": "Mois d'après", onclick: () => go(1) }, "›")),
      h("div", { class: "days" }, LETTERS.map((l) => h("span", { class: "muted" }, l)), Array.from({ length: before }, () => h("span")),
        Array.from({ length: days }, (_, ix) => {
          const day = name(ix + 1), found = marks.filter((m) => m.day === day);
          return h("button", { class: `day${day === today ? " today" : ""}`, "aria-pressed": String(day === n.value), "aria-label": [day, ...found.map((m) => m.text)].join(", "), onclick: () => run(n.onPick, day) },
            String(ix + 1), h("span", { class: "dots" }, found.slice(0, 3).map((m) => h("i", { style: { "background-color": m.color } }))));
        })),
      here.map((m) => h("div", { class: "row key" }, h("i", { style: { "background-color": m.color } }), h("span", { class: "muted" }, `${m.day.slice(8)}/${m.day.slice(5, 7)}`), h("span", { class: "grow" }, m.text))));
  }

  // Au doigt, on défile : une carte se déplace donc par son menu.
  function board(n) {
    return h("div", { class: "board", style: style(n) }, n.columns.map((pile) => h("section", { key: pile.id, class: "pile" },
      h("h3", {}, `${pile.text} · ${pile.cards.length}`), pile.cards.map((c) => h("div", { key: c.id, class: "card", style: { "border-left-color": c.color } },
        h("button", { class: "bare", onclick: () => run(n.onClick, c.id) }, h("strong", {}, c.text), c.detail && h("span", { class: "muted" }, c.detail)),
        n.onMove !== undefined && h("select", { "aria-label": `Déplacer ${c.text}`, value: pile.id, onchange: (e) => { const to = e.target.value; e.target.value = pile.id; run(n.onMove, c.id, to); } },
          n.columns.map((p) => h("option", { key: p.id, value: p.id }, p.text))))))));
  }

  function map(n) {
    const [wide, tall, tile] = [Math.min(innerWidth - 32, 680), n.height ?? 300, 256];
    const place = (lat, lon, zoom) => {
      const all = tile * 2 ** zoom, s = Math.sin((lat * Math.PI) / 180);
      return [((lon + 180) / 360) * all, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * all];
    };
    const name = n.id || "map";
    if (!surface.maps.has(name)) {
      const lats = n.points.map((p) => p.lat), lons = n.points.map((p) => p.lon), middle = (l, or) => (l.length ? (Math.min(...l) + Math.max(...l)) / 2 : or);
      let zoom = n.zoom ?? 15;
      const fits = () => { const all = n.points.map((p) => place(p.lat, p.lon, zoom)); const span = (ix) => Math.max(...all.map((p) => p[ix])) - Math.min(...all.map((p) => p[ix])); return span(0) < wide - 60 && span(1) < tall - 60; };
      if (n.zoom === undefined) while (zoom > 1 && n.points.length > 1 && !fits()) zoom -= 1;
      const [x, y] = place(n.lat ?? middle(lats, 0.39), n.lon ?? middle(lons, 9.45), zoom);
      surface.maps.set(name, { x, y, zoom });
    }
    const at = surface.maps.get(name), [left, top] = [at.x - wide / 2, at.y - tall / 2], count = 2 ** at.zoom;
    const tiles = [];
    for (let x = Math.floor(left / tile); x * tile < left + wide; x++)
      for (let y = Math.max(0, Math.floor(top / tile)); y < count && y * tile < top + tall; y++)
        tiles.push(h("img", { key: `${at.zoom}/${x}/${y}`, alt: "", draggable: "false", src: `https://tile.openstreetmap.org/${at.zoom}/${((x % count) + count) % count}/${y}.png`, style: { left: `${x * tile - left}px`, top: `${y * tile - top}px` } }));
    const zoom = (step) => { const to = Math.min(19, Math.max(1, at.zoom + step)), by = 2 ** (to - at.zoom); Object.assign(at, { x: at.x * by, y: at.y * by, zoom: to }); again(); };
    return h("div", { class: "map", style: { height: `${tall}px`, width: `${wide}px` },
      onpointerdown: (e) => { if (!e.target.closest("button, a")) { at.from = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); } },
      onpointermove: (e) => { if (!at.from) return; at.x -= e.clientX - at.from[0]; at.y -= e.clientY - at.from[1]; at.from = [e.clientX, e.clientY]; again(); },
      onpointerup: () => { at.from = null; }, onpointercancel: () => { at.from = null; },
    }, tiles, n.points.map((p) => {
      const [x, y] = place(p.lat, p.lon, at.zoom);
      return h("button", { key: `p:${p.id}`, class: "pin", style: { left: `${x - left}px`, top: `${y - top}px`, "background-color": p.color }, onclick: () => run(n.onClick, p.id) }, p.text || "•");
    }), h("div", { class: "zoom" }, h("button", { class: "round", "aria-label": "Plus près", onclick: () => zoom(1) }, "+"), h("button", { class: "round", "aria-label": "Plus loin", onclick: () => zoom(-1) }, "−")),
    h("a", { class: "credit", href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noreferrer" }, "© OpenStreetMap"));
  }
  return one(surface.tree);
}
