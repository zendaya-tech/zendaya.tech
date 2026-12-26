import type { ReactNode } from "react";
import logo from "@zendaya/theme/logo.png";
import * as ui from "../ui";

/** La question à gauche, la réponse à droite : le même dessin que le dashboard et la page de l'API. */
export function AuthFrame({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-z-surface md:items-center md:justify-center md:gap-3.5 md:bg-z-bg md:p-6">
      <section className={ui.authCard}>
        <header>
          <a href="https://zendaya.tech" aria-label="Zendaya, retour au site" className="inline-block">
            <img src={logo} alt="" width={48} height={48} />
          </a>
          <h1 className={ui.authTitle}>{title}</h1>
          <div className={ui.note}>{lead}</div>
        </header>
        <div className="flex min-w-0 flex-col gap-4 md:pt-16">{children}</div>
      </section>
      <footer className="flex w-full max-w-[960px] items-center justify-between gap-6 px-[22px] py-3 text-[13px] text-z-muted md:px-5 md:py-0">
        <span>Console Zendaya</span>
        <a className="text-z-muted no-underline hover:underline" href="https://dashboard.zendaya.tech">Mon compte</a>
      </footer>
    </main>
  );
}
