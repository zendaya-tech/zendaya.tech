import type { ReactNode } from "react";
import logo from "@zendaya/theme/logo.png";
import { usePrefs, useSetPref, useT } from "../i18n";
import * as ui from "../ui";

/** Les pages hors du compte : la question à gauche, la réponse à droite. Le même dessin que la page de l'API (pages.ts). */
export function AuthFrame({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  const t = useT();
  const { language } = usePrefs();
  const setPref = useSetPref();
  return (
    <main className="flex min-h-dvh flex-col bg-z-surface md:items-center md:justify-center md:gap-3.5 md:bg-z-bg md:p-6">
      <section className={ui.authCard}>
        <header>
          <a href="https://zendaya.tech" aria-label={t("Zendaya, retour au site")} className="inline-block">
            <img src={logo} alt="" width={48} height={48} />
          </a>
          <h1 className={ui.authTitle}>{title}</h1>
          <div className={ui.note}>{lead}</div>
        </header>
        <div className="flex min-w-0 flex-col gap-4 md:pt-16">{children}</div>
      </section>
      <footer className="flex w-full max-w-[960px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-[22px] py-3 text-[13px] text-z-muted md:px-5 md:py-0">
        <button type="button" className="min-h-9 cursor-pointer border-0 bg-transparent p-0 text-z-muted hover:underline"
          onClick={() => void setPref("langue", language === "en" ? "fr" : "en")}>
          {language === "en" ? "Français" : "English"}
        </button>
        <span className="flex gap-5">
          <a className="text-z-muted no-underline hover:underline" href="https://zendaya.tech/#contact">{t("Aide")}</a>
          <a className="text-z-muted no-underline hover:underline" href="https://zendaya.tech/cgu">{t("Conditions")}</a>
        </span>
      </footer>
    </main>
  );
}
