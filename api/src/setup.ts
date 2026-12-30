import type { NestExpressApplication } from "@nestjs/platform-express";
import { json, type NextFunction, type Request, type Response, urlencoded } from "express";

/** À passer à NestFactory : les corps sont lus ci-dessous, chacun avec sa limite. */
export const OPTIONS = { bodyParser: false, forceCloseConnections: true } as const;

/** Ce qui vaut pour toute l'API, en vrai comme dans les essais. */
export function setup(app: NestExpressApplication) {
  app.disable("x-powered-by");
  app.set("etag", false);
  app.use((_: Request, response: Response, next: NextFunction) => {
    response.set({
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "strict-transport-security": "max-age=31536000",
    });
    next();
  });
  // Le premier lecteur qui convient lit le corps ; les suivants le laissent.
  app.use("/api/browser/account/avatar", json({ limit: 701_000 }));
  app.use(["/api/browser/sync", "/api/browser/apps"], json({ limit: 5_000_000 }));
  // Trois pièces d'identité, en base64.
  app.use("/api/browser/account/reseller", json({ limit: 13_000_000 }));
  app.use("/api/browser/shop/mine", json({ limit: 7_500_000 }));
  // Une conversation entière, avec ses images.
  app.use("/ia", json({ limit: 12_000_000 }));
  // La photo d'un article, et le fichier d'un addon de Kora.
  app.use("/api/admin/store/files", json({ limit: 1_500_000 }));
  app.use("/api/admin/store", json({ limit: 701_000 }));
  app.use("/api/admin/addons", json({ limit: 7_500_000 }));
  // Le logo d'une application externe.
  app.use("/api/admin/clients", json({ limit: 80_000 }));
  app.use(json({ limit: 20_000 }), urlencoded({ limit: 20_000, extended: false }));
  app.getHttpServer().requestTimeout = 30_000;
  app.enableShutdownHooks();
  return app;
}
