import { api, hasSession } from "./session";

const SITES = ["https://zendaya.tech", "https://www.zendaya.tech"];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

/** Le cookie ne part qu'entre nos propres adresses, et la réponse ne se lit que depuis le site. */
export async function whoAmI(request: Request): Promise<Response> {
  const origin = request.headers.get("origin") ?? "";
  const known = SITES.includes(origin) || (process.env.NODE_ENV !== "production" && LOCAL.test(origin));
  const headers = new Headers({ "cache-control": "private, no-store", vary: "origin" });
  if (!known) return Response.json(null, { status: 403, headers });
  headers.set("access-control-allow-origin", origin);
  headers.set("access-control-allow-credentials", "true");
  if (!hasSession()) return Response.json(null, { headers });
  // Session finie ou API en panne : le site garde simplement « Se connecter ».
  const account = await api<{ name: string; avatar: string | null }>("/browser/account").catch(() => null);
  return Response.json(account && { name: account.name, avatar: account.avatar }, { headers });
}
