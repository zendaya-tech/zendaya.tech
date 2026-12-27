import { createFileRoute } from "@tanstack/react-router";
import { whoAmI } from "../server/me";

/** zendaya.tech demande ici qui est connecté, pour montrer son portrait. Rien d'autre que le nom et la photo. */
export const Route = createFileRoute("/moi")({
  server: { handlers: { GET: ({ request }) => whoAmI(request) } },
});
