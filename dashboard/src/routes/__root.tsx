import type { ReactNode } from "react";
import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import appCss from "../styles.css?url";
import { getAccount } from "../server/account";
import { Shell } from "../components/Shell";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "robots", content: "noindex" },
      { title: "Compte Zendaya" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "https://zendaya.tech/assets/images/logo.png" },
    ],
  }),
  // le compte est chargé une fois pour toute l'application : la coquille
  // en a besoin sur chaque page
  loader: () => getAccount(),
  component: RootComponent,
});

function RootComponent() {
  const account = Route.useLoaderData();
  return (
    <RootDocument>
      <Shell account={account}>
        <Outlet />
      </Shell>
    </RootDocument>
  );
}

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
