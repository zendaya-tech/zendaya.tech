import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { Refusal } from "../common/refusal.js";
import { ROOT } from "../config/config.js";

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
  svg: "image/svg+xml", webmanifest: "application/manifest+json",
};
const FILES = ["index.html", "app.js", "base.js", "draw.js", "frame.js", "kora.js", "sw.js", "style.css", "icone.svg", "app.webmanifest"];
const read = (name: string) => readFileSync(join(ROOT, "telephone", name));

/**
 * Les applications Kora sur le téléphone : une page qui s'installe, et qui
 * fait tourner le même `addon.js` dans un cadre fermé, sans réseau ni compte.
 */
@Controller("telephone")
export class PhoneController {
  private readonly headers: Record<string, string>;

  constructor() {
    // Le seul script écrit dans une page : celui du cadre. Son empreinte l'autorise.
    const inside = /`<script>([^]*?)<\/script>`/.exec(read("frame.js").toString("utf8"))![1]!;
    const print = createHash("sha256").update(inside).digest("base64");
    this.headers = {
      "cache-control": "no-cache",
      "content-security-policy": [
        "default-src 'none'", `script-src 'self' blob: 'sha256-${print}'`, "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'", "img-src 'self' data: https://tile.openstreetmap.org", "manifest-src 'self'",
        "connect-src 'self'", "media-src blob:", "frame-src 'self'", "form-action 'none'", "base-uri 'none'", "frame-ancestors 'none'",
      ].join("; "),
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=(self), microphone=(), geolocation=()",
    };
  }

  @Get()
  index(@Req() request: Request, @Res() response: Response) {
    // Sans la barre finale, la page chercherait ses fichiers à la racine.
    if (!request.path.endsWith("/")) return response.redirect(308, "/telephone/");
    this.send(response, "index.html");
  }

  @Get(":name")
  file(@Param("name") name: string, @Res() response: Response) {
    if (!FILES.includes(name)) throw new Refusal(404, "Il n'y a rien ici.");
    this.send(response, name);
  }

  private send(response: Response, name: string) {
    response.set({ ...this.headers, "content-type": TYPES[name.split(".").at(-1)!]! }).send(read(name));
  }
}
