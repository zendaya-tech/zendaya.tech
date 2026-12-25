/**
 * Les applications Kora sur le téléphone : une page qui s'installe, et qui
 * fait tourner le même `addon.js` dans un cadre fermé, sans réseau ni compte.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Route } from "./http.ts";

const here = (name: string) => readFileSync(new URL(`../telephone/${name}`, import.meta.url));
const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
  svg: "image/svg+xml", webmanifest: "application/manifest+json",
};
const FILES = ["index.html", "app.js", "base.js", "draw.js", "frame.js", "kora.js", "sw.js", "style.css", "icone.svg", "app.webmanifest"];

export function phoneRoutes(): Route[] {
  // Le seul script écrit dans une page : celui du cadre. Son empreinte l'autorise.
  const inside = /`<script>([^]*?)<\/script>`/.exec(here("frame.js").toString("utf8"))![1]!;
  const print = createHash("sha256").update(inside).digest("base64");
  const headers = {
    "cache-control": "no-cache",
    "content-security-policy": [
      "default-src 'none'", `script-src 'self' blob: 'sha256-${print}'`, "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'", "img-src 'self' data: https://tile.openstreetmap.org", "manifest-src 'self'",
      "connect-src 'self'", "media-src blob:", "frame-src 'self'", "form-action 'none'", "base-uri 'none'", "frame-ancestors 'none'",
    ].join("; "),
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(self), microphone=(), geolocation=()",
  };
  const serve = (name: string) => ({
    headers: { ...headers, "content-type": TYPES[name.split(".").at(-1)!]! },
    body: here(name),
  });
  return [
    ["GET", /^\/$/, () => serve("index.html")],
    ["GET", new RegExp(`^/(${FILES.map((name) => name.replace(".", "\\.")).join("|")})$`), ({ parts }) => serve(parts[0]!)],
  ];
}
