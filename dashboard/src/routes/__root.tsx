import type { ReactNode } from "react";
import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import appCss from "../styles.css?url";
import * as ui from "../ui";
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
  // Sans cela, une API en panne donnerait une page blanche. Mieux vaut dire
  // ce qui se passe que de laisser croire à un compte vide.
  errorComponent: ErrorComponent,
});

function ErrorComponent({ error }: ErrorComponentProps) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    <RootDocument>
      <main className="grid min-h-screen place-items-center bg-z-bg px-6 text-center">
        <div className="grid max-w-[46ch] gap-3">
          <p className={ui.eyebrow}>Service indisponible</p>
          <h1 className={ui.pageTitle}>Compte momentanément injoignable.</h1>
          <p className={ui.note}>
            Vos données sont intactes : c’est l’accès au compte qui ne répond
            pas. Réessayez dans un instant.
          </p>
          <p className="m-0 font-mono text-[12px] text-z-soft">{message}</p>
        </div>
      </main>
    </RootDocument>
  );
}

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
