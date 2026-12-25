import logo from "@zendaya/theme/logo.png";
import { Link, useLocation } from "@tanstack/react-router";
import * as ui from "../ui";
import { type CSSProperties, type ReactNode, useRef } from "react";
import { signOut, type Operator } from "../server/admin";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="17" height="17" viewBox="0 0 20 20" fill="none" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const nav = [
  {
    to: "/",
    label: "Vue d’ensemble",
    tint: "#b5651d",
    icon: (
      <>
        <path d="M3 12.5 7.2 8l3.1 3.1L17 4.6" />
        <path d="M3 16.5h14" />
      </>
    ),
  },
  {
    to: "/utilisateurs",
    label: "Comptes",
    tint: "#1f8a5f",
    icon: (
      <>
        <circle cx="7.6" cy="7" r="3" />
        <path d="M2.4 16c.6-2.9 2.6-4.4 5.2-4.4S12.2 13.1 12.8 16" />
        <path d="M13.4 5.2a2.9 2.9 0 0 1 0 5.4M15 15.9c-.2-1.4-.6-2.6-1.3-3.4" />
      </>
    ),
  },
  {
    to: "/applications",
    label: "Applications",
    tint: "#2c6bd4",
    icon: (
      <>
        <rect x="2.6" y="4.4" width="14.8" height="11.2" rx="2" />
        <path d="M2.6 8.2h14.8M5.8 12h3.4" />
      </>
    ),
  },
  {
    to: "/offres",
    label: "Offres",
    tint: "#0f8f9e",
    icon: <path d="M3 7.5h14M3 7.5v7.8A1.7 1.7 0 0 0 4.7 17h10.6a1.7 1.7 0 0 0 1.7-1.7V7.5M3 7.5 4.8 3.6h10.4L17 7.5" />,
  },
  {
    to: "/paiements",
    label: "Paiements",
    tint: "#2f7d4f",
    icon: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="M12.4 7.6c-.5-.8-1.4-1.2-2.4-1.2-1.4 0-2.4.7-2.4 1.8 0 2.6 4.9 1 4.9 3.6 0 1.1-1.1 1.8-2.5 1.8-1.1 0-2-.4-2.5-1.2M10 5.2v9.6" />
      </>
    ),
  },
  {
    to: "/boutique",
    label: "Boutique",
    tint: "#c0442e",
    icon: (
      <>
        <path d="M4.2 6.6h11.6l.8 10.2H3.4Z" />
        <path d="M7 8.8V6a3 3 0 0 1 6 0v2.8" />
      </>
    ),
  },
  {
    to: "/journal",
    label: "Journal",
    tint: "#5b32ce",
    icon: (
      <>
        <path d="M5 2.8h7.4L16 6.4v10.8H5Z" />
        <path d="M12 2.8v3.8h3.9M7.6 11h5M7.6 13.8h3.2" />
      </>
    ),
  },
] as const;

/** Sur téléphone : quatre onglets, et le reste derrière « Plus ». */
const tabs = nav.filter((item) => ["/", "/utilisateurs", "/offres", "/paiements"].includes(item.to));
const others = nav.filter((item) => !tabs.includes(item));

const exit = <path d="M8 3.5H5A1.5 1.5 0 0 0 3.5 5v10A1.5 1.5 0 0 0 5 16.5h3M12.5 13 16 9.8l-3.5-3.2M16 9.8H7.5" />;

async function leave() {
  await signOut();
  // Rechargement complet : le cookie vient d’être effacé, la page suivante
  // doit être servie sans session.
  window.location.assign("/connexion");
}

/** Le logo Zendaya, en lien vers le site. `label` dit où l'on est. */
export function Brand({ label }: { label: string }) {
  return (
    <a
      className="flex flex-none items-center gap-2.5 text-[17px] leading-none font-[600] text-z-ink no-underline hover:text-z-ink"
      href="https://zendaya.tech"
      aria-label="Zendaya Technology, accueil"
    >
      <img src={logo} alt="" width={34} height={34} className="size-[34px]" />
      <span>
        Zendaya <span className="font-[400] text-z-muted">{label}</span>
      </span>
    </a>
  );
}

/** Portrait, et le menu qu'il ouvre. Le navigateur le ferme d'un clic dehors ou avec Échap. */
function Compte({ operator }: { operator: Operator }) {
  return (
    <>
      <button type="button" className={ui.iconBtn} popoverTarget="menu-compte" aria-label="Votre compte">
        <span className={ui.avatar}>{operator.initials}</span>
      </button>
      <div id="menu-compte" popover="auto" className={ui.menu}>
        <div className="mb-1 grid gap-0.5 border-b border-z-line px-3 pt-2 pb-3">
          <strong className={`${ui.truncate} text-[15px] font-[560]`}>{operator.name}</strong>
          <span className={`${ui.truncate} text-[13px] text-z-muted`}>{operator.email}</span>
        </div>
        <a href="https://dashboard.zendaya.tech" className={ui.menuItem} target="_blank" rel="noopener noreferrer">
          <Icon>{nav[1].icon}</Icon>
          Mon compte Zendaya
        </a>
        <button type="button" className={ui.menuItem} onClick={() => void leave()}>
          <Icon>{exit}</Icon>
          Se déconnecter
        </button>
      </div>
    </>
  );
}

export function Shell({ operator, children }: { operator: Operator; children: ReactNode }) {
  return (
    <div className={ui.shell}>
      <header className={ui.topbar}>
        <div className="mr-auto">
          <Brand label="Admin" />
        </div>
        <Compte operator={operator} />
      </header>

      <div className={ui.body}>
        <nav className={ui.side} aria-label="Sections de la console">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className={ui.navLink}
              activeProps={{ className: "is-active" }}
              style={{ "--tint": item.tint } as CSSProperties}
            >
              <span className={ui.navIcon}>
                <Icon>{item.icon}</Icon>
              </span>
              {item.label}
            </Link>
          ))}
        </nav>

        <main className={ui.main}>{children}</main>
      </div>

      <nav className={ui.tabs} aria-label="Sections de la console">
        {tabs.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.to === "/" }}
            className={ui.tab}
            activeProps={{ className: "is-active" }}
          >
            <span className={ui.tabIcon}>
              <Icon>{item.icon}</Icon>
            </span>
            {item.to === "/" ? "Accueil" : item.label}
          </Link>
        ))}
        <Plus />
      </nav>
    </div>
  );
}

function Plus() {
  const panel = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const here = others.some((item) => pathname.startsWith(item.to));
  return (
    <>
      <button type="button" popoverTarget="menu-plus" className={`${ui.tab} cursor-pointer border-0 bg-transparent ${here ? "is-active" : ""}`}>
        <span className={ui.tabIcon}>
          <Icon><path d="M4.5 10h.01M10 10h.01M15.5 10h.01" strokeWidth="2.6" /></Icon>
        </span>
        Plus
      </button>
      <div id="menu-plus" popover="auto" ref={panel} className={`${ui.menu} top-auto bottom-[calc(72px+env(safe-area-inset-bottom))]`}>
        {others.map((item) => (
          <Link key={item.to} to={item.to} className={ui.menuItem} onClick={() => panel.current?.hidePopover()}>
            <Icon>{item.icon}</Icon>
            {item.label}
          </Link>
        ))}
      </div>
    </>
  );
}
