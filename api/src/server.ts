import { createServer, type Server } from "node:http";
import { Accounts } from "./accounts.ts";
import { browserRoutes } from "./browser.ts";
import { json, Refusal, send, type Route } from "./http.ts";
import { Shop } from "./shop.ts";
import { openStore } from "./store.ts";
import { SyncStore } from "./sync.ts";

export type Options = {
  data: string;
  shop: string;
  /** Derrière Traefik, qui donne la vraie adresse du visiteur. */
  proxied: boolean;
};

export function serve(options: Options): Server {
  const store = openStore(options.data);
  const groups: [string, Route[]][] = [
    ["/api/browser", browserRoutes(new Accounts(store), new SyncStore(store), new Shop(options.shop))],
  ];
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname === "/healthz") return send(res, { body: "ok" });
      const real = options.proxied ? req.headers["x-real-ip"] : undefined;
      const ip = (typeof real === "string" && real) || req.socket.remoteAddress || "";
      let known = false;
      for (const [prefix, routes] of groups) {
        if (!url.pathname.startsWith(`${prefix}/`)) continue;
        for (const [method, path, run] of routes) {
          const found = path.exec(url.pathname.slice(prefix.length));
          if (!found) continue;
          known = true;
          if (method === req.method) return send(res, await run({ req, url, ip, parts: found.slice(1) }));
        }
      }
      throw known ? new Refusal(405, "Cette méthode n'existe pas ici.") : new Refusal(404, "Il n'y a rien ici.");
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(error);
      const [status, message] = error instanceof Refusal ? [error.status, error.message] : [500, "Panne de notre côté. Réessaie."];
      if (!res.headersSent) send(res, json({ error: message, message }, status));
      else res.end();
    }
  });
  server.requestTimeout = 30_000;
  server.on("close", () => store.db.close());
  return server;
}
