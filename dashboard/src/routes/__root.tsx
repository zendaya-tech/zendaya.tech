import type { ReactNode } from "react";
import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import logo from "@zendaya/theme/logo.png";
import appCss from "../styles.css?url";
import { Failure, Missing } from "../components/ErrorPage";
import { PrefsProvider } from "../i18n";
import { getPrefs, type Prefs } from "../server/prefs";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "robots", content: "noindex" },
      { title: "Compte Zendaya" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: logo },
    ],
  }),
  loader: () => getPrefs(),
  component: RootComponent,
  // Sans cela, une API en panne donnerait une page blanche.
  errorComponent: ({ error }) => <RootDocument><Failure error={error} /></RootDocument>,
  notFoundComponent: Missing,
});

function RootComponent() {
  const prefs = Route.useLoaderData();
  return (
    <PrefsProvider prefs={prefs}>
      <RootDocument prefs={prefs}>
        <Outlet />
      </RootDocument>
    </PrefsProvider>
  );
}

function RootDocument({ prefs, children }: Readonly<{ prefs?: Prefs; children: ReactNode }>) {
  return (
    <html lang={prefs?.language ?? "fr"} data-theme={prefs?.dark ? "dark" : undefined}>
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
