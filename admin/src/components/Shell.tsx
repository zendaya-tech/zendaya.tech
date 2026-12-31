import logo from "@zendaya/theme/logo.png";
import { Link, useLocation } from "@tanstack/react-router";
import * as ui from "../ui";
import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import type { CSSProperties, ReactNode } from "react";
import { can } from "../access";
import { signOut, type Inbox, type Operator } from "../server/admin";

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
    needs: "equipe",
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
    needs: "comptes.voir",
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
    to: "/statistiques",
    needs: "chiffres.voir",
    label: "Statistiques",
    tint: "#2c6bd4",
    icon: <path d="M4 16.5v-5M8 16.5V7M12 16.5v-7M16 16.5v-13" />,
  },
  {
    to: "/equipe",
    needs: "equipe.gerer",
    label: "Équipe et rôles",
    tint: "#5b32ce",
    icon: (
      <>
        <path d="M10 2.6 16 5v4.6c0 3.7-2.4 6.6-6 7.8-3.6-1.2-6-4.1-6-7.8V5Z" />
        <circle cx="10" cy="8.4" r="1.9" />
        <path d="M6.9 13.6c.5-1.6 1.7-2.4 3.1-2.4s2.6.8 3.1 2.4" />
      </>
    ),
  },
  {
    to: "/abonnements",
    needs: "abonnements.gerer",
    label: "Abonnements",
    tint: "#b0560c",
    icon: (
      <>
        <path d="M16.6 8.6A6.8 6.8 0 0 0 4.4 6.2M3.4 11.4a6.8 6.8 0 0 0 12.2 2.4" />
        <path d="M4.2 2.8v3.6h3.6M15.8 17.2v-3.6h-3.6" />
      </>
    ),
  },
  {
    to: "/demandes",
    needs: "aide.repondre",
    label: "Demandes",
    tint: "#a83f7a",
    icon: (
      <>
        <path d="M3 5.2A1.7 1.7 0 0 1 4.7 3.5h10.6A1.7 1.7 0 0 1 17 5.2v7a1.7 1.7 0 0 1-1.7 1.7H9l-4 3v-3h-.3A1.7 1.7 0 0 1 3 12.2Z" />
        <path d="M6.6 7.4h6.8M6.6 10.2h4" />
      </>
    ),
  },
  {
    to: "/offres",
    needs: "offres.voir",
    label: "Offres",
    tint: "#0f8f9e",
    icon: <path d="M3 7.5h14M3 7.5v7.8A1.7 1.7 0 0 0 4.7 17h10.6a1.7 1.7 0 0 0 1.7-1.7V7.5M3 7.5 4.8 3.6h10.4L17 7.5" />,
  },
  {
    to: "/paiements",
    needs: "paiements.voir",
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
    to: "/articles",
    needs: "boutique.gerer",
    label: "Boutique",
    tint: "#a8480f",
    icon: <path d="M7 3 3 5.4l1.6 3.4L6.4 8v8.8h7.2V8l1.8.8L17 5.4 13 3a3 3 0 0 1-6 0Z" />,
  },
  {
    to: "/revendeurs",
    needs: ["revendeurs.verifier", "revendeurs.payer"],
    label: "Revendeurs",
    tint: "#0f7a6c",
    icon: (
      <>
        <path d="M3 9.2V4.6A1.6 1.6 0 0 1 4.6 3h4.6a2 2 0 0 1 1.4.6l5.8 5.8a2 2 0 0 1 0 2.8l-4.2 4.2a2 2 0 0 1-2.8 0L3.6 10.6A2 2 0 0 1 3 9.2Z" />
        <path d="M6.8 6.8h.01" strokeWidth="2.6" />
      </>
    ),
  },
  {
    to: "/actualites",
    needs: "actualites.gerer",
    label: "Actualités",
    tint: "#7a4fd6",
    icon: (
      <>
        <rect x="2.6" y="4" width="14.8" height="4.4" rx="1.4" />
        <path d="M2.6 12h14.8M2.6 15.6h9" />
      </>
    ),
  },
  {
    to: "/boutique",
    needs: "kora.verifier",
    label: "Addons Kora",
    tint: "#c0442e",
    icon: (
      <>
        <path d="M4.2 6.6h11.6l.8 10.2H3.4Z" />
        <path d="M7 8.8V6a3 3 0 0 1 6 0v2.8" />
      </>
    ),
  },
  {
    to: "/kora",
    needs: "kora.voir",
    label: "Kora",
    tint: "#4a4fd6",
    icon: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="M3 10h14M10 3c2.2 2 3.2 4.3 3.2 7s-1 5-3.2 7c-2.2-2-3.2-4.3-3.2-7S7.8 5 10 3Z" />
      </>
    ),
  },
  {
    to: "/applications",
    needs: "applications.gerer",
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
    to: "/messages",
    needs: "messages.envoyer",
    label: "Messages",
    tint: "#0f8f9e",
    icon: (
      <>
        <path d="M3 8.2v3.6h2.8L13 16V4L5.8 8.2Z" />
        <path d="M15.4 7.4a3.6 3.6 0 0 1 0 5.2" />
      </>
    ),
  },
  {
    to: "/ia",
    needs: "ia.gerer",
    label: "IA",
    tint: "#8a3fd1",
    icon: (
      <>
        <path d="M9 3.4 10.7 8l4.6 1.7-4.6 1.7L9 16l-1.7-4.6-4.6-1.7L7.3 8Z" />
        <path d="M15.6 3.2v3.2M14 4.8h3.2" />
      </>
    ),
  },
  {
    to: "/reglages",
    needs: "reglages.gerer",
    label: "Réglages",
    tint: "#545b66",
    icon: (
      <>
        <path d="M3 6h8M15 6h2M3 14h2M9 14h8" />
        <circle cx="13" cy="6" r="2" />
        <circle cx="7" cy="14" r="2" />
      </>
    ),
  },
  {
    to: "/journal",
    needs: "journal.voir",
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

type Item = (typeof nav)[number];
/** Sur téléphone : quatre onglets, et le reste derrière « Plus ». */
const TABS = 4;

const waiting = (item: Item, inbox: Inbox) =>
  ({ "/abonnements": inbox.overdue, "/demandes": inbox.tickets + inbox.leads, "/articles": inbox.orders, "/boutique": inbox.shop, "/revendeurs": inbox.resellers } as Partial<Record<Item["to"], number>>)[item.to] ?? 0;

const Count = ({ of, className = "" }: { of: number; className?: string }) => (of === 0 ? null : (
  <span className={`grid h-5 min-w-5 place-items-center rounded-full bg-z-danger px-1.5 text-[11.5px] font-[640] text-white ${className}`}>
    {of > 99 ? "99+" : of}<span className="sr-only"> à traiter</span>
  </span>
));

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

/** Portrait, et le menu qu'il ouvre. */
function Compte({ operator }: { operator: Operator }) {
  return (
    <Menu>
      <MenuButton className={ui.iconBtn} aria-label="Votre compte">
        <span className={ui.avatar}>{operator.initials}</span>
      </MenuButton>
      <MenuItems transition anchor={{ to: "bottom end", gap: 6, padding: 12 }} className={ui.menu}>
        <div className="mb-1 grid gap-0.5 border-b border-z-line px-3 pt-2 pb-3">
          <strong className={`${ui.truncate} text-[15px] font-[560]`}>{operator.name}</strong>
          <span className={`${ui.truncate} text-[13px] text-z-muted`}>{operator.email}</span>
        </div>
        <MenuItem>
          <a href="https://dashboard.zendaya.tech" className={ui.menuItem} target="_blank" rel="noopener noreferrer">
            <Icon>{nav[1].icon}</Icon>
            Mon compte Zendaya
          </a>
        </MenuItem>
        <MenuItem>
          <button type="button" className={ui.menuItem} onClick={() => void leave()}>
            <Icon>{exit}</Icon>
            Se déconnecter
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}

export function Shell({ operator, inbox, children }: { operator: Operator; inbox: Inbox; children: ReactNode }) {
  const open = nav.filter((item) => can(operator, item.needs));
  const [tabs, others] = [open.slice(0, TABS), open.slice(TABS)];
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
          {open.map((item) => (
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
              <Count of={waiting(item, inbox)} className="ml-auto" />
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
            <span className={`${ui.tabIcon} relative`}>
              <Icon>{item.icon}</Icon>
              <Count of={waiting(item, inbox)} className="absolute -top-1 right-0" />
            </span>
            {item.to === "/" ? "Accueil" : item.label}
          </Link>
        ))}
        {others.length > 0 ? <Plus others={others} inbox={inbox} /> : null}
      </nav>
    </div>
  );
}

function Plus({ others, inbox }: { others: Item[]; inbox: Inbox }) {
  const { pathname } = useLocation();
  const here = others.some((item) => pathname.startsWith(item.to));
  return (
    <Menu>
      <MenuButton className={`${ui.tab} cursor-pointer border-0 bg-transparent ${here ? "is-active" : ""}`}>
        <span className={`${ui.tabIcon} relative`}>
          <Count of={others.reduce((sum, item) => sum + waiting(item, inbox), 0)} className="absolute -top-1 right-0" />
          <Icon><path d="M4.5 10h.01M10 10h.01M15.5 10h.01" strokeWidth="2.6" /></Icon>
        </span>
        Plus
      </MenuButton>
      <MenuItems transition anchor={{ to: "top end", gap: 10, padding: 12 }} className={`${ui.menu} origin-bottom`}>
        {others.map((item) => (
          <MenuItem key={item.to}>
            <Link to={item.to} className={ui.menuItem}>
              <Icon>{item.icon}</Icon>
              {item.label}
              <Count of={waiting(item, inbox)} className="ml-auto" />
            </Link>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}
