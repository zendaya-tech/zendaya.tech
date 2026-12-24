/** Le strict nécessaire pour répondre en HTTP, sans dépendance. */

import type { IncomingMessage, ServerResponse } from "node:http";

/** Une erreur que l'appelant peut lire. */
export class Refusal extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type Reply = {
  status?: number;
  headers?: Record<string, string>;
  body?: string | Buffer;
};

export type Call = {
  req: IncomingMessage;
  url: URL;
  ip: string;
  /** Les morceaux de l'adresse capturés par la route. */
  parts: string[];
};

export type Route = [method: string, path: RegExp, run: (call: Call) => Promise<Reply> | Reply];

export const json = (value: unknown, status = 200): Reply => ({
  status,
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify(value),
});

export async function readBody(req: IncomingMessage, max: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > max) throw new Refusal(413, "C'est trop gros.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function readJson(req: IncomingMessage, max = 20_000): Promise<Record<string, unknown>> {
  if (!req.headers["content-type"]?.startsWith("application/json"))
    throw new Refusal(415, "Envoie du JSON.");
  let value: unknown;
  try {
    value = JSON.parse(await readBody(req, max));
  } catch (error) {
    if (error instanceof Refusal) throw error;
    throw new Refusal(400, "Ce JSON est illisible.");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Refusal(400, "Un objet JSON est attendu.");
  return value as Record<string, unknown>;
}

export function word(value: unknown, name: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) throw new Refusal(400, `Il manque : ${name}.`);
  if (value.length > max) throw new Refusal(400, `${name} : trop long.`);
  return value.trim();
}

export function send(res: ServerResponse, reply: Reply) {
  res.writeHead(reply.status ?? 200, {
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "strict-transport-security": "max-age=31536000",
    ...reply.headers,
  });
  res.end(reply.body);
}

/** Tant d'essais par quart d'heure, en mémoire : un redémarrage remet à zéro. */
export class Limit {
  #tries = new Map<string, { count: number; until: number }>();
  max: number;
  constructor(max: number) {
    this.max = max;
  }
  check(key: string) {
    const now = Date.now();
    if (this.#tries.size > 50_000)
      for (const [old, { until }] of this.#tries) if (until < now) this.#tries.delete(old);
    const known = this.#tries.get(key);
    if (known && known.until > now && known.count >= this.max)
      throw new Refusal(429, "Trop d'essais. Attends un quart d'heure.");
  }
  count(key: string) {
    const now = Date.now();
    const known = this.#tries.get(key);
    if (known && known.until > now) known.count += 1;
    else this.#tries.set(key, { count: 1, until: now + 15 * 60_000 });
  }
  clear(key: string) {
    this.#tries.delete(key);
  }
}
