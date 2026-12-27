import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useT } from "../i18n";
import logo from "@zendaya/theme/logo.png";
import { getNotices, seeNotices } from "../server/account";
import * as ui from "../ui";

export const Route = createFileRoute("/_app/notifications")({
  component: Notifications,
  loader: () => getNotices(),
});

function Notifications() {
  const t = useT();
  const notices = Route.useLoaderData();
  const router = useRouter();
  const fresh = notices.some((one) => one.fresh);
  const [news] = useState(() => new Set(notices.filter((one) => one.fresh).map((one) => one.id)));

  // Les voir suffit à les lire : la cloche se vide, mais ils restent marqués jusqu'à la prochaine visite.
  useEffect(() => {
    if (fresh) void seeNotices().then(() => router.invalidate({ filter: (match) => match.routeId === "/_app" }));
  }, [fresh, router]);

  return (
    <>
      <header className={ui.head}>
        <div>
          <p className={ui.eyebrow}>{t("Notifications")}</p>
          <h1 className={ui.pageTitle}>{t("Ce qui s’est passé.")}</h1>
        </div>
      </header>
      {notices.length === 0 ? <p className={ui.empty}>{t("Rien pour l’instant. Vos paiements, vos connexions et nos messages arrivent ici.")}</p> : (
        <ul className={ui.list}>
          {notices.map((one) => (
            <li className={`${ui.listItem} items-start!`} key={one.id}>
              {one.team ? <img data-tile className={`${ui.tile} bg-z-surface-2 object-contain p-1.5`} src={logo} alt="" width={40} height={40} /> : (
                <span data-tile className={`${ui.tile} bg-z-violet/12 text-z-violet`}>
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 8.4a5 5 0 0 1 10 0c0 4.2 1.6 5.2 1.6 5.2H3.4S5 12.6 5 8.4ZM8.4 16.4a1.8 1.8 0 0 0 3.2 0" />
                  </svg>
                </span>
              )}
              <span className={ui.listBody}>
                <span className={`${ui.listTitle} flex flex-wrap items-center gap-2`}>
                  {t(one.title)}{one.fresh || news.has(one.id) ? <span className={ui.pillOk}>{t("Nouveau")}</span> : null}
                </span>
                <span className={`${ui.listText} whitespace-pre-line`}>{t(one.text)}</span>
                <span className={ui.meta}>{one.team ? `${t("L’équipe Zendaya")} · ` : ""}{one.date}</span>
              </span>
              {one.path ? <Link className={ui.btnGhost} to={one.path}>{t("Voir")}</Link> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
