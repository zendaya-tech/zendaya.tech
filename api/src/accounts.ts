/** Les comptes Zendaya et les appareils qui y sont reliés. */

import type { IncomingMessage } from "node:http";
import { challengeOf, checkPassword, hashPassword, print, token } from "./crypto.ts";
import { Limit, Refusal } from "./http.ts";
import type { Store } from "./store.ts";

const HOUR = 3_600_000;
const ACCESS = HOUR;
const REFRESH = 60 * 24 * HOUR;
const CODE = 2 * 60_000;
export const MIN_PASSWORD = 10;

type UserRow = {
  id: number; email: string; name: string; password: string; avatar: string | null; created_at: number;
};
export type Session = { id: number; user_id: number };

export const profile = (user: UserRow) => ({
  name: user.name,
  email: user.email,
  avatar: user.avatar,
  created_at: user.created_at,
});

export class Accounts {
  store: Store;
  #byAddress = new Limit(30);
  #byEmail = new Limit(8);

  constructor(store: Store) {
    this.store = store;
  }

  get #db() {
    return this.store.db;
  }

  user(id: number): UserRow {
    const row = this.#db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!row) throw new Refusal(401, "Ce compte n'existe plus.");
    return row as UserRow;
  }

  static password(value: string) {
    if (value.length < MIN_PASSWORD) throw new Refusal(400, `Le mot de passe : au moins ${MIN_PASSWORD} caractères.`);
    if (value.length > 200) throw new Refusal(400, "Ce mot de passe est trop long.");
    return value;
  }

  async signUp(ip: string, name: string, address: string, password: string): Promise<number> {
    this.#byAddress.check(ip);
    this.#byAddress.count(ip);
    const email = address.trim().toLowerCase();
    if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new Refusal(400, "Cette adresse e-mail n'est pas valable.");
    const hash = await hashPassword(Accounts.password(password));
    try {
      const made = this.#db
        .prepare("INSERT INTO users (email, name, password, created_at) VALUES (?, ?, ?, ?)")
        .run(email, name, hash, Date.now());
      return Number(made.lastInsertRowid);
    } catch (error) {
      if (String(error).includes("UNIQUE")) throw new Refusal(409, "Un compte existe déjà avec cette adresse.");
      throw error;
    }
  }

  async signIn(ip: string, address: string, password: string): Promise<number> {
    const email = address.trim().toLowerCase();
    this.#byAddress.check(ip);
    this.#byEmail.check(email);
    // Compté avant la réponse : des essais lancés ensemble comptent tous.
    this.#byAddress.count(ip);
    this.#byEmail.count(email);
    const row = this.#db.prepare("SELECT * FROM users WHERE email = ?").get(email) as UserRow | undefined;
    if (!(await checkPassword(password.slice(0, 200), row?.password ?? null)))
      throw new Refusal(401, "Adresse ou mot de passe incorrect.");
    this.#byEmail.clear(email);
    return row!.id;
  }

  /** Le code que la page rend à Kora, inutile à qui n'a pas le secret de départ. */
  code(user: number, challenge: string, device: string): string {
    const code = token();
    this.#db.prepare("DELETE FROM codes WHERE until < ?").run(Date.now());
    this.#db.prepare("INSERT INTO codes VALUES (?, ?, ?, ?, ?)")
      .run(print(code), user, challenge, device, Date.now() + CODE);
    return code;
  }

  /**
   * Ouvre une session et rend ses jetons. Kora y arrive par un code (PKCE),
   * le tableau de bord directement : une seule façon de créer une session.
   */
  open(user: number, device: string) {
    const [access, refresh, now] = [token(), token(), Date.now()];
    this.#db
      .prepare(`INSERT INTO sessions (user_id, device, created_at, seen_at, access, access_until,
        refresh, refresh_until, confirmed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`)
      .run(user, device, now, now, print(access), now + ACCESS, print(refresh), now + REFRESH);
    return { access, refresh, expires_in: ACCESS / 1000, account: profile(this.user(user)) };
  }

  exchange(code: string, verifier: string) {
    const row = this.#db.prepare("DELETE FROM codes WHERE code = ? RETURNING *").get(print(code)) as
      | { user_id: number; challenge: string; device: string; until: number }
      | undefined;
    if (!row || row.until < Date.now() || row.challenge !== challengeOf(verifier))
      throw new Refusal(400, "Cette connexion a expiré. Recommence.");
    return this.open(row.user_id, row.device);
  }

  refresh(given: string) {
    const [now, hash] = [Date.now(), print(given)];
    const row = this.#db.prepare("SELECT * FROM sessions WHERE refresh = ? OR old_refresh = ?").get(hash, hash) as
      | { id: number; user_id: number; refresh: string; refresh_until: number; confirmed: number }
      | undefined;
    const gone = new Refusal(401, "Reconnecte-toi à ton compte Zendaya.");
    if (!row || row.refresh_until < now) throw gone;
    // La réponse s'est peut-être perdue : l'ancien jeton sert tant que le
    // nouveau n'a pas servi. Après, s'il revient, c'est qu'on l'a copié.
    if (row.refresh !== hash && row.confirmed) {
      this.#db.prepare("DELETE FROM sessions WHERE id = ?").run(row.id);
      throw gone;
    }
    const [access, refresh] = [token(), token()];
    this.#db
      .prepare(`UPDATE sessions SET access = ?, access_until = ?, refresh = ?, refresh_until = ?,
        old_refresh = ?, confirmed = 0, seen_at = ? WHERE id = ?`)
      .run(print(access), now + ACCESS, print(refresh), now + REFRESH, hash, now, row.id);
    return { access, refresh, expires_in: ACCESS / 1000, account: profile(this.user(row.user_id)) };
  }

  /** L'appareil qui appelle. */
  session(req: IncomingMessage): Session {
    const given = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.authorization ?? "")?.[1];
    const row = given
      && this.#db.prepare(`UPDATE sessions SET confirmed = 1, seen_at = ?
        WHERE access = ? AND access_until > ? RETURNING id, user_id`)
        .get(Date.now(), print(given), Date.now());
    if (!row) throw new Refusal(401, "Reconnecte-toi à ton compte Zendaya.");
    return row as Session;
  }

  sessions(current: Session) {
    const rows = this.#db
      .prepare("SELECT id, device, created_at, seen_at FROM sessions WHERE user_id = ? AND refresh_until > ? ORDER BY seen_at DESC")
      .all(current.user_id, Date.now());
    return rows.map((row) => ({ ...row, current: row.id === current.id }));
  }

  leave(user: number, session: number) {
    this.#db.prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?").run(session, user);
  }

  rename(user: number, name: string) {
    this.#db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, user);
    return profile(this.user(user));
  }

  setAvatar(user: number, picture: string | null) {
    this.#db.prepare("UPDATE users SET avatar = ? WHERE id = ?").run(picture, user);
    return profile(this.user(user));
  }

  /** Les autres appareils sont déconnectés : c'est souvent pour cela qu'on en change. */
  async changePassword(current: Session, old: string, wanted: string) {
    const user = this.user(current.user_id);
    this.#byEmail.check(user.email);
    this.#byEmail.count(user.email);
    if (!(await checkPassword(old.slice(0, 200), user.password)))
      throw new Refusal(403, "Ton mot de passe actuel n'est pas le bon.");
    const hash = await hashPassword(Accounts.password(wanted));
    this.#byEmail.clear(user.email);
    this.#db.prepare("UPDATE users SET password = ? WHERE id = ?").run(hash, user.id);
    this.#db.prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").run(user.id, current.id);
  }

  async remove(current: Session, password: string) {
    const user = this.user(current.user_id);
    this.#byEmail.check(user.email);
    this.#byEmail.count(user.email);
    if (!(await checkPassword(password.slice(0, 200), user.password)))
      throw new Refusal(403, "Ce mot de passe n'est pas le bon.");
    this.#db.prepare("DELETE FROM users WHERE id = ?").run(user.id);
  }
}
