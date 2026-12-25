// La même base que dans Kora (src/addons/base.rs), en mémoire. Ses lignes
// voyagent par le même chemin, vers le compte Zendaya.

export const plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const LETTERS = "abcdefghijkmnpqrstuvwxyz23456789";
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => LETTERS[b % 32]).join("");
const isName = (text) => typeof text === "string" && text !== "" && [...text].length <= 60 && !/["\\:.[\x00-\x1f]/.test(text);
const name = (text, what) => { if (!isName(text)) throw new Error(`« ${text} » n'est pas un nom de ${what}`); return text; };

const rank = (value) => (value === null || value === undefined ? 0 : typeof value === "string" ? 2 : 1);
const order = (a, b) => {
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (typeof a === "string") { const [x, y] = [a.toLowerCase(), b.toLowerCase()]; return x < y ? -1 : x > y ? 1 : 0; }
  return a === b || a === null || a === undefined ? 0 : Number(a) - Number(b);
};
const same = (a, b) => rank(a) === rank(b) && (typeof a === "string" ? a === b : Number(a) === Number(b));
const TESTS = {
  min: (a, b) => rank(a) === rank(b) && a >= b, max: (a, b) => rank(a) === rank(b) && a <= b,
  above: (a, b) => rank(a) === rank(b) && a > b, below: (a, b) => rank(a) === rank(b) && a < b,
  not: (a, b) => !(rank(a) === 0 && rank(b) === 0) && !same(a, b),
  starts: (a, b) => typeof a === "string" && a.startsWith(b),
};
const holds = (value, wanted) => {
  if (wanted === null) return value === null || value === undefined;
  if (Array.isArray(wanted)) return wanted.some((one) => one !== null && same(value, one));
  if (typeof wanted === "object") return Object.entries(wanted).every(([test, given]) => {
    if (!Object.hasOwn(TESTS, test)) throw new Error(`« ${test} » : utilise min, max, above, below, not ou starts`);
    return TESTS[test](value, given);
  });
  return same(value, wanted);
};

export class Base {
  /** `kept` : ce qu'on avait gardé. `save` : appelé après chaque changement. */
  constructor(kept, save) {
    this.rows = new Map((kept?.rows ?? []).map((row) => [this.key(row.scope, row.kind, row.id), row]));
    this.marks = kept?.marks ?? {};
    this.save = save ?? (() => {});
  }
  key(scope, kind, id) { return `${scope}\n${kind}\n${id}`; }
  dump() { return { rows: [...this.rows.values()], marks: this.marks }; }

  told(row) { return { ...row.value, id: row.id, made: row.made, ...(row.by ? { by: row.by } : {}) }; }
  own(value) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Une ligne est un objet");
    const { id: _, made: __, by: ___, ...row } = value;
    for (const key of Object.keys(row)) name(key, "champ");
    return row;
  }
  keep(scope, kind, id, made, value) {
    const old = this.rows.get(this.key(scope, kind, id));
    const changed = Math.max(Date.now(), (old?.changed ?? 0) + 1);
    this.rows.set(this.key(scope, kind, id), { scope, kind, id, made: old?.made ?? made, changed, value, by: old?.by, sent: false });
    this.save();
  }
  row(scope, kind, id) {
    const row = this.rows.get(this.key(scope, kind, String(id)));
    return row && row.value !== null ? row : null;
  }

  find(scope, kind, wanted) {
    const { where = {}, search = "", sort = "", limit = 1000, offset = 0, ...other } = wanted ?? {};
    if (Object.keys(other).length) throw new Error(`Recherche : « ${Object.keys(other)[0]} » n'existe pas`);
    const words = plain(search).split(/\s+/).filter(Boolean);
    const sorts = sort.split(",").map((one) => one.trim()).filter(Boolean)
      .map((one) => (one.startsWith("-") ? [name(one.slice(1), "champ"), -1] : [name(one, "champ"), 1]));
    const found = [];
    for (const row of this.rows.values()) {
      if (row.scope !== scope || row.kind !== kind || row.value === null) continue;
      const told = this.told(row);
      if (!Object.entries(where).every(([field, test]) => holds(told[name(field, "champ")], test))) continue;
      if (words.length) {
        const all = Object.entries(told).filter(([key]) => key !== "id" && key !== "made")
          .map(([, value]) => (typeof value === "string" ? plain(value) : typeof value === "number" ? String(value) : "")).join("\n");
        if (!words.every((word) => all.includes(word))) continue;
      }
      found.push(told);
    }
    found.sort((a, b) => {
      for (const [field, way] of sorts) { const by = order(a[field], b[field]) * way; if (by) return by; }
      return a.made - b.made || (a.id < b.id ? -1 : 1);
    });
    return found.slice(offset, offset + Math.min(limit, 5000));
  }

  /** `add`, `find`… comme `kora.db` les demande. */
  call(scope, method, [kind, ...args]) {
    name(kind, "table");
    const all = (wanted) => this.find(scope, kind, { ...wanted, limit: Infinity, offset: 0 });
    switch (method) {
      case "add": {
        const list = Array.isArray(args[0]) ? args[0] : [args[0]];
        let made = Date.now();
        for (const row of this.rows.values()) if (row.scope === scope && row.kind === kind) made = Math.max(made, row.made + 1);
        const rows = list.map((value) => {
          const id = newId();
          this.keep(scope, kind, id, made++, this.own(value));
          return this.told(this.row(scope, kind, id));
        });
        return Array.isArray(args[0]) ? rows : rows[0];
      }
      case "get": { const row = this.row(scope, kind, args[0]); return row && this.told(row); }
      case "change": {
        const row = this.row(scope, kind, args[0]);
        if (!row) throw new Error(`Rien avec le numéro ${args[0]}`);
        const value = { ...row.value, ...this.own(args[1]) };
        for (const key of Object.keys(value)) if (value[key] === null) delete value[key];
        this.keep(scope, kind, row.id, row.made, value);
        return this.told(this.row(scope, kind, row.id));
      }
      case "remove": {
        const row = this.row(scope, kind, args[0]);
        if (row) this.keep(scope, kind, row.id, row.made, null);
        return !!row;
      }
      case "find": return this.find(scope, kind, args[0]);
      case "count": return all(args[0]).length;
      case "sum": return all(args[1]).reduce((sum, row) => sum + (typeof row[name(args[0], "champ")] === "number" ? row[args[0]] : 0), 0);
      case "group": {
        const { by, sum, part, ...wanted } = args[0] ?? {};
        name(by, "champ");
        const groups = new Map();
        for (const row of all(wanted)) {
          const key = part && typeof row[by] === "string" ? row[by].slice(0, part) : row[by] ?? null;
          if (!groups.has(key)) groups.set(key, { key, count: 0, sum: 0 });
          const group = groups.get(key);
          group.count += 1;
          if (sum && typeof row[sum] === "number") group.sum += row[sum];
        }
        return [...groups.values()];
      }
    }
    throw new Error(`kora.db.${method} n'existe pas`);
  }

  // `kora.storage`, les fichiers et les rappels.
  kept(kind, id) { return this.row(0, kind, id)?.value.v ?? null; }
  put(kind, id, value) { if (value !== null || this.row(0, kind, id)) this.keep(0, kind, id, Date.now(), value === null ? null : { v: value }); }

  waiting(scope) {
    const rows = [];
    let size = 0;
    for (const row of this.rows.values()) {
      if (row.scope !== scope || row.sent) continue;
      size += JSON.stringify(row.value).length;
      if (rows.length === 300 || (size > 2_000_000 && rows.length)) break;
      rows.push({ kind: row.kind, id: row.id, made: row.made, changed: row.changed, value: row.value });
    }
    return rows;
  }
  /** Rend les tables où quelque chose a changé ici. */
  passed(scope, sent, refused, rows) {
    for (const { kind, id, changed } of sent) {
      const row = this.rows.get(this.key(scope, kind, id));
      if (row?.changed === changed) row.sent = true;
    }
    const news = new Set();
    for (const { kind, id } of refused) if (this.rows.delete(this.key(scope, kind, id))) news.add(kind);
    const mine = new Set(sent.map((row) => `${row.kind}\n${row.id}\n${row.changed}`));
    for (const row of rows) {
      const old = this.rows.get(this.key(scope, row.kind, row.id));
      if (old && !old.sent && old.changed >= row.changed) continue;
      this.rows.set(this.key(scope, row.kind, row.id), { ...row, scope, sent: true });
      if (!mine.has(`${row.kind}\n${row.id}\n${row.changed}`)) news.add(row.kind);
    }
    this.save();
    return [...news];
  }
  forget(scope) {
    for (const [key, row] of this.rows) if (row.scope === scope) this.rows.delete(key);
    this.save();
  }
}
