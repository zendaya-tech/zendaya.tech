import { Link } from "@tanstack/react-router";
import * as ui from "../ui";
import type { ReactNode } from "react";
import type { Account } from "../server/account";

type IconProps = { children: ReactNode };

function Icon({ children }: IconProps) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const nav = [
  {
    to: "/",
    label: "Vue d’ensemble",
    icon: (
      <>
        <rect x="2.5" y="2.5" width="6" height="6" rx="1.5" />
        <rect x="11.5" y="2.5" width="6" height="6" rx="1.5" />
        <rect x="2.5" y="11.5" width="6" height="6" rx="1.5" />
        <rect x="11.5" y="11.5" width="6" height="6" rx="1.5" />
      </>
    ),
  },
  {
    to: "/profil",
    label: "Profil",
    icon: (
      <>
        <circle cx="10" cy="6.6" r="3.4" />
        <path d="M3.6 17c.7-3.3 3.2-5 6.4-5s5.7 1.7 6.4 5" />
      </>
    ),
  },
  {
    to: "/securite",
    label: "Sécurité",
    icon: (
      <>
        <path d="M10 2.6 16 5v4.6c0 3.7-2.4 6.6-6 7.8-3.6-1.2-6-4.1-6-7.8V5Z" />
        <path d="m7.6 10 1.7 1.7 3.1-3.4" />
      </>
    ),
  },
  {
    to: "/applications",
    label: "Applications connectées",
    icon: (
      <>
        <path d="M8.4 11.6a3.6 3.6 0 0 1 0-5.1l2.4-2.4a3.6 3.6 0 0 1 5.1 5.1l-1 1" />
        <path d="M11.6 8.4a3.6 3.6 0 0 1 0 5.1l-2.4 2.4a3.6 3.6 0 0 1-5.1-5.1l1-1" />
      </>
    ),
  },
  {
    to: "/cles",
    label: "Clés d’API",
    icon: (
      <>
        <circle cx="7.2" cy="12.4" r="3.4" />
        <path d="m9.9 10.3 6.4-6.4M14.2 6l1.6 1.6M12.4 7.8l1.6 1.6" />
      </>
    ),
  },
  {
    to: "/facturation",
    label: "Facturation",
    icon: (
      <>
        <path d="M3 7.5h14M3 7.5v7.8A1.7 1.7 0 0 0 4.7 17h10.6a1.7 1.7 0 0 0 1.7-1.7V7.5M3 7.5 4.8 3.6h10.4L17 7.5" />
      </>
    ),
  },
] as const;

export function Shell({
  account,
  children,
}: {
  account: Account;
  children: ReactNode;
}) {
  return (
    <div className={ui.shell}>
      <aside className={ui.side}>
        <a className="flex items-center gap-2.5 text-[15px] tracking-[-0.01em] text-z-ink no-underline" href="https://zendaya.tech">
          <span className="grid size-[34px] flex-none place-items-center rounded-[9px] bg-z-nav text-[17px] font-extrabold text-white">Z</span>
          <span>
            <strong>Zendaya</strong>{" "}
            <span className="text-z-violet">Technology</span>
          </span>
        </a>

        <nav className="flex flex-col gap-0.5" aria-label="Sections du compte">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className={ui.navLink}
              activeProps={{ className: "is-active" }}
            >
              <Icon>{item.icon}</Icon>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="mt-auto flex items-center gap-2.5 rounded-[11px] border border-z-line p-[11px]">
          <span className="grid size-[34px] flex-none place-items-center rounded-full bg-gradient-to-br from-[#2a1f4d] to-[#1a1430] text-[13px] font-bold text-z-violet">{account.initials}</span>
          <span className="grid min-w-0 leading-tight">
            <strong className={`${ui.truncate} text-[13.5px] font-[640]`}>{account.name}</strong>
            <span
              className={`${ui.truncate} text-xs text-z-muted`}
            >
              {account.email}
            </span>
          </span>
        </div>
      </aside>

      <main className={ui.main}>{children}</main>
    </div>
  );
}
