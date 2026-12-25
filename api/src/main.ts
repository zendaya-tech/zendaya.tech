import "reflect-metadata";
import type { LogLevel } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";

try {
  process.loadEnvFile();
} catch {
  // En production, les variables viennent du conteneur.
}

const { AppModule } = await import("./app.module.js");
const { OPTIONS, setup } = await import("./setup.js");

// En production, les soixante routes ne sont pas relistées à chaque démarrage.
const logger: LogLevel[] = process.env.NODE_ENV === "production" ? ["fatal", "error", "warn"] : ["fatal", "error", "warn", "log"];
const app = setup(await NestFactory.create<NestExpressApplication>(AppModule, { ...OPTIONS, logger }));
await app.listen(Number(process.env.PORT ?? 3003), process.env.HOST ?? "127.0.0.1");
