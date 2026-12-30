import type { APIRoute } from "astro";
import { ERROR_CODES, errorPage } from "../../../../packages/node-server/error-page.js";

/** Les pages de panne, toutes prêtes : nginx et Traefik les servent quand un service ne répond plus. */
export const getStaticPaths = () => ERROR_CODES.map((code) => ({ params: { code: String(code) } }));
export const GET: APIRoute = ({ params }) => new Response(errorPage(Number(params.code)), { headers: { "content-type": "text/html; charset=utf-8" } });
