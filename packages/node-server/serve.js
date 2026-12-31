#!/usr/bin/env node
/**
 * Lanceur Node pour une application TanStack Start.
 *
 * `vite build` produit un gestionnaire au standard fetch (dist/server/server.js
 * exporte { fetch }), pas un serveur qui écoute. Ce fichier fait les deux
 * choses qui manquent : servir les fichiers statiques de dist/client, et
 * passer tout le reste au gestionnaire.
 *
 * Usage : node serve.js [racine de build] [port]
 */

import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Readable } from "node:stream";
import { errorPage } from "./error-page.js";

const root = resolve(process.argv[2] ?? "dist");
const port = Number(process.argv[3] ?? process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

const clientDir = join(root, "client");
const handlerPath = join(root, "server", "server.js");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

const entry = await import(pathToFileURL(handlerPath).href);
const handler = entry.default?.fetch;

if (typeof handler !== "function") {
  console.error(`Aucun gestionnaire fetch exporté par ${handlerPath}`);
  process.exit(1);
}

/** Empêche de sortir de dist/client par ../ dans l'URL. */
function safeStaticPath(pathname) {
  const decoded = decodeURIComponent(pathname);
  const target = resolve(join(clientDir, decoded));
  if (target !== clientDir && !target.startsWith(clientDir + sep)) return null;
  return target;
}

async function tryStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;

  const target = safeStaticPath(pathname);
  if (!target) return false;

  let info;
  try {
    info = await stat(target);
  } catch {
    return false;
  }
  if (!info.isFile()) return false;

  // les fichiers d'assets portent une empreinte dans leur nom : cache long
  const immutable = pathname.startsWith("/assets/");
  res.writeHead(200, {
    "content-type": MIME[extname(target).toLowerCase()] ?? "application/octet-stream",
    "content-length": info.size,
    "cache-control": immutable
      ? "public, max-age=31536000, immutable"
      : "public, max-age=0, must-revalidate",
  });
  if (req.method === "HEAD") {
    res.end();
    return true;
  }
  createReadStream(target).pipe(res);
  return true;
}

function toRequest(req) {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const item of value) headers.append(key, item);
    else headers.set(key, value);
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  return new Request(url, {
    method: req.method,
    headers,
    body: hasBody ? Readable.toWeb(req) : undefined,
    duplex: hasBody ? "half" : undefined,
  });
}

const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;

    if (pathname === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      res.end("ok");
      return;
    }

    if (await tryStatic(req, res, pathname)) return;

    const response = await handler(toRequest(req));
    const headers = {};
    for (const [key, value] of response.headers) headers[key] = value;
    // Chaque cookie a sa ligne : la boucle ne garderait que le dernier.
    const cookies = response.headers.getSetCookie();
    if (cookies.length > 0) headers["set-cookie"] = cookies;
    res.writeHead(response.status, headers);

    if (!response.body) {
      res.end();
      return;
    }
    Readable.fromWeb(response.body).pipe(res);
  } catch (error) {
    console.error(error);
    if (res.headersSent) return res.end();
    // Une adresse mal écrite (« /%zz ») n'est pas une panne.
    const code = error instanceof URIError ? 400 : 500;
    res.writeHead(code, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(errorPage(code));
  }
});

server.listen(port, host, () => {
  console.log(`Serveur prêt sur http://${host}:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
