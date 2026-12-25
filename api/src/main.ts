import { fileURLToPath } from "node:url";
import { tillFromEnv } from "./pay.ts";
import { serve } from "./server.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const port = Number(process.env.PORT ?? 3003);

const server = serve({
  data: process.env.DATA_DIR ?? here("../donnees"),
  shop: process.env.SHOP_DIR ?? here("../boutique"),
  proxied: process.env.TRUST_PROXY === "1",
  host: process.env.PUBLIC_HOST,
  till: tillFromEnv(),
  admins: (process.env.ZENDAYA_ADMINS ?? "").split(",").filter(Boolean).map(Number),
});
server.listen(port, process.env.HOST ?? "127.0.0.1", () => console.log(`API Zendaya sur le port ${port}`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit(0)));
