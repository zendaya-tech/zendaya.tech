import { Link } from "@tanstack/react-router";
import * as ui from "../ui";
import type { CSSProperties, ReactNode } from "react";
import type { Operator } from "../server/admin";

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
    label: "Clients OAuth",
    tint: "#2c6bd4",
    icon: (
      <>
        <rect x="2.6" y="4.4" width="14.8" height="11.2" rx="2" />
        <path d="M2.6 8.2h14.8M5.8 12h3.4" />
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

export function Shell({ operator, children }: { operator: Operator; children: ReactNode }) {
  return (
    <div className={ui.shell}>
      <header className={ui.topbar}>
        <a
          className="flex flex-none items-center gap-2.5 text-[17px] text-z-ink no-underline hover:text-z-ink max-md:text-[15px]"
          href="https://zendaya.tech"
        >
          <span className={`${ui.brandMark} bg-z-admin`}>Z</span>
          <span className="max-sm:hidden">
            Zendaya <span className="text-z-muted">Admin</span>
          </span>
        </a>

        <span className="flex-[999_1_auto]" />

        <span className="flex flex-none items-center gap-2.5">
          <span className={ui.avatar}>{operator.initials}</span>
          <span className="grid min-w-0 leading-tight max-sm:hidden">
            <strong className={`${ui.truncate} text-[13.5px] font-[560]`}>
              {operator.name}
            </strong>
            <span className={`${ui.truncate} text-xs text-z-muted`}>
              {operator.email}
            </span>
          </span>
        </span>
      </header>

      <div className={ui.body}>
        <nav className={ui.side} aria-label="Sections de la console">
          {nav.map((item) => (
            <Link key={item.to} to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className={ui.navLink}
              activeProps={{ className: "is-active" }}
              style={{ "--tint": item.tint } as CSSProperties}>
              <span className={ui.navIcon}>
                <Icon>{item.icon}</Icon>
              </span>
              {item.label}
            </Link>
          ))}
        </nav>

        <main className={ui.main}>{children}</main>
      </div>
    </div>
  );
}
