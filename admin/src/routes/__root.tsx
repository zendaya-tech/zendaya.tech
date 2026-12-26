import type { ReactNode } from "react";
import { Outlet, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import * as ui from "../ui";
import logo from "@zendaya/theme/logo.png";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Console Zendaya" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: logo },
    ],
  }),
  component: () => (
    <RootDocument>
      <Outlet />
    </RootDocument>
  ),
  errorComponent: ({ error }) => (
    <RootDocument>
      <main className="mx-auto grid max-w-[560px] gap-4 px-6 py-24">
        <h1 className={ui.pageTitle}>Cette page ne s’ouvre pas.</h1>
        <p className={ui.note}>{error instanceof Error ? error.message : "Réessayez dans un instant."}</p>
        <a className={`${ui.btn} justify-self-start`} href="/">Revenir à l’accueil</a>
      </main>
    </RootDocument>
  ),
});

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fr">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
