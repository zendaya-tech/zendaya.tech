import type { ReactNode } from "react";
import logo from "@zendaya/theme/logo.png";
import * as ui from "../ui";

/** Les pages hors du compte : le logo, une carte, un retour au site. */
export function AuthFrame({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center bg-z-bg px-4 py-10">
      <div className="grid w-full max-w-[440px] gap-5">
        <a
          href="https://zendaya.tech"
          className="mx-auto flex items-center gap-2.5 text-[15px] font-[500] text-z-muted no-underline hover:text-z-ink"
        >
          <img src={logo} alt="" width={40} height={40} />
          <span className="text-[18px]"><strong className="font-[620] text-z-ink">Zendaya</strong> Technology</span>
        </a>

        <section className="grid gap-6 rounded-[28px] bg-z-surface p-[clamp(22px,5vw,38px)]">
          <header className="grid gap-1.5 text-center">
            <p className={ui.eyebrow}>Compte Zendaya</p>
            <h1 className={ui.pageTitle}>{title}</h1>
            <p className={ui.note}>{lead}</p>
          </header>
          {children}
        </section>

        <p className="m-0 text-center text-[13px] text-z-soft">
          <a className={ui.link} href="https://zendaya.tech">Retour au site</a>
        </p>
      </div>
    </main>
  );
}
