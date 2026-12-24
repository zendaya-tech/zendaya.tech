import { fileURLToPath } from "node:url";
import { serve } from "./server.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const port = Number(process.env.PORT ?? 3003);

const server = serve({
  data: process.env.DATA_DIR ?? here("../donnees"),
  shop: process.env.SHOP_DIR ?? here("../boutique"),
  proxied: process.env.TRUST_PROXY === "1",
});
server.listen(port, process.env.HOST ?? "127.0.0.1", () => console.log(`API Zendaya sur le port ${port}`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit(0)));
