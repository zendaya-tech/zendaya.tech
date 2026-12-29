import { defineConfig } from "@playwright/test";

/**
 * Les parcours qui comptent, dans un vrai navigateur, sur les quatre
 * applications construites : `npm run build`, puis `npm run essais`.
 */
const server = (command: string, port: number, env: Record<string, string> = {}) => ({
  command, env: { ...env, PORT: String(port) }, url: `http://127.0.0.1:${port}/healthz`, reuseExistingServer: false, timeout: 120_000,
});
const api = { ZENDAYA_API_URL: "http://127.0.0.1:3103" };

export default defineConfig({
  testDir: "essais",
  timeout: 60_000,
  // Une seule base pour tous : l'un après l'autre.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    // En intégration continue, le Chromium de Playwright ; sur un PC, le Chrome déjà installé.
    channel: process.env.CI ? undefined : "chrome",
    locale: "fr-FR",
    // Les prix suivent le fuseau de l'appareil.
    timezoneId: "Africa/Douala",
    trace: "retain-on-failure",
  },
  webServer: [
    server("node essais/api.mjs", 3103),
    server("npm start -w @zendaya/dashboard", 3101, api),
    server("npm start -w @zendaya/admin", 3102, { ...api, ZENDAYA_API_PUBLIC_URL: "http://127.0.0.1:3103" }),
    server("node essais/site.mjs", 3104),
  ],
});
