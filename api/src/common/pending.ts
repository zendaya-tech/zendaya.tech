import { token } from "./crypto.js";

/** Une étape en attente, en mémoire et pour quelques minutes : un redémarrage la fait recommencer. */
export class Pending<T> {
  private readonly all = new Map<string, { value: T; until: number }>();
  constructor(private readonly lasts = 10 * 60_000) {}

  put(value: T, key = token()): string {
    const now = Date.now();
    if (this.all.size > 5_000) for (const [old, { until }] of this.all) if (until < now) this.all.delete(old);
    this.all.set(key, { value, until: now + this.lasts });
    return key;
  }

  get(key: string): T | null {
    const found = this.all.get(key);
    return found && found.until > Date.now() ? found.value : null;
  }

  /** Une étape ne se franchit qu'une fois. */
  take(key: string): T | null {
    const value = this.get(key);
    this.all.delete(key);
    return value;
  }
}
