import { Link } from "@tanstack/react-router";
import { useT } from "../i18n";
import kora from "../icones/kora.svg";
import type { Usage } from "../server/account";
import * as ui from "../ui";

/** Ce que la personne utilise vraiment : l'IA de Kora cette semaine, en part de son offre, et sa synchronisation. */
export function UsageCard({ usage, upgrade = true }: { usage: Usage; upgrade?: boolean }) {
  const t = useT();
  const { percent, resets, devices, backups } = usage;
  const full = percent >= 100;
  return (
    <section className={ui.section} aria-labelledby="usage">
      <h2 className={ui.sectionTitle} id="usage">{t("Votre usage de Kora")}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div className={`${ui.card} gap-3.5`}>
          <span className={`${ui.listTitle} flex items-center gap-2.5`}><img src={kora} alt="" width={24} height={24} />{t("IA de Kora, cette semaine")}</span>
          <p className="m-0 text-[20px] font-[500] text-z-ink">{t("Vous avez utilisé {percent} %", { percent })}</p>
          <div className={`h-3 overflow-hidden rounded-full ${full ? "bg-z-warn/20" : "bg-z-violet/15"}`} role="meter" aria-label={t("IA de Kora, cette semaine")}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <div className={`h-full rounded-full transition-[width] duration-500 ${full ? "bg-z-warn" : "bg-z-violet"}`} style={{ width: `${percent}%` }} />
          </div>
          <p className={ui.listText}>
            {t(full ? "Tout est utilisé. Votre IA revient le {date}." : "La barre repart à zéro le {date}.", { date: resets })}
            {upgrade ? <>{" "}<Link className={ui.link} to="/abonnements">{t("En avoir plus")}</Link></> : null}
          </p>
        </div>
        <div className={`${ui.card} gap-3`}>
          <span className={ui.listTitle}>{t("Synchronisation de Kora")}</span>
          {devices.length === 0 ? (
            <p className={ui.listText}>{t("Connectez Kora à votre compte : vos favoris, vos réglages et vos sauvegardes vous suivent sur tous vos PC.")}</p>
          ) : (
            <>
              <ul className="m-0 grid list-none gap-2 p-0">
                {devices.slice(0, 3).map((one) => (
                  <li key={one.name + one.at} className="flex flex-wrap justify-between gap-x-4 text-[14px] text-z-ink">
                    <span className="[overflow-wrap:anywhere]">{one.name}</span><span className="text-z-muted">{one.at}</span>
                  </li>
                ))}
              </ul>
              <p className={ui.listText}>{t("{devices} PC synchronisés, {backups} sauvegardes gardées", { devices: devices.length, backups })}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
