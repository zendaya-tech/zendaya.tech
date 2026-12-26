import { Refusal } from "./refusal.js";

const QUARTER = 15 * 60_000;

/** Tant d'essais par quart d'heure, en mémoire : un redémarrage remet à zéro. */
export class Limit {
  private readonly tries = new Map<string, { count: number; until: number }>();
  constructor(private readonly max: number) {}

  /** Refuse, ou compte un essai de plus. */
  use(key: string) {
    this.check(key);
    const now = Date.now();
    const known = this.tries.get(key);
    if (known && known.until > now) known.count += 1;
    else this.tries.set(key, { count: 1, until: now + QUARTER });
  }

  check(key: string) {
    const now = Date.now();
    if (this.tries.size > 50_000)
      for (const [old, { until }] of this.tries) if (until < now) this.tries.delete(old);
    const known = this.tries.get(key);
    if (known && known.until > now && known.count >= this.max)
      throw new Refusal(429, "Trop d'essais. Le prochain sera possible dans un quart d'heure.");
  }

  clear(key: string) {
    this.tries.delete(key);
  }
}
