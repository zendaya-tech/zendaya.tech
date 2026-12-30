import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

// Le site construit, tel que nginx le sert : une adresse, un dossier, son index.html.
const root = fileURLToPath(new URL("../zendaya/dist/", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".xml": "application/xml", ".svg": "image/svg+xml", ".webp": "image/webp" };

createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://site").pathname));
  if (/healthz$/.test(path)) return response.end("ok");
  for (const file of [path, join(path, "index.html")]) {
    const body = extname(file) ? await readFile(join(root, file)).catch(() => null) : null;
    if (body) return response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
  }
  const lost = await readFile(join(root, /^[\\/]en([\\/]|$)/.test(path) ? "en" : "fr", "404", "index.html"));
  response.writeHead(404, { "content-type": TYPES[".html"] }).end(lost);
}).listen(process.env.PORT, "127.0.0.1");
