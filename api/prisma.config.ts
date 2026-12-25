import { defineConfig } from "prisma/config";

try {
  process.loadEnvFile();
} catch {
  // En production, les variables viennent du conteneur.
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Vide pendant la construction de l'image : `prisma generate` n'en a pas besoin.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
